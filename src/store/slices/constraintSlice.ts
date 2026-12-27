/**
 * Constraint Slice - Puzzle constraint configuration management
 */

import type { ConstraintSlice, SliceCreator, InputModeType } from './types';
import { cellSurfacesOnly, outsidePadding } from '../../constraints/inputProfile';
import { getToolForInputMode, getAutoModeConfig } from '../../constraints/inputModeMapping';
import { constraintCatalog } from '../../constraints/ConstraintCatalog';
import { runDataDrivenValidation } from '../../constraints/validators';
import type { InputMode } from '../../constraints/types';

export const createConstraintSlice: SliceCreator<ConstraintSlice> = (set, get) => ({
  // Current puzzle schema ID (null = no preset selected)
  currentSchemaId: null,
  setCurrentSchemaId: (schemaId) => {
    set({ currentSchemaId: schemaId });

    // When preset is set to "none" (null), turn off constraint check and reset input constraint
    if (schemaId === null) {
      const { setToolSettings } = get();
      set({ showConstraintLayer: false });
      // Reset inputConstraint to 'none' so parity check is disabled
      setToolSettings({ inputConstraint: 'none' });
      return;
    }

    // Apply grid style and frame style from schema if available
    // Also turn on constraint check when a preset is selected
    if (schemaId !== '__custom__') {
      const schema = constraintCatalog.getSchema(schemaId);
      if (schema) {
        const { setGrid } = get();
        const gridUpdates: Parameters<typeof setGrid>[0] = outsidePadding(schema, get().grid);
        if (schema.gridStyle) {
          gridUpdates.gridStyle = schema.gridStyle;
        }
        if (schema.frameStyle) {
          gridUpdates.frameStyle = schema.frameStyle;
        }
        if (Object.keys(gridUpdates).length > 0) {
          setGrid(gridUpdates);
        }

        // Turn on constraint check when a preset is selected
        set({ showConstraintLayer: true });
      }
    }
  },

  // Constraint sub-category selection (common/edit/play/check)
  constraintSubCategory: 'common',
  setConstraintSubCategory: (category) => {
    const { setInputMode, savedInputModes } = get();
    set({ constraintSubCategory: category });

    // When switching between edit and play, restore the saved input mode for that category
    // and re-apply the auto mode configuration if auto is selected
    if (category === 'edit' || category === 'play') {
      const savedMode = savedInputModes[category];
      // Always re-apply the input mode to update tool configuration for the new category
      if (savedMode) {
        // A mode switch or an explicit selection may have already superseded this restore.
        setTimeout(() => {
          const current = get();
          if (current.showConstraintLayer && current.currentSchemaId && current.currentSchemaId !== '__custom__' &&
              current.constraintSubCategory === category && current.savedInputModes[category] === savedMode) {
            setInputMode(savedMode);
          }
        }, 0);
      }
    }
  },

  // Current input mode (pzprjs-style)
  currentInputMode: 'auto' as InputModeType,
  savedInputModes: { edit: 'auto' as InputModeType, play: 'auto' as InputModeType },
  setInputMode: (mode) => {
    const { activeLayer, savedInputModes, setToolSettings, toolSettings, currentSchemaId, constraintSubCategory, showConstraintLayer } = get();
    // Determine edit/play mode based on activeLayer and constraintSubCategory
    // - constraint mode: use constraintSubCategory (edit/play)
    // - problem layer: edit mode
    // - answer layer: play mode
    const isEditMode = activeLayer === 'constraint'
      ? constraintSubCategory === 'edit'
      : activeLayer === 'problem';

    // Update input mode state
    set({
      currentInputMode: mode,
      savedInputModes: {
        ...savedInputModes,
        [isEditMode ? 'edit' : 'play']: mode,
      },
    });

    // Get current schema for context-aware tool mapping
    const currentSchema = currentSchemaId ? constraintCatalog.getSchema(currentSchemaId) : null;

    // Map inputMode to puzzle-kit tool (pass schema for lineTarget awareness)
    let toolMapping = getToolForInputMode(mode as InputMode, currentSchema);

    // Special handling for 'auto' mode - use getAutoModeConfig for correct edit/play mode behavior
    if (mode === 'auto') {
      const autoConfig = getAutoModeConfig(currentSchema, isEditMode);

      // Use leftButton configuration (primary action)
      // For 2-button mode with 'cell' type, use surface-fill instead
      if (autoConfig.type === 'cell' && toolSettings.surfaceButtonMode === '2-button') {
        toolMapping = {
          tool: 'surface-fill',
          category: 'surface',
          target: 'cell',
          inputConstraint: autoConfig.noAdjacentShade ? 'noAdjacent' : undefined,
          settings: {
            color: '#444444', // Shade color
            secondaryColor: '#A0FFA0', // Unshade color
          },
        };
      } else {
        // Use the leftButton configuration from autoConfig
        toolMapping = autoConfig.leftButton;
      }
    }

    if (toolMapping) {
      // Update tool and category
      const newSettings: Parameters<typeof setToolSettings>[0] = {
        currentTool: toolMapping.tool,
        currentCategory: toolMapping.category,
        ...(cellSurfacesOnly(currentSchema) && toolMapping.category === 'surface' && { surfaceTarget: 'cell' as const }),
        // Set override symbol type if specified (e.g., 'circle-filled' for black pearl)
        overrideSymbolType: toolMapping.symbolType,
        // Set input constraint for shading modes - only when constraint layer is enabled
        // When constraint layer is off, always use 'none' to disable parity check
        inputConstraint: showConstraintLayer ? (toolMapping.inputConstraint || 'none') : 'none',
      };

      // Apply additional settings if defined
      if (toolMapping.settings) {
        if (toolMapping.settings.color) {
          newSettings.color = toolMapping.settings.color;
        }
        if (toolMapping.settings.secondaryColor) {
          newSettings.secondaryColor = toolMapping.settings.secondaryColor;
        }
        if (toolMapping.settings.lineStyle) {
          newSettings.lineStyle = toolMapping.settings.lineStyle;
        }
        if (toolMapping.settings.lineThickness) {
          newSettings.lineThickness = toolMapping.settings.lineThickness;
        }
        if (toolMapping.settings.symbolSize) {
          newSettings.symbolSize = toolMapping.settings.symbolSize;
        }
        if (toolMapping.settings.symbolGridPoints) {
          newSettings.symbolGridPoints = toolMapping.settings.symbolGridPoints;
        }
        if (toolMapping.settings.lineGridPoints) {
          newSettings.lineGridPoints = toolMapping.settings.lineGridPoints;
        }
      }
      if (toolMapping.category === 'symbol' && !toolMapping.settings?.symbolGridPoints) {
        if (toolMapping.target === 'edge') {
          newSettings.symbolGridPoints = ['edge'];
        } else if (toolMapping.target === 'vertex') {
          newSettings.symbolGridPoints = ['vertex'];
        } else {
          newSettings.symbolGridPoints = ['cell'];
        }
      }

      if (showConstraintLayer && currentSchemaId && toolMapping.category === 'number') {
        newSettings.color = isEditMode ? '#000000' : '#00A000';
      }

      setToolSettings(newSettings);
    }
  },

  // Validation rule overrides (rule ID → enabled/disabled)
  validationOverrides: {},
  setValidationOverride: (ruleId, enabled) =>
    set((state) => ({
      validationOverrides: {
        ...state.validationOverrides,
        [ruleId]: enabled,
      },
    })),
  resetValidationOverrides: () => set({ validationOverrides: {} }),

  // Is a validation rule enabled?
  isRuleEnabled: (ruleId, defaultOn) => {
    const overrides = get().validationOverrides;
    if (ruleId in overrides) {
      return overrides[ruleId];
    }
    return defaultOn ?? true;
  },

  // Highlight rule overrides (rule ID → enabled/disabled)
  highlightOverrides: {},
  setHighlightOverride: (ruleId, enabled) =>
    set((state) => ({
      highlightOverrides: {
        ...state.highlightOverrides,
        [ruleId]: enabled,
      },
    })),
  resetHighlightOverrides: () => set({ highlightOverrides: {} }),

  // Is a highlight rule enabled?
  isHighlightRuleEnabled: (ruleId, defaultOn) => {
    const overrides = get().highlightOverrides;
    if (ruleId in overrides) {
      return overrides[ruleId];
    }
    return defaultOn ?? true;
  },

  // Validation state
  lastValidationResult: null,
  isValidationModalOpen: false,
  showCorrectMessage: false,
  hasShownCorrectMessage: false,

  checkAnswer: () => {
    const { currentSchemaId, puzzle, grid, validationOverrides, topology, useTopology, isSolverMode, solverResult } = get();
    if (!currentSchemaId) return null;

    const schema = constraintCatalog.getSchema(currentSchemaId);
    if (!schema) return null;

    // In solver mode, use solver result as the answer
    // Otherwise use the normal puzzle answer
    const puzzleToValidate = isSolverMode && solverResult
      ? {
          problem: puzzle.problem,
          answer: solverResult,
        }
      : puzzle;

    const result = runDataDrivenValidation(puzzleToValidate, grid, schema, validationOverrides, topology, useTopology ? 'topology' : 'grid');

    const shouldShowCorrectMessage = result.complete && !get().hasShownCorrectMessage;

    // Store result and open modal
    set({
      lastValidationResult: result,
      isValidationModalOpen: true,
      showCorrectMessage: shouldShowCorrectMessage,
      hasShownCorrectMessage: get().hasShownCorrectMessage || result.complete,
    });

    return result;
  },

  openValidationModal: () => set({ isValidationModalOpen: true }),
  closeValidationModal: () => set({ isValidationModalOpen: false, showCorrectMessage: false }),
});
