import type { BoardGeometry } from '../../constraints/helpers/markedVertices';
import type { Guide } from '../../constraints/helpers/cellGuides';
import type { DirectionEdit } from '../../utils/directionSymbols';
import type { CellSelection, CellSelectionRequest } from '../../utils/cellSelection';
import type { AnnotationSelection, AnnotationRef } from '../../utils/annotationSelection';
/**
 * Shared types for store slices
 */

import type { StateCreator } from 'zustand';
import type {
  LayerType,
  DataLayerType,
  ToolType,
  ToolCategory,
  GridConfig,
  PuzzleState,
  CanvasState,
  ToolSettings,
  SurfaceElement,
  VertexSurfaceElement,
  LineElement,
  LineGroup,
  EdgeElement,
  WallElement,
  NumberElement,
  SymbolElement,
  CageElement,
  SpecialElement,
  BoxLineElement,
  PuzzleElements,
} from '../../types';
import type { GridTopology, TopologyPreset } from '../../utils/gridTopology';

// Re-export PuzzleStateSlice from actionExecutor for backward compatibility
export type { PuzzleStateSlice } from '../actionExecutor';

// ========================================
// Helper functions (shared across slices)
// ========================================

export const createEmptyElements = (): PuzzleElements => ({
  surfaces: {},
  lines: {},
  edges: {},
  walls: {},
  numbers: {},
  symbols: {},
  cages: {},
  specials: {},
  boxLines: {},
});

export const createEmptyState = (): PuzzleState => ({
  problem: createEmptyElements(),
  answer: createEmptyElements(),
});

export const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  currentTool: 'surface-fill',
  currentCategory: 'surface',
  color: '#000000',
  secondaryColor: '#CFCFCF',
  cursorCellColor: '#00A000',
  cursorCellThickness: 3,
  lineStyle: 'solid',
  lineThickness: 'normal',
  symbolSize: 'medium',
  numberSize: 'medium',
  symbolRotation: 0,  // Default to up (0° = up)
  numberPosition: 'center',
  cornerIndex: 0,
  sideIndex: 0,
  numberInputMode: 'number',
  numberInputCase: 'upper',
  numberInputKana: 'hiragana',
  numberWordDirection: 'horizontal',
  selectedCandidates: [],
  arrowDirection: -1, // -1 = no direction (default), 0=up, 1=left, 2=right, 3=down
  arrowAngle: null as number | null, // Arbitrary angle in degrees (null = use arrowDirection)
  multicolorSlots: [1, 0, 0, 0],
  multicolorPattern: 'cross',
  multicolorCustomColors: [],
  multicolorSwatches: [],
  lineGridPoints: ['cell'],
  lineDirections: ['orthogonal'],
  lineHalfMode: false,
  symbolGridPoints: ['cell'],
  symbolSubMode: 'icon',  // Default to icon mode (symbol palette)
  surfaceButtonMode: '2-button',  // Default to 2-button (left=shade, right=unshade)
  inputConstraint: 'none',  // Default to no input constraint
  multiDirections: [true, true, true, true, true, true, true, true],  // All directions enabled by default
  multiDirectionAngles: [0, 45, 90, 135, 180, 225, 270, 315],  // Default 8-way angles (0=up, clockwise)
};

// ========================================
// Slice Interfaces
// ========================================

export interface GridSlice {
  gridChangeBlocked: boolean;
  dismissGridWarning: () => void;
  grid: GridConfig;
  setGrid: (grid: Partial<GridConfig>) => void;
  setBoardRotation: (angle: number) => void;

  // Topology mode
  useTopology: boolean;
  setUseTopology: (useTopology: boolean) => import('../../utils/referenceModeMigration').ReferenceModeChangeResult;
  topology: GridTopology | null;
  updateTopology: () => void;

  // Topology preset
  topologyPreset: TopologyPreset;
  topologyIntensity: number;
  setTopologyPreset: (preset: TopologyPreset) => void;
  setTopologyIntensity: (intensity: number) => void;
  applyTopologyPreset: () => void;

