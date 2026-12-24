/**
 * Action Types and Definitions for PuzzleKit
 *
 * Based on crossword app's Action pattern:
 * - All state mutations go through actions
 * - Actions are atomic and reversible
 * - Actions can be batched for group undo/redo
 */

import type { GridTopology } from '../utils/gridTopology';

import type {
  LayerType,
  DataLayerType,
  SurfaceElement,
  VertexSurfaceElement,
  LineElement,
  EdgeElement,
  WallElement,
  NumberElement,
  SymbolElement,
  CageElement,
  SpecialElement,
  BoxLineElement,
  GridConfig,
  PuzzleState,
  KakuroClueElement,
} from '../types';

// ========================================
// Element Type Mapping
// ========================================

// Map element names to their types
type ElementTypeMap = {
  SURFACE: SurfaceElement;
  VERTEX_SURFACE: VertexSurfaceElement;
  LINE: LineElement;
  EDGE: EdgeElement;
  WALL: WallElement;
  NUMBER: NumberElement;
  SYMBOL: SymbolElement;
  CAGE: CageElement;
  SPECIAL: SpecialElement;
  BOXLINE: BoxLineElement;
};

type ElementName = keyof ElementTypeMap;

// ========================================
// Generic Element Actions
// ========================================

// Generic Add action for any element type
interface AddElementAction<N extends ElementName> {
  type: `ADD_${N}`;
  element: ElementTypeMap[N];
}

// Generic Remove action for any element type
interface RemoveElementAction<N extends ElementName> {
  type: `REMOVE_${N}`;
  id: string;
  element: ElementTypeMap[N];
}

// Specific element actions (for type inference)
export type AddVertexSurfaceAction = AddElementAction<'VERTEX_SURFACE'>;
export type RemoveVertexSurfaceAction = RemoveElementAction<'VERTEX_SURFACE'>;
export type AddSurfaceAction = AddElementAction<'SURFACE'>;
export type RemoveSurfaceAction = RemoveElementAction<'SURFACE'>;
export type AddLineAction = AddElementAction<'LINE'>;
export type RemoveLineAction = RemoveElementAction<'LINE'>;
export type AddEdgeAction = AddElementAction<'EDGE'>;
export type RemoveEdgeAction = RemoveElementAction<'EDGE'>;
export type AddWallAction = AddElementAction<'WALL'>;
export type RemoveWallAction = RemoveElementAction<'WALL'>;
export type AddNumberAction = AddElementAction<'NUMBER'>;
export type RemoveNumberAction = RemoveElementAction<'NUMBER'>;
export type AddSymbolAction = AddElementAction<'SYMBOL'>;
export type RemoveSymbolAction = RemoveElementAction<'SYMBOL'>;
export type AddCageAction = AddElementAction<'CAGE'>;
export type RemoveCageAction = RemoveElementAction<'CAGE'>;
export type AddSpecialAction = AddElementAction<'SPECIAL'>;
export type RemoveSpecialAction = RemoveElementAction<'SPECIAL'>;
export type AddBoxLineAction = AddElementAction<'BOXLINE'>;
export type RemoveBoxLineAction = RemoveElementAction<'BOXLINE'>;

// Special action for number updates
export interface UpdateNumberAction {
  type: 'UPDATE_NUMBER';
  id: string;
  previousValue: string;
  newValue: string;
  layer: DataLayerType;
}

// Special action for line updates (color, style, thickness)
export interface UpdateLineAction {
  type: 'UPDATE_LINE';
  id: string;
  previousElement: LineElement;
  newElement: LineElement;
  layer: DataLayerType;
}

// ========================================
// Layer Actions
// ========================================

export interface SetActiveLayerAction {
  type: 'SET_ACTIVE_LAYER';
  layer: LayerType;
  previousLayer: LayerType;
}

export interface ClearLayerAction {
  type: 'CLEAR_LAYER';
  layer: 'problem' | 'answer';
  previousState: PuzzleState['problem'] | PuzzleState['answer'];
  restore?: boolean;
}

// ========================================
// Grid Actions
// ========================================

