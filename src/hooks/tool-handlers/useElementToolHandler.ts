import { cardinalSteps } from '../../constraints/helpers/stepHints';
import { placedCellHint } from '../../constraints/helpers/cellHints';
import { isRelationReading } from '../../constraints/helpers/relationMarks';
import { guideColor, projectGuides } from '../../constraints/helpers/cellGuides';
import { lattice } from '../../constraints/helpers/lattice';
import { interiorMark, readVertexSymbol } from '../../utils/vertexClueSymbols';
import { getVertexIndexById } from '../../utils/gridUtils';
import { guideSymbol } from '../../constraints/helpers/fillMarks';
import { contactClue, symbolFill } from '../../constraints/schemas/coloring';
import { hasCirclePaths } from '../../constraints/helpers/circlePaths';
import { circleClue } from '../../utils/circleClues';
import { unusedSquare } from '../../constraints/helpers/divisionClues';
import { hasHoles } from '../../constraints/schemas/divisions';
import { tileProfile, divisionProfile, entryProfile, clueKeypad, fillProfile, clueNumbers, freeDrawing, locksGivens, numberBounds } from '../../constraints/inputProfile';
import { useCallback, useMemo, useEffect } from 'react';
import { usesCluePanel } from '../../utils/kakuro';
import { inputDomain } from '../../constraints/helpers/numberDomain';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { resolveBoardPoint, resolveLinePoints, sameBoardPoint } from '../../utils/lineReferences';
import type { Point } from '../../types';
import {
  resolveAutoMode,
  areCellsAdjacent,
  findCellIdFromPoint,
  resolveSymbolTarget,
  getNumberRange,
  calculateNextValue,
  findExistingNumber,
  findConflictingSymbols,
  MULTI_DIRECTION_ARROWS,
  buildNumberObjectKey,
} from './toolHandlerUtils';
import { handlePathContinuation, finalizeCellPath } from './usePathBuilder';
import { shouldAllowOutboardForTool } from '../../utils/outboardPolicy';
import { getEditableDataLayer } from '../../utils/editPolicy';
import {
  findDirectionalNumberByCellId,
  hasNumberAtCell,
  isNumericString,
} from '../../utils/numberEntries';

interface UseElementToolHandlerOptions {
  specialPath: string[];
  setSpecialPath: React.Dispatch<React.SetStateAction<string[]>>;
}

/**
 * Hook providing element-related tool handlers (numbers, symbols, specials, cages, text)
 */