  // Preview topology
  previewTopology: GridTopology | null;
  previewGrid: GridConfig | null;
  /** Ephemeral render projection, valid only for the captured source objects. */
  previewState: {
    source: Pick<PuzzleStore, 'grid' | 'topology' | 'puzzle' | 'trialStack' | 'useTopology' | 'topologyPreset' | 'topologyIntensity'>;
    puzzle: PuzzleState;
    trialStack: PuzzleElements[];
    useTopology: boolean;
  } | null;
  setPreviewGrid: (config: {
    gridType: import('../../types').GridType;
    rows: number;
    cols: number;
    cellSize?: number;
    level?: number;
    isometricFaces?: import('../../types').IsometricFace[];
    isometricView?: import('../../types').IsometricView;
  } | null) => void;

  // Show adjacency lines
  showAdjacency: boolean;
  setShowAdjacency: (show: boolean) => void;

  // Grid cell enabled/disabled
  toggleCellDisabled: (cellId: string) => void;
  setCellDisabled: (cellId: string, disabled: boolean, skipTopologyRegeneration?: boolean) => void;

  // Sculpt mode
  sculptMode: 'rotate' | 'cut';
  setSculptMode: (mode: 'rotate' | 'cut') => void;
  sculptRotateCluster: (vertexId: string) => void;
  sculptCutCluster: (vertexId: string) => void;

  // Merge/Split cells
  mergeCells: (cellIds: string[]) => void;
  unmergeCells: (cellIds: string[]) => void;
  addSplitLine: (cellId: string, startVertexId: string, endVertexId: string) => void;
  removeSplitLine: (cellId: string) => void;
  clearSplitLines: () => void;

  // Grid resize
  resizeGrid: (newConfig: Partial<GridConfig>) => void;
}

export interface ElementsSlice {
  addVertexSurface: (element: Omit<VertexSurfaceElement, 'id'>) => string;
  removeVertexSurface: (id: string) => void;
  puzzle: PuzzleState;

  // Element operations
  addSurface: (element: Omit<SurfaceElement, 'id'>) => string;
  removeSurface: (id: string) => void;
  addLine: (element: Omit<LineElement, 'id'>) => string;
  removeLine: (id: string) => void;
  updateLine: (id: string, updates: Partial<Pick<LineElement, 'color' | 'style' | 'thickness' | 'directed' | 'arrowDirection'>>) => void;
  addEdge: (element: Omit<EdgeElement, 'id'>) => string;
  removeEdge: (id: string) => void;
  addWall: (element: Omit<WallElement, 'id'>) => string;
  removeWall: (id: string) => void;
  setRuleSheets: (sheets: import('../../constraints/helpers/clueSheets').ClueSheet[]) => boolean;
  setUnlimitedFloors: (unlimited: boolean) => boolean;
  setRuleShape: (shape: 'sashigane' | 'l-route') => boolean;
  setRuleList: (entries: string[]) => boolean;
  setRuleCount: (key: import('../../constraints/helpers/boardCounts').BoardCount, size: number) => boolean;
  setClusterSize: (size: number) => boolean;
  setRingClue: (cellId: string, text: string) => boolean;
  setOutsideClue: (axis: 'row' | 'col', index: number, text: string,
    side?: import('../../constraints/helpers/perimeter').PerimeterSide) => boolean;
  setKakuroClue: (cellId: string, values: { horizontal: number | null; vertical: number | null } | null) => void;
  addNumber: (element: Omit<NumberElement, 'id'>) => string;
  removeNumber: (id: string) => void;
  updateNumber: (id: string, value: string, appearance?: Partial<Pick<NumberElement, 'color' | 'size' | 'clueShade' | 'direction'>>) => void;
  addSymbol: (element: Omit<SymbolElement, 'id'>) => string;
  removeSymbol: (id: string) => void;
  resizeSymbol: (id: string, size: SymbolElement['size']) => void;
  rotateSymbol: (id: string, rotation: number) => void;
  editDirectionSymbol: (change: DirectionEdit) => void;
  addCage: (element: Omit<CageElement, 'id'>) => string;
  removeCage: (id: string) => void;
  addSpecial: (element: Omit<SpecialElement, 'id'>) => string;
  removeSpecial: (id: string) => void;
  shortenSpecial: (id: string) => void;
  addBoxLine: (element: Omit<BoxLineElement, 'id'>) => string;
  removeBoxLine: (id: string) => void;
  updateBoxLine: (id: string, cells: string[]) => void;
  addDirectionalClue: (element: Omit<import('../../types').PenpaDirectionalClue, 'id'>) => string;
  removeDirectionalClue: (id: string) => void;