export interface EditGridGeometryAction {
  type: 'EDIT_GRID_GEOMETRY';
  before: GridGeometrySnapshot;
  after: GridGeometrySnapshot;
  description: string;
}

export interface GridGeometrySnapshot {
  grid: GridConfig;
  topology: GridTopology | null;
  useTopology?: boolean;
  topologyPreset?: import('../utils/gridTopology').TopologyPreset;
  topologyIntensity?: number;
  editingState?: Pick<import('./slices/types').PuzzleStore,
    'puzzle' | 'trialStack' | 'trialStage' | 'selectedElements' | 'hoverCell' | 'cursorCell' | 'numberSelection'>;
}

export interface SetBoardRotationAction {
  type: 'SET_BOARD_ROTATION';
  before: number;
  after: number;
}

export interface SetGridAction {
  type: 'SET_GRID';
  grid: Partial<GridConfig>;
  previousGrid: GridConfig;
}

// ========================================
// Batch Action
// ========================================

export interface BatchAction {
  type: 'BATCH';
  actions: PuzzleAction[];
  description?: string;
}

/** A group edit can reorder members and reverse individual arrow segments. */
export interface LineGroupSnapshot {
  groups: PuzzleState['problem']['lineGroups'];
  lines: Record<string, LineElement>;
}

export interface EditLineGroupsAction {
  type: 'EDIT_LINE_GROUPS';
  layer: DataLayerType;
  before: LineGroupSnapshot;
  after: LineGroupSnapshot;
}

/** Room labels and their visible borders are one reversible edit. */
export interface EditRoomBordersAction {
  type: 'EDIT_ROOM_BORDERS';
  before: Pick<PuzzleState['problem'], 'lines' | 'roomMap'>;
  after: Pick<PuzzleState['problem'], 'lines' | 'roomMap'>;
}

// ========================================
// Union of All Actions
// ========================================

type OutsideFields = Pick<import('../types').PuzzleElements, 'rowClues' | 'colClues'>;

export interface SetRuleParametersAction {
  type: 'SET_RULE_PARAMETERS';
  before: Pick<PuzzleState['problem'], 'ruleParameters'>;
  after: Pick<PuzzleState['problem'], 'ruleParameters'>;
}

export interface SetRingCluesAction {
  type: 'SET_RING_CLUES';
  before: Pick<PuzzleState['problem'], 'tapaClues'>;
  after: Pick<PuzzleState['problem'], 'tapaClues'>;
}

export interface SetOutsideCluesAction {
  type: 'SET_OUTSIDE_CLUES';
  before: OutsideFields;
  after: OutsideFields;
}

export interface SetKakuroCluesAction {
  type: 'SET_KAKURO_CLUES';
  before: Record<string, KakuroClueElement> | undefined;
  after: Record<string, KakuroClueElement> | undefined;
}

export type PuzzleAction =
  | EditLineGroupsAction
  | EditRoomBordersAction
  | SetKakuroCluesAction
  | SetRingCluesAction
  | SetOutsideCluesAction
  | SetRuleParametersAction
  // Element operations
  | AddVertexSurfaceAction
  | RemoveVertexSurfaceAction
  | AddSurfaceAction
  | RemoveSurfaceAction
  | AddLineAction
  | RemoveLineAction
  | UpdateLineAction
  | AddEdgeAction
  | RemoveEdgeAction
  | AddWallAction
  | RemoveWallAction
  | AddNumberAction
  | RemoveNumberAction
  | UpdateNumberAction
  | AddSymbolAction
  | RemoveSymbolAction
  | AddCageAction
  | RemoveCageAction
  | AddSpecialAction
  | RemoveSpecialAction
  | AddBoxLineAction
  | RemoveBoxLineAction
  // Layer operations
  | SetActiveLayerAction
  | ClearLayerAction
  // Grid operations
  | SetBoardRotationAction
  | SetGridAction
  | EditGridGeometryAction
  // Batch operations
  | BatchAction;

// ========================================
// Generic Action Creators
// ========================================