export function useElementToolHandler({
  specialPath,
  setSpecialPath,
}: UseElementToolHandlerOptions) {
  const {
    grid,
    toolSettings,
    activeLayer,
    isPlayerMode,
    addNumber,
    removeNumber,
    updateNumber,
    addSymbol,
    removeSymbol,
    rotateSymbol,
    removeLine,
    addCage,
    removeCage,
    addSpecial,
    removeSpecial,
    addBoxLine,
    removeBoxLine,
    addDirectionalClue,
    puzzle,
    useTopology,
    topology,
    currentInputMode,
    currentSchemaId,
    showConstraintLayer,
    workspaceRing,
    workspaceOutlines,
    workspaceGuide,
  } = usePuzzleStore();

  const store = usePuzzleStoreApi();
  const editableLayer = getEditableDataLayer(activeLayer, isPlayerMode);
  const isPaintSchema = freeDrawing(currentSchemaId);
  useEffect(() => { setSpecialPath([]); }, [grid, topology, useTopology, activeLayer, toolSettings.currentTool, setSpecialPath]);

  // Unified auto mode detection - replaces 3 separate useMemo blocks
  const autoModeInfo = useMemo(
    () => resolveAutoMode(currentInputMode, currentSchemaId),
    [currentInputMode, currentSchemaId]
  );

  // Helper to find cell ID considering topology mode
  const findCellId = useCallback(
    (point: Point, options?: { allowOutboard?: boolean }): string | null =>
      findCellIdFromPoint(
        point,
        grid,
        useTopology,
        topology,
        { allowOutboard: options?.allowOutboard }
      ),
    [grid, useTopology, topology]
  );

  // Get number range based on current mode
  const numberRange = useMemo(
    () => {
      const clues = editableLayer === 'problem' && clueNumbers(currentSchemaId);
      if (clues) return { min: clues.min, max: clues.max ?? grid.rows * grid.cols };
      return (editableLayer === 'answer' ? numberBounds(currentSchemaId) : undefined) ?? getNumberRange(grid, autoModeInfo);
    },
    [grid, autoModeInfo, currentSchemaId, editableLayer]
  );

  const handleNumberTool = useCallback(
    (point: Point, isRightClick: boolean, options?: { cellId?: string }) => {
      if (!editableLayer) return null;
      const cellId = options?.cellId ?? findCellId(point, { allowOutboard: shouldAllowOutboardForTool(toolSettings.currentTool, activeLayer) });
      if (!cellId) return null;
      if (usesCluePanel(toolSettings.currentTool, editableLayer, currentSchemaId, showConstraintLayer, !!workspaceRing)) return null;

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];
      const { numberPosition, cornerIndex, sideIndex, selectedCandidates, color, numberSize } = toolSettings;
      const numberObjectKey = buildNumberObjectKey(numberPosition, cornerIndex, sideIndex);

      // Find existing number at this position with same submode
      const existingResult = findExistingNumber(
        layerData.numbers,
        cellId,
        numberPosition,
        cornerIndex,
        sideIndex,
        numberObjectKey
      );
      const existingNumber = existingResult?.number;
      const existingId = existingResult?.id;

      if (currentInputMode === 'division-hole' && dataLayer === 'problem' && hasHoles(divisionProfile(currentSchemaId))) {
        const live = store.getState();
        if (live.currentSchemaId !== currentSchemaId || live.puzzle.problem !== layerData || live.activeLayer !== activeLayer) return null;
        if (isRightClick || existingNumber?.value === unusedSquare) {
          if (existingId) removeNumber(existingId);
        } else if (existingId) updateNumber(existingId, unusedSquare);
        else addNumber({ cellId, value: unusedSquare, position: 'center', layer: 'problem', size: 'large', color: '#000000' });
        return null;
      }

      const isConstraintNumberMode =
        showConstraintLayer && currentSchemaId !== null && !entryProfile(currentSchemaId) &&
        !clueKeypad(currentSchemaId) && autoModeInfo.isConstraintNumberMode;

      // Check if in constraint number mode (handled by resolveAutoMode)
      if (isConstraintNumberMode) {
        const isPlayMode = editableLayer === 'answer';
        if (locksGivens(currentSchemaId) && isPlayMode) {
          const hasProblemNumber = hasNumberAtCell(puzzle.problem.numbers, cellId) ||
            Boolean(findDirectionalNumberByCellId(puzzle.problem.numbers, cellId));
          if (hasProblemNumber) {
            return null;
          }
        }

        const existingDirectionalEntry = findDirectionalNumberByCellId(layerData.numbers, cellId);
        const existingDirectionalNumber = existingDirectionalEntry?.number ?? null;
        const existingClueId = existingDirectionalEntry?.id ?? null;

        // Get current value from directional numbers or fallback to regular number
        const hasChar = existingDirectionalNumber ? !isNumericString(existingDirectionalNumber.value) : false;
        const currentNum = hasChar ? null :
          (existingDirectionalNumber ? parseInt(existingDirectionalNumber.value, 10) :
            (existingNumber ? parseInt(existingNumber.value, 10) : null));

        // Determine increment mode
        const incrementMode = currentInputMode === 'number-' ? 'reverse' : 'normal';
        const newValue = calculateNextValue(currentNum, numberRange, isRightClick, incrementMode);

        // Apply the change using directional numbers
        if (newValue === null) {
          // Clear - remove both directional number and legacy number
          if (existingClueId) {
            removeNumber(existingClueId);
          }
          if (existingId) {
            removeNumber(existingId);
          }
        } else {
          // Preserve existing direction and angle if updating
          const direction = existingDirectionalNumber?.direction ?? 0;
          const angle = existingDirectionalNumber?.angle ?? null;
          addDirectionalClue({
            cellId,
            direction: direction as 0 | 1 | 2 | 3 | 4,
            value: newValue,
            layer: dataLayer,
            angle: angle,
            color: isPaintSchema ? toolSettings.color : existingDirectionalNumber?.color || toolSettings.color,
            objectKey: 'directional-clue',
          });
          // Remove legacy number if it exists (migrate to directional number)
          if (existingId) {
            removeNumber(existingId);
          }
        }
        return null;
      }

      // Non-constraint mode
      if (numberPosition === 'candidates') {
        return {
          cellId,
          existingNumber,
          numberPosition,
          selectedCandidates: existingNumber?.candidates || selectedCandidates,
        };
      }

      // For center/corner/side modes: click +1/-1
      const state = store.getState();
      const domain = inputDomain(state, dataLayer, cellId, numberPosition);
      // A tap selects the target for multi-digit input. Cycling an initial
      // 1 here would turn a subsequent 23 on the keypad into 123.
      if (domain && (entryProfile(currentSchemaId) === 'abc' || entryProfile(currentSchemaId) === 'signs' ||
          entryProfile(currentSchemaId) === 'directions')) {
        if (isRightClick && existingId && domain.marks.length) removeNumber(existingId);
        return null;
      }
      if (domain && clueKeypad(currentSchemaId) && !isRightClick) return null;
      if (domain && domain.max >= 10 && !isRightClick && numberPosition === 'center' &&
          (entryProfile(currentSchemaId) || state.workspaceInlineNumbers && state.workspaceNumbers?.answer && !workspaceRing)) return null;
      const currentNum = existingNumber && (!domain || isNumericString(existingNumber.value))
        ? parseInt(existingNumber.value, 10) : null;
      const nonConstraintRange = domain ?? { min: 0, max: 99 };
      const newValue = calculateNextValue(
        isNaN(currentNum as number) ? null : currentNum,
        nonConstraintRange,
        isRightClick
      );

      if (newValue === null) {
        if (existingId) {
          removeNumber(existingId);
        }
      } else {
        if (existingId) {
          updateNumber(existingId, String(newValue));
        } else {
          addNumber({
            cellId,
            value: String(newValue),
            size: numberSize || 'large',
            position: numberPosition,
            cornerIndex: numberPosition === 'corner' ? cornerIndex : 0,
            sideIndex: numberPosition === 'side' ? sideIndex : 0,
            color: color || '#000000',
            layer: dataLayer,
            objectKey: numberObjectKey,
          });
        }
      }
      return null;
    },
    [store, puzzle, activeLayer, editableLayer, currentSchemaId, toolSettings, currentInputMode, autoModeInfo, numberRange, addNumber, removeNumber, updateNumber, addDirectionalClue, findCellId, showConstraintLayer, isPaintSchema, workspaceRing]
  );

  /**
   * Handle symbol tool input
   */
  const handleSymbolTool = useCallback(
    // Dispatchers also pass a Shift flag. Symbol actions are determined by the input mode.
    (point: Point, isRightClick: boolean, ...[, options]: [shift?: boolean, options?: {
      symbolTypeOverride?: string;
      inputMode?: 'add' | 'remove' | 'toggle';
      colorOverride?: string;
      symbolGridPointsOverride?: ('cell' | 'vertex' | 'edge')[];
      rotationOverride?: number;
    }]) => {
      if (!editableLayer) return;
      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];

      const symbolType = options?.symbolTypeOverride || toolSettings.overrideSymbolType || toolSettings.currentTool.replace('symbol-', '');
      const color = options?.colorOverride || toolSettings.color;
      const symbolGridPoints = options?.symbolGridPointsOverride || toolSettings.symbolGridPoints || ['cell'];
      const rotation = options?.rotationOverride ?? toolSettings.symbolRotation;
      const inputMode = options?.inputMode || 'toggle';

      const live = store.getState();
      const frameEdge = dataLayer === 'answer' && currentSchemaId === null &&
        live.workspaceEdgeChoice === 'edge' && live.workspaceBorders?.answer === 'all';
      const resolved = resolveSymbolTarget(
        point, symbolGridPoints, symbolType, layerData.symbols,
        { grid, useTopology, topology },
        { allowOutboard: shouldAllowOutboardForTool(toolSettings.currentTool, activeLayer), frameEdge }
      );
      if (!resolved) return;
      const { target, sameTarget, metadata, objectKey, existingSymbol } = resolved;
      const targetId = target.id;

      const clue = dataLayer === 'problem' ? fillProfile(currentSchemaId)?.clue : undefined;
      const guide = clue === 'guide';
      const cellSymbol = currentSchemaId === 'pencils' || symbolFill(clue) || guide || dataLayer === 'problem' &&
        (currentSchemaId === 'coffeemilk' || currentSchemaId === 'nanameguri');
      const contact = contactClue(clue);
      const entry = dataLayer === 'problem' && entryProfile(currentSchemaId);
      if (currentSchemaId === null && live.workspaceGeometry || tileProfile(currentSchemaId) || clue === 'vertex' || contact || cellSymbol || entry) {
        if (live.currentSchemaId !== currentSchemaId) return;
        const kind = contact ? target.type : entry ? entry === 'dots' ? 'edge' : 'cell' :
          dataLayer === 'problem' && !cellSymbol ? 'vertex' : 'cell';
        if (target.type !== kind || live.grid !== grid || live.topology !== topology || live.useTopology !== useTopology ||
            live.puzzle[dataLayer] !== layerData || live.activeLayer !== activeLayer) return;
        const marks = Object.values(layerData.symbols).filter(s => s.cellId === targetId &&
          (!guide || (s.symbolType === guideSymbol.star) === (symbolType === guideSymbol.star)) &&
          (s.pointType ?? (cellSymbol ? 'cell' : undefined)) === kind);
        if (marks.length > 1) return;
        const [old] = marks;
        const same = old && (old.symbolType === symbolType ||
          cellSymbol && !!circleClue(symbolType) && circleClue(old.symbolType) === circleClue(symbolType));
        if (isRightClick || inputMode === 'remove' || inputMode === 'toggle' && same) {
          if (old) removeSymbol(old.id);
        } else if (!same) {
          addSymbol({ cellId: targetId, pointType: kind, layer: dataLayer, symbolType, objectKey,
            color, size: 'large', rotation: 0 });
        }
        return;
      }

      // The rule workspace replaces a line and a cross as one history action.
      if (dataLayer === 'answer' && (hasCirclePaths(currentSchemaId) ||
          currentSchemaId === null && live.workspaceEdgeChoice)) {
        if (target.type !== 'edge' || symbolType !== 'cross') return;
        if (existingSymbol) {
          if (inputMode !== 'add' || isRightClick) removeSymbol(existingSymbol.id);
        } else if (!isRightClick && inputMode !== 'remove') {
          addSymbol({ cellId: targetId, pointType: 'edge', layer: dataLayer, symbolType, objectKey,
            color, size: toolSettings.symbolSize, rotation: 0 });
        }
        return;
      }
      if (dataLayer === 'problem' && currentSchemaId === null && store.getState().workspaceRing === 'boundary-runs') {
        const previous = Object.values(layerData.symbols).find(sameTarget);
        if (isRightClick || inputMode === 'remove' || (inputMode === 'toggle' && existingSymbol)) {
          if (previous) removeSymbol(previous.id);
        } else if (!existingSymbol) {
          addSymbol({ cellId: targetId, pointType: target.type, layer: dataLayer, symbolType, objectKey,
            rotation: 0, size: 'large', color: '#000000' });
        }
        return;
      }

      // One clue per cell, regardless of ink or orientation. addSymbol
      // validates and replaces the old clue in one history entry.
      const reading = store.getState().workspaceSymbolReading;
      if (currentSchemaId === null && reading && (dataLayer === 'problem' || reading === 'room-arrows')) {
        if (target.type !== 'cell') return;
        if (isRelationReading(reading)) {
          // Touch input may dispatch the tool without the mouse-down cursor update.
          const state = store.getState();
          if (state.grid !== grid || state.topology !== topology || state.useTopology !== useTopology ||
              state.activeLayer !== activeLayer || state.puzzle[dataLayer] !== layerData) return;
          state.setCursorCell(targetId);
        }
        const previous = Object.values(layerData.symbols).find(sameTarget);
        if (reading === 'toward-star' && symbolType === 'arrow_cross' && !isRightClick) {
          const index = cardinalSteps.findIndex(({ v }) => v * 45 === rotation);
          const before = previous && placedCellHint(previous, reading);
          if (index < 0 || (previous && !before)) return;
          const flags = before?.directions ?? cardinalSteps.map(() => false);
          const enabled = inputMode === 'toggle' ? !flags[index] : inputMode === 'add';
          if (enabled === flags[index]) return;
          const directions = flags.map((value, i) => i === index ? enabled : value);
          if (directions.some(Boolean)) {
            addSymbol({ cellId: targetId, pointType: 'cell', layer: dataLayer, symbolType, objectKey,
              directions, rotation: 0, size: toolSettings.symbolSize, color: '#000000' });
          } else if (previous) removeSymbol(previous.id);
          return;
        }
        const same = previous?.symbolType === symbolType && previous.rotation === rotation;
        if (isRightClick || inputMode === 'remove' || (same && inputMode === 'toggle')) {
          if (previous) removeSymbol(previous.id);
        } else if (!same) {
          addSymbol({ cellId: targetId, pointType: 'cell', layer: dataLayer, symbolType, objectKey,
            rotation, size: toolSettings.symbolSize, color: dataLayer === 'problem' ? '#000000' : color });
        }
        return;
      }

      // Right-click: delete
      if (isRightClick) {
        if (existingSymbol) {
          removeSymbol(existingSymbol.id);
        }
        return;
      }

      if (interiorMark(readVertexSymbol(symbolType)) && !existingSymbol) {
        if (target.type !== 'vertex') return;
        if (useTopology) {
          if (topology?.vertices.get(target.id)?.adjacentCells.length !== 4) return;
        } else {
          const index = getVertexIndexById(target.id, grid);
          if (!index) return;
          const row = index.row - (grid.marginTop ?? 0), col = index.col - (grid.marginLeft ?? 0);
          if (row <= 0 || row >= grid.rows || col <= 0 || col >= grid.cols) return;
        }
      }

      // Helper: remove line at the same edge when adding peke
      const applyOnAddEffects = () => {
        if (metadata.onAdd?.removeLineAtEdge && targetId) {
          if (target.type !== 'edge') return;
          const context = { grid, topology, useTopology };
          const endpoints = resolveLinePoints({ id: '', edgeId: targetId, lineTarget: 'edge',
            layer: dataLayer, color, style: 'solid', thickness: 'normal' }, context);
          if (!endpoints) return;
          const existingLine = Object.values(puzzle[dataLayer].lines).find(line => {
            const points = resolveLinePoints(line, context);
            return points && ((sameBoardPoint(points[0], endpoints[0]) && sameBoardPoint(points[1], endpoints[1])) ||
              (sameBoardPoint(points[0], endpoints[1]) && sameBoardPoint(points[1], endpoints[0])));
          });
          if (existingLine) {
            removeLine(existingLine.id);
          }
        }
      };

      // Remove conflicting symbols
      const removeConflicts = () => {
        const conflicts = findConflictingSymbols(
          Object.fromEntries(Object.entries(layerData.symbols).filter(([, symbol]) => sameTarget(symbol))),
          targetId,
          symbolType,
          objectKey
        );
        for (const conflict of conflicts) {
          removeSymbol(conflict.id);
        }
      };

      // Build symbol props
      const isMultiDirection = (MULTI_DIRECTION_ARROWS as readonly string[]).includes(symbolType);
      const symbolProps = {
        cellId: targetId,
        pointType: target.type,
        symbolType,
        size: toolSettings.symbolSize,
        rotation,
        color,
        layer: dataLayer,
        objectKey,
        ...(isMultiDirection && {
          directions: [...toolSettings.multiDirections],
          directionAngles: [...(toolSettings.multiDirectionAngles || [])],
        }),
      };

      // Handle based on inputMode
      if (inputMode === 'add') {
        if (existingSymbol && options?.rotationOverride !== undefined) {
          rotateSymbol(existingSymbol.id, options.rotationOverride);
        } else if (!existingSymbol) {
          removeConflicts();
          applyOnAddEffects();
          addSymbol(symbolProps);
        }
        return;
      }

      if (inputMode === 'remove') {
        if (existingSymbol) {
          removeSymbol(existingSymbol.id);
        }
        return;
      }

      // Toggle mode
      if (existingSymbol) {
        if (existingSymbol.color === color) {
          removeSymbol(existingSymbol.id);
        } else {
          removeSymbol(existingSymbol.id);
          removeConflicts();
          applyOnAddEffects();
          addSymbol(symbolProps);
        }
      } else {
        removeConflicts();
        applyOnAddEffects();
        addSymbol(symbolProps);
      }
    },
    [grid, puzzle, activeLayer, editableLayer, toolSettings, addSymbol, removeSymbol, rotateSymbol, removeLine, useTopology, topology, store, currentSchemaId]
  );

  // Special tools and ordered clue paths
  const handleSpecialTool = useCallback(
    (point: Point, isStart: boolean, isEnd: boolean, isRightClick: boolean) => {
      if (!editableLayer) return;
      const cellId = findCellId(point);
      if (workspaceGuide && currentSchemaId === null) {
        if (isStart || isEnd || isRightClick) setSpecialPath([]);
        if (editableLayer !== 'problem' || toolSettings.currentTool !== 'special-' + workspaceGuide || cellId === null) return;
        if (!isEnd && !isRightClick) {
          setSpecialPath(path => isStart ? [cellId] : !path.length ? path :
            handlePathContinuation(path, cellId, { allowReuse: true }));
          return;
        }
        if (!isStart && !isRightClick && !specialPath.length) return;
        const points = isStart || isRightClick ? [cellId] : finalizeCellPath(specialPath, cellId);
        const state = store.getState();
        if (state.grid !== grid || state.topology !== topology || state.useTopology !== useTopology ||
            state.puzzle.problem !== puzzle.problem || state.activeLayer !== activeLayer) return;
        const board = lattice({ ...state, referenceMode: useTopology ? 'topology' : 'grid' });
        if (!board || board.rows.some(row => row.length !== board.w) || !board.cells.has(cellId)) return;
        const placed = state.puzzle.problem.specials;
        if (points.length === 1) {
          const matches = Object.entries(placed).filter(([, path]) => path.type === workspaceGuide && path.points.includes(cellId));
          if (matches.length === 1 && matches[0][0] === matches[0][1].id) removeSpecial(matches[0][0]);
          return;
        }
        // Validate the entire stroke on the current board before creating history.
        try { projectGuides(workspaceGuide, board.rows, placed, points); } catch { return; }
        addSpecial({ type: workspaceGuide, color: guideColor, points, layer: 'problem' });
        return;
      }
      if (!cellId) return;

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];
      const specialType = toolSettings.currentTool.replace('special-', '') as 'thermo' | 'arrow';

      if (isRightClick) {
        const existingSpecial = Object.values(layerData.specials).find(
          (s) => s.type === specialType && s.points.includes(cellId)
        );
        if (existingSpecial) {
          removeSpecial(existingSpecial.id);
        }
        return;
      }

      if (isStart) {
        setSpecialPath([cellId]);
      } else if (!isEnd) {
        setSpecialPath((prev) => handlePathContinuation(prev, cellId, {
          allowReuse: true,
          enforceAdjacency: false,
        }));
      }

      if (isEnd && specialPath.length >= 1) {
        const finalPath = finalizeCellPath(specialPath, cellId, {
          allowReuse: true,
          enforceAdjacency: false,
          minCells: 2,
        });

        if (finalPath.length >= 2) {
          addSpecial({
            type: specialType,
            points: finalPath,
            color: specialType === 'thermo' ? '#c0c0c0' : '#000000',
            layer: dataLayer,
          });
        }
        setSpecialPath([]);
      }
    },
    [puzzle, editableLayer, toolSettings, specialPath, addSpecial, removeSpecial, setSpecialPath, findCellId,
      workspaceGuide, currentSchemaId, store, grid, topology, useTopology, activeLayer]
  );

  // Handle text tool
  const handleTextTool = useCallback(
    (point: Point, isRightClick: boolean) => {
      if (!editableLayer) return null;
      const cellId = findCellId(point, { allowOutboard: shouldAllowOutboardForTool(toolSettings.currentTool, activeLayer) });
      if (!cellId) return null;

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];
      const textType = toolSettings.currentTool.replace('text-', '');

      const existingText = Object.values(layerData.symbols).find(
        (s) => s.cellId === cellId && resolveBoardPoint(s.cellId, s.pointType, { grid, useTopology, topology })?.type === 'cell' && s.symbolType.startsWith('text-')
      );

      if (isRightClick && existingText) {
        removeSymbol(existingText.id);
        return null;
      } else if (!isRightClick) {
        return { cellId, existingText, textType };
      }
      return null;
    },
    [puzzle, activeLayer, editableLayer, toolSettings.currentTool, removeSymbol, findCellId, grid, useTopology, topology]
  );

  const outlining = workspaceOutlines && currentSchemaId === null && editableLayer === 'problem';

  // Handle cage tool
  const handleCageTool = useCallback(
    (point: Point, isStart: boolean, isEnd: boolean, isRightClick: boolean) => {
      if (!editableLayer) return;
      const cellId = findCellId(point);
      if (!cellId) {
        if (outlining && (isEnd || isStart)) setSpecialPath([]);
        return;
      }

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];

      if (outlining && !isRightClick) {
        // Unlike freehand cages these are disjoint sets. Revisiting a cell
        // lets the pointer trace a branch without losing earlier members.
        if (!isEnd) {
          setSpecialPath(path => isStart ? [cellId] :
            !path.length || path.includes(cellId) ? path : [...path, cellId]);
          return;
        }
        setSpecialPath([]);
        if (!isStart && !specialPath.length) return;
        const cells = isStart ? [cellId] : specialPath.includes(cellId) ? specialPath : [...specialPath, cellId];
        const selected = new Set(cells);
        const hits = Object.values(layerData.cages).filter(cage => cage.cells.some(c => selected.has(c)));
        if (hits.length) {
          if (cells.length === 1 && hits.length === 1) removeCage(hits[0].id);
          return;
        }
        const connected = cells.every((c, i) => !i || cells.some((other, j) =>
          j < i && areCellsAdjacent(c, other, useTopology, topology, grid)));
        if (connected) addCage({ cells, style: 'solid', color: '#000000', layer: dataLayer });
        return;
      }

      if (isRightClick) {
        const existingCage = Object.values(layerData.cages).find(
          (c) => c.cells.includes(cellId)
        );
        if (existingCage) {
          removeCage(existingCage.id);
        }
        return;
      }

      if (isStart) {
        setSpecialPath([cellId]);
      } else if (!isEnd) {
        setSpecialPath((prev) => handlePathContinuation(prev, cellId, {
          allowReuse: false,
          enforceAdjacency: false,
        }));
      }

      if (isEnd && specialPath.length >= 1) {
        const finalCells = finalizeCellPath(specialPath, cellId, {
          allowReuse: false,
          enforceAdjacency: false,
          minCells: 1,
        });

        if (finalCells.length >= 1) {
          addCage({
            cells: finalCells,
            style: 'dashed',
            color: '#000000',
            layer: dataLayer,
          });
        }
        setSpecialPath([]);
      }
    },
    [puzzle, editableLayer, specialPath, addCage, removeCage, setSpecialPath, findCellId, outlining, useTopology, topology, grid]
  );

  // Handle BoxLine tool
  const handleBoxLineTool = useCallback(
    (point: Point, isStart: boolean, isEnd: boolean, isRightClick: boolean) => {
      if (!editableLayer) return;
      const cellId = findCellId(point);
      if (!cellId) return;

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];
      const boxLines = layerData.boxLines || {};

      if (isRightClick) {
        const existingBoxLine = Object.values(boxLines).find(
          (b) => b.cells.includes(cellId)
        );
        if (existingBoxLine) {
          removeBoxLine(existingBoxLine.id);
        }
        return;
      }

      if (isStart) {
        setSpecialPath([cellId]);
      } else if (!isEnd) {
        setSpecialPath((prev) => handlePathContinuation(prev, cellId, {
          allowReuse: false,
          enforceAdjacency: true,
          useTopology,
          topology,
          grid,
        }));
      }

      if (isEnd && specialPath.length >= 1) {
        const finalPath = finalizeCellPath(specialPath, cellId, {
          allowReuse: false,
          enforceAdjacency: true,
          useTopology,
          topology,
          grid,
          minCells: 1,
        });

        if (finalPath.length >= 1) {
          addBoxLine({
            cells: finalPath,
            color: toolSettings.color,
            layer: dataLayer,
          });
        }
        setSpecialPath([]);
      }
    },
    [grid, puzzle, editableLayer, toolSettings.color, specialPath, addBoxLine, removeBoxLine, setSpecialPath, findCellId, useTopology, topology]
  );

  return {
    handleNumberTool,
    handleSymbolTool,
    handleSpecialTool,
    handleTextTool,
    handleCageTool,
    handleBoxLineTool,
  };
}