  // Line group operations (for arrow chains, etc.)
  addLineGroup: (lineIds: string[], groupType: LineGroup['groupType']) => string;
  removeLineGroup: (groupId: string) => void;
  addLinesToGroup: (groupId: string, lineIds: string[]) => void;
  removeLinesFromGroup: (groupId: string, lineIds: string[]) => void;
  getLineGroup: (lineId: string) => LineGroup | undefined;
  splitLineGroup: (groupId: string, splitAtLineId: string) => {
    group1: LineGroup | null;
    group2: LineGroup | null;
  };
  normalizeLineGroup: (groupId: string) => void;
  /** Group selected lines by connectivity (any direction). Returns created group IDs. */
  groupSelectedLinesByConnectivity: (lineIds: string[]) => string[];
  /** Group selected lines by collinearity (same direction only). Returns created group IDs. */
  groupSelectedLinesByCollinearity: (lineIds: string[]) => string[];

  // Room map (for Heyawake, etc.)
  setRoomMap: (roomMap: import('../../types').RoomMap) => void;
  clearRoomMap: () => void;

  // Clear operations
  clearLayer: (layer: DataLayerType) => void;
  clearAll: () => void;
}

export interface CanvasSlice {
  canvas: CanvasState;
  setCanvasState: (state: Partial<CanvasState>) => void;
  setZoom: (zoom: number) => void;
  setPan: (x: number, y: number) => void;
  setPanMode: (enabled: boolean) => void;

  // Selection
  selectedElements: string[];
  setSelection: (ids: string[]) => void;
  clearSelection: () => void;
  annotationSelection: AnnotationSelection | null;
  setAnnotationSelection: (refs: AnnotationRef[]) => void;
  clearAnnotationSelection: () => void;
  removeSelectedAnnotations: () => void;

  // Hover cursor
  hoverCell: string | null;
  setHoverCell: (cellId: string | null) => void;

  // Cursor cell (last tapped cell for direction/multicolor panels)
  cursorCell: string | null;
  setCursorCell: (cellId: string | null) => void;

  // Number tool selection
  numberSelection: CellSelection | null;
  setNumberSelection: (cell: CellSelectionRequest | null) => void;

  // Highlighted lines (for preview in line list)
  highlightedLineIds: string[];
  setHighlightedLineIds: (ids: string[]) => void;

  // Drawing line IDs (lines being drawn in current drag, for live group preview)
  drawingLineIds: string[];
  setDrawingLineIds: (ids: string[]) => void;
}

export interface ToolSlice {
  toolSettings: ToolSettings;
  setToolSettings: (settings: Partial<ToolSettings>) => void;
  setTool: (tool: ToolType, category: ToolCategory) => void;

  // Grid mode subtabs (only used when activeLayer === 'grid')
  gridSubTab: 'shape' | 'display';
  setGridSubTab: (tab: 'shape' | 'display') => void;
  gridEditMode: 'preset' | 'merge' | 'split' | 'exclude' | 'sculpt';
  setGridEditMode: (mode: 'preset' | 'merge' | 'split' | 'exclude' | 'sculpt') => void;

  // Saved tool settings for normal mode (separate from constraint mode)
  savedNormalToolSettings: {
    problem: { tool: ToolType; category: ToolCategory };
    answer: { tool: ToolType; category: ToolCategory };
  };
  setSavedNormalToolSettings: (layer: 'problem' | 'answer', tool: ToolType, category: ToolCategory) => void;

  // UI panels
  isPropertiesPanelOpen: boolean;
  setPropertiesPanelOpen: (open: boolean) => void;
  togglePropertiesPanel: () => void;
}

export interface LayerSlice {
  activeLayer: LayerType;
  setActiveLayer: (layer: LayerType) => void;

  // Player mode (restrict edits to answer layer)
  isPlayerMode: boolean;
  setPlayerMode: (enabled: boolean) => void;