// Factory for creating add action creators
function createAddActionCreator<N extends ElementName>(name: N) {
  return (element: ElementTypeMap[N]): AddElementAction<N> => ({
    type: `ADD_${name}` as const,
    element,
  });
}

// Factory for creating remove action creators
function createRemoveActionCreator<N extends ElementName>(name: N) {
  return (id: string, element: ElementTypeMap[N]): RemoveElementAction<N> => ({
    type: `REMOVE_${name}` as const,
    id,
    element,
  });
}

export const createAddVertexSurfaceAction = createAddActionCreator('VERTEX_SURFACE');
export const createRemoveVertexSurfaceAction = createRemoveActionCreator('VERTEX_SURFACE');

// Element action creators using the factories
export const createAddSurfaceAction = createAddActionCreator('SURFACE');
export const createRemoveSurfaceAction = createRemoveActionCreator('SURFACE');
export const createAddLineAction = createAddActionCreator('LINE');
export const createRemoveLineAction = createRemoveActionCreator('LINE');
export const createAddEdgeAction = createAddActionCreator('EDGE');
export const createRemoveEdgeAction = createRemoveActionCreator('EDGE');
export const createAddWallAction = createAddActionCreator('WALL');
export const createRemoveWallAction = createRemoveActionCreator('WALL');
export const createAddNumberAction = createAddActionCreator('NUMBER');
export const createRemoveNumberAction = createRemoveActionCreator('NUMBER');
export const createAddSymbolAction = createAddActionCreator('SYMBOL');
export const createRemoveSymbolAction = createRemoveActionCreator('SYMBOL');
export const createAddCageAction = createAddActionCreator('CAGE');
export const createRemoveCageAction = createRemoveActionCreator('CAGE');
export const createAddSpecialAction = createAddActionCreator('SPECIAL');
export const createRemoveSpecialAction = createRemoveActionCreator('SPECIAL');
export const createAddBoxLineAction = createAddActionCreator('BOXLINE');
export const createRemoveBoxLineAction = createRemoveActionCreator('BOXLINE');

// Special action creators
export const createUpdateNumberAction = (
  id: string,
  previousValue: string,
  newValue: string,
  layer: DataLayerType
): UpdateNumberAction => ({
  type: 'UPDATE_NUMBER',
  id,
  previousValue,
  newValue,
  layer,
});

export const createUpdateLineAction = (
  id: string,
  previousElement: LineElement,
  newElement: LineElement,
  layer: DataLayerType
): UpdateLineAction => ({
  type: 'UPDATE_LINE',
  id,
  previousElement,
  newElement,
  layer,
});

export const createBatchAction = (actions: PuzzleAction[], description?: string): BatchAction => ({
  type: 'BATCH',
  actions,
  description,
});

// ========================================
// Action Reversal (for undo)
// ========================================

// Helper to reverse element actions
function reverseElementAction<N extends ElementName>(
  actionType: string,
  action: PuzzleAction
): PuzzleAction | null {
  if (actionType.startsWith('ADD_')) {
    const name = actionType.slice(4) as N;
    const addAction = action as AddElementAction<N>;
    return {
      type: `REMOVE_${name}`,
      id: addAction.element.id,
      element: addAction.element,
    } as PuzzleAction;
  }
  if (actionType.startsWith('REMOVE_')) {
    const name = actionType.slice(7) as N;
    const removeAction = action as RemoveElementAction<N>;
    return {
      type: `ADD_${name}`,
      element: removeAction.element,
    } as PuzzleAction;
  }
  return null;
}