  // Layer visibility
  showProblemLayer: boolean;
  showAnswerLayer: boolean;
  showConstraintLayer: boolean;
  toggleProblemLayer: () => void;
  toggleAnswerLayer: () => void;
  toggleConstraintLayer: () => void;
}

// Constraint layer sub-categories: common, edit, play, check, highlight
export type ConstraintSubCategory = 'common' | 'edit' | 'play' | 'check' | 'highlight';

// pzprjs-style input modes
export type InputModeType = import('../../constraints/types').InputMode;

// Validation result type (from validators)
export interface ValidationResultState {
  complete: boolean;
  undecided: boolean;
  errors: {
    ruleId: string;
    failcode: string;
    messageKey: string;
    elements?: string[];
  }[];
}

export interface ConstraintSlice {
  // A rule may give the background its own slot under a center number.
  // Fixed and enclosed white cells also lock the answer without a number.
  workspaceSymbolReading?: import('../../constraints/helpers/cellHints').SymbolReading;
  workspaceBackground?: import('../../constraints/helpers/cellBackground').Background;
  // Otherwise symbols and surfaces lock the answer. 'all' also protects
  // center numbers. These controls are local to a store, never serialized.
  workspaceFixedClues?: 'marks' | 'all';
  workspaceCircleShade?: 'black' | 'only' | 'both';
  workspaceBorders?: Partial<Record<DataLayerType, 'interior' | 'all'>>;
  workspaceAreaArrows?: boolean;
  // A set with its own numeric controls should not cover the board with a second pad.
  workspaceInlineNumbers?: boolean;
  workspaceOutlines?: boolean;
  workspaceGuide?: Guide;
  workspaceBounds?: import('../../constraints/helpers/boardBounds').BoardBounds;
  workspacePartition?: import('../../constraints/helpers/fixedPartition').FixedPartition;
  workspaceLineStarts?: true;
  workspacePointCells?: true | 'tent' | 'boat' | 'ball' | 'disc';
  /** Gray and black are separate values, not interchangeable shading. */
  workspaceWallColors?: true;
  workspaceGrids?: boolean;
  workspaceCluePair?: import('../../constraints/helpers/cluePairs').CluePair;
  workspaceWrap?: boolean;
  workspaceRing?: import('../../constraints/helpers/runValues').RingFormat;
  workspaceHexRooms?: true;
  workspaceNumbers?: Partial<Record<DataLayerType, import('../../constraints/helpers/numberDomain').NumberSpec>>;
  workspaceOutside?: import('../../constraints/helpers/perimeter').OutsideCount |
    import('../../constraints/helpers/perimeter').OutsideSymbol;
  workspaceCellAnswers?: readonly string[];
  workspaceEdgeChoice?: 'cell' | 'edge';
  /** Fixed cell symbols for paths without a dedicated symbol alphabet. */
  workspacePathSymbols?: readonly string[];
  workspaceGeometry?: BoardGeometry;
  workspaceSheets?: import('../../constraints/helpers/clueSheets').SheetMode;
  workspaceList?: import('../../constraints/helpers/boardLists').BoardList;
  workspaceCount?: import('../../constraints/helpers/boardCounts').BoardCount;
  workspaceClusterSize?: boolean;
  workspaceInputs?: {
    fresh(rows: number, cols: number): import('../../rule-kit/shared/profile.js').InputSettings;
    clearProblem(): boolean;
    canResize(next: Pick<PuzzleStore, 'grid' | 'topology' | 'useTopology' | 'puzzle' | 'trialStack'>): boolean;
  };
  // Current puzzle schema ID (null = no preset selected)
  currentSchemaId: string | null;
  setCurrentSchemaId: (schemaId: string | null) => void;

  // Constraint sub-category selection
  constraintSubCategory: ConstraintSubCategory;
  setConstraintSubCategory: (category: ConstraintSubCategory) => void;

  // Current input mode (pzprjs-style)
  currentInputMode: InputModeType;
  savedInputModes: { edit: InputModeType; play: InputModeType };
  setInputMode: (mode: InputModeType) => void;