export function reverseAction(action: PuzzleAction): PuzzleAction {
  // Try to handle as element action
  const elementReversed = reverseElementAction(action.type, action);
  if (elementReversed) {
    return elementReversed;
  }

  // Handle special cases
  switch (action.type) {
    case 'EDIT_LINE_GROUPS':
      return { ...action, before: action.after, after: action.before };
    case 'EDIT_ROOM_BORDERS':
      return { ...action, before: action.after, after: action.before };
    case 'SET_RULE_PARAMETERS':
      return { ...action, before: action.after, after: action.before };
    case 'SET_RING_CLUES':
      return { ...action, before: action.after, after: action.before };
    case 'SET_OUTSIDE_CLUES':
      return { ...action, before: action.after, after: action.before };
    case 'SET_KAKURO_CLUES':
      return { ...action, before: action.after, after: action.before };
    case 'UPDATE_NUMBER':
      return {
        type: 'UPDATE_NUMBER',
        id: action.id,
        previousValue: action.newValue,
        newValue: action.previousValue,
        layer: action.layer,
      };
    case 'UPDATE_LINE':
      return {
        type: 'UPDATE_LINE',
        id: action.id,
        previousElement: action.newElement,
        newElement: action.previousElement,
        layer: action.layer,
      };
    case 'SET_ACTIVE_LAYER':
      return {
        type: 'SET_ACTIVE_LAYER',
        layer: action.previousLayer,
        previousLayer: action.layer,
      };
    case 'CLEAR_LAYER':
      return { ...action, restore: !action.restore };
    case 'SET_BOARD_ROTATION':
      return { ...action, before: action.after, after: action.before };
    case 'EDIT_GRID_GEOMETRY':
      return { ...action, before: action.after, after: action.before };
    case 'SET_GRID':
      return {
        type: 'SET_GRID',
        grid: action.previousGrid,
        previousGrid: { ...action.previousGrid, ...action.grid },
      };
    case 'BATCH':
      return {
        type: 'BATCH',
        actions: action.actions.map(reverseAction).reverse(),
        description: action.description ? `Undo: ${action.description}` : undefined,
      };
    default:
      return action;
  }
}

// ========================================
// Action Description (for UI display)
// ========================================

// Description mapping for element actions
const ELEMENT_ACTION_DESCRIPTIONS: Record<string, string> = {
  EDIT_LINE_GROUPS: 'Edit line groups',
  EDIT_ROOM_BORDERS: 'Edit room borders',
  ADD_VERTEX_SURFACE: 'Shade vertex',
  REMOVE_VERTEX_SURFACE: 'Erase vertex shading',
  ADD_SURFACE: 'Add surface',
  REMOVE_SURFACE: 'Remove surface',
  ADD_LINE: 'Add line',
  REMOVE_LINE: 'Remove line',
  UPDATE_LINE: 'Update line',
  ADD_EDGE: 'Add edge',
  REMOVE_EDGE: 'Remove edge',
  ADD_WALL: 'Add wall',
  REMOVE_WALL: 'Remove wall',
  ADD_NUMBER: 'Add number',
  REMOVE_NUMBER: 'Remove number',
  ADD_SYMBOL: 'Add symbol',
  REMOVE_SYMBOL: 'Remove symbol',
  ADD_CAGE: 'Add cage',
  REMOVE_CAGE: 'Remove cage',
  ADD_SPECIAL: 'Add special',
  REMOVE_SPECIAL: 'Remove special',
  ADD_BOXLINE: 'Add boxline',
  REMOVE_BOXLINE: 'Remove boxline',
};

export function getActionDescription(action: PuzzleAction): string {
  // Check element action descriptions
  const elementDescription = ELEMENT_ACTION_DESCRIPTIONS[action.type];
  if (elementDescription) {
    return elementDescription;
  }

  // Handle special cases
  switch (action.type) {
    case 'SET_RULE_PARAMETERS':
      return 'Edit rule parameters';
    case 'SET_RING_CLUES':
      return 'Edit ring clue';
    case 'SET_OUTSIDE_CLUES':
      return 'Edit outside clues';
    case 'SET_KAKURO_CLUES':
      return 'Edit Kakuro clue';
    case 'UPDATE_NUMBER':
      return 'Update number';
    case 'SET_ACTIVE_LAYER':
      return `Switch to ${action.layer} layer`;
    case 'CLEAR_LAYER':
      return `Clear ${action.layer} layer`;
    case 'SET_BOARD_ROTATION':
      return 'Rotate board';
    case 'SET_GRID':
      return 'Update grid settings';
    case 'EDIT_GRID_GEOMETRY':
      return action.description;
    case 'BATCH':
      return action.description || `${action.actions.length} operations`;
    default:
      return 'Unknown action';
  }
}