  // Validation rule overrides (rule ID → enabled/disabled)
  validationOverrides: Record<string, boolean>;
  setValidationOverride: (ruleId: string, enabled: boolean) => void;
  resetValidationOverrides: () => void;

  // Is a validation rule enabled?
  isRuleEnabled: (ruleId: string, defaultOn?: boolean) => boolean;

  // Highlight rule overrides (rule ID → enabled/disabled)
  highlightOverrides: Record<string, boolean>;
  setHighlightOverride: (ruleId: string, enabled: boolean) => void;
  resetHighlightOverrides: () => void;

  // Is a highlight rule enabled?
  isHighlightRuleEnabled: (ruleId: string, defaultOn?: boolean) => boolean;

  // Validation state
  lastValidationResult: ValidationResultState | null;
  isValidationModalOpen: boolean;
  showCorrectMessage: boolean;
  hasShownCorrectMessage: boolean;
  checkAnswer: () => ValidationResultState | null;
  openValidationModal: () => void;
  closeValidationModal: () => void;
}

export interface SolutionSlice {
  // Solution Area operations
  setSolutionArea: (cells: string[]) => void;
  toggleSolutionAreaCell: (cellId: string) => void;
  clearSolutionArea: () => void;
  enableSolutionArea: (enabled: boolean) => void;

  // Multicolor Surface operations
  setMulticolorSurface: (cellId: string, colors: number[], pattern?: 'cross' | 'x', customColors?: string[]) => void;
  removeMulticolorSurface: (cellId: string) => void;
  clearMulticolorSurfaces: () => void;
}

export interface HistorySlice {
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  startHistoryGroup: () => string;
  endHistoryGroup: () => void;
}

/**
 * Trial mode state management
 * Based on pzprjs trial mode implementation
 */
export interface TrialSlice {
  /** Current trial stage (0 = normal, >0 = in trial mode) */
  trialStage: number;
  /** Stack of saved states for each trial level */
  trialStack: PuzzleElements[];
  /** Trial mode color scheme by depth */
  trialColors: string[];

  /** Enter trial mode - save current answer state */
  enterTrial: () => void;
  /** Accept trial - keep current changes and exit one level */
  acceptTrial: () => void;
  /** Reject trial - discard changes and restore saved state */
  rejectTrial: () => void;
  /** Reject current trial only (for nested trials) */
  rejectCurrentTrial: () => void;
  /** Check if in trial mode */
  isInTrial: () => boolean;
  /** Get current trial color for UI hints */
  getCurrentTrialColor: () => string | null;
}

export interface PuzzleIOSlice {
  newPuzzle: (options?: {
    rows?: number;
    cols?: number;
    gridType?: import('../../types').GridType;
    cellSize?: number;
    level?: number;
    isometricFaces?: import('../../types').IsometricFace[];
    isometricView?: import('../../types').IsometricView;
    schemaId?: string;
  }) => void;
  exportPuzzle: () => string;
  importPuzzle: (json: string) => boolean;
}

// Re-export SolverSlice from solverSlice
export type { SolverSlice } from './solverSlice';

// Re-export cursor types from cursorSlice
export type { CursorSlice, CssCursorClass, CursorOverlay, CursorConfig } from './cursorSlice';

// Import CursorSlice for combined type
import type { CursorSlice } from './cursorSlice';
import type { SolverSlice } from './solverSlice';
import type { ActionExecutor } from '../actionExecutor';
import type { HistoryManager } from '../historyManager';
import type { PersistenceManager } from '../persistence';

export interface ManagerSlice {
  /** In-memory identity for this document. Not part of file data or undo history. */
  documentToken: object;
  actionExecutor: ActionExecutor;
  historyManager: HistoryManager;
  persistenceManager: PersistenceManager;
}

// Combined store type
export type PuzzleStore = GridSlice &
  ElementsSlice &
  CanvasSlice &
  ToolSlice &
  LayerSlice &
  ConstraintSlice &
  SolutionSlice &
  HistorySlice &
  TrialSlice &
  PuzzleIOSlice &
  CursorSlice &
  SolverSlice &
  ManagerSlice;

// Slice creator type
export type SliceCreator<T> = StateCreator<PuzzleStore, [], [], T>;
