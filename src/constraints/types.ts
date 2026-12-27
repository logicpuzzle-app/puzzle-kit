/**
 * Constraint Types - Type definitions for puzzle constraints
 *
 * Based on pzpr-puzzlink constraint design document
 */

export type NumberedLine = 'curvedata' | 'balloon' | 'slalom' | 'pencils' | 'bdwalk' | 'herugolf' | 'loopsp' | 'litherslink' | 'nuriloop' | 'keywest' | 'mintonette' | 'timebomb' | 'armyants';
export type TerrainKind = 'barns' | 'energywalk' | 'firewalk' | 'forestwalk' | 'geradeweg' | 'icewalk' |
  'koburin' | 'morningwalk' | 'reflect' | 'ringring' | 'waterwalk';
export type RoomLoopClue = 'rail' | 'diagonal' | 'pass' | 'turns' | 'unused' | 'symbols' | 'rectangles' | 'all' | 'shaded';
export type DivisionClue = 'between' | 'mat' | 'five' | 'four' | 'hetero' | 'square' | 'letter' | 'elbow' | 'compass' |
  'tetra' | 'penta' | 'lengths' | 'sign' | 'domino' | 'chocolate' | 'cities';
export type TilePuzzle = 'slant' | 'shakashaka' | 'slashPack';
export type EntryClue = 'degree' | 'permutation' | 'district' | 'spot' | 'skyline' | 'circles' | 'dots' | 'blocks' | 'sums' | 'abc' | 'signs' | 'directions';
export type FillClue = 'white' | 'circle' | 'total' | 'sides' | 'vertex' | 'free' | 'island' | 'dots' |
  'positive' | 'tiles' | 'bareRooms' | 'letters' | 'dual' |
  'fleet' | 'park' | 'growth' | 'contact' | 'majority' | 'loopMajority' | 'roadMajority' | 'arrowWhite' | 'guide' | 'maze' | 'pillars' | 'arrowShade' |
  'stars' | 'shoals' | 'water' | 'snake' | 'coral' | 'streams' | 'camps';

/** Constraint scope within the editor. */
export type ConstraintScope = 'problem' | 'answer' | 'validation';

/**
 * Highlight scope - when highlight applies
 */
export type HighlightScope = 'play';

/**
 * Grid type for the puzzle
 */
export type GridType = 'square' | 'hex' | 'tri' | 'pyramid' | 'special';

/**
 * Target element types that constraints can apply to
 */
export type ConstraintTarget = 'cell' | 'edge' | 'vertex' | 'region' | 'border';

/**
 * Tool ID reference for palette configuration
 */
export type ToolId = string;

/**
 * Single constraint rule definition
 */
export interface ConstraintRule {
  /** Unique rule ID, e.g. "slitherlink.clue-range" */
  id: string;

  /** Which scope this rule applies to */
  scope: ConstraintScope;

  /** i18n key for the rule title */
  title: string;

  /** i18n key for the rule description */
  description: string;

  /** Target element types this rule affects */
  targets: ConstraintTarget[];

  /** Allowed states for the target (e.g. ['0','1','2','3','?'] for slither clues) */
  states?: string[];

  /** Tools to show in the palette when this rule is active */
  toolPalette?: ToolId[];

  /** Whether this validation rule is on by default */
  defaultOn?: boolean;

  /** Behavior of this input, independent of the name of the containing set. */
  input?: {
    rooms?: 'grid' | 'incidence';
    entry?: EntryClue;
    tiles?: TilePuzzle;
    division?: DivisionClue;
    roomLoop?: RoomLoopClue;
    terrain?: TerrainKind;
    numberedLine?: NumberedLine;
    fill?: { clue: FillClue; min: number; max?: number };
    clue?: 'split-sums' | 'ring-runs';
    outside?: 'sum-runs' | 'outside-runs' | 'stream-runs' | 'outside-sum' | 'heights' | 'line-count' | 'block-sum' | 'first-letter';
    shading?: 'fixed' | 'unused';
    lockGivens?: boolean;
    numbers?: { min: number; max: number };
  };

  /** pzpr-specific metadata */
  pzpr?: {
    /** pzpr puzzle ID */
    pid: string;
    /** Associated fail codes from pzpr */
    failcodes?: string[];
    /** Checklist function names from pzpr */
    checklist?: string[];
  };
}

/**
 * Highlight rule definition
 */
export interface HighlightRule {
  /** Unique rule ID, e.g. "akari.light-beams" */
  id: string;

  /** Which scope this rule applies to */
  scope: HighlightScope;

  /** i18n key for the rule title */
  title: string;

  /** i18n key for the rule description */
  description: string;

  /** Whether this highlight rule is on by default */
  defaultOn?: boolean;
}

/**
 * Input mode definition (based on pzprjs inputModes)
 * Defines which tools are available in edit/play modes
 */
export type InputMode =
  | 'diagonal-backslash' | 'diagonal-slash' | 'triangle-nw' | 'triangle-ne' | 'triangle-se' | 'triangle-sw' | 'triangle-white'
  | 'division-hole' | 'division-gray' | 'balloon-gray'
  | 'auto'
  | 'number'
  | 'number-'  // number with left-right inversion
  | 'white-edge-dot' | 'black-edge-dot' | 'entry-circle' | 'entry-cross' | 'entry-question'
  | import('./helpers/fleet.js').ShipMode
  | import('../utils/vertexClueSymbols.js').JointMode
  | 'intersection-0' | 'intersection-1' | 'intersection-2' | 'intersection-3' | 'intersection-4'
  | 'numexist'
  | 'numblank'
  | 'clear'
  | 'line'
  | 'double-line'
  | 'peke'     // X mark on edges
  | 'shade'
  | 'unshade'
  | 'border'
  | 'subline'  // auxiliary line
  | 'bgcolor'
  | 'bgcolor1'
  | 'bgcolor2'
  | 'subcircle'
  | 'subcross'
  | 'growth-square' | 'growth-arrow' | 'growth-block'
  | 'road-triangle' | 'point-circle' | 'point-black' | 'point-white' | 'point-gray'
  | 'maze-start' | 'maze-goal' | 'maze-circle' | 'maze-triangle' | 'maze-both'
  | 'guide-star' | 'guide-up' | 'guide-down' | 'guide-left' | 'guide-right' | 'guide-question'
  | 'tree-clue'
  | 'circle-unshade'  // white circle
  | 'pencil-up' | 'pencil-down' | 'pencil-left' | 'pencil-right'
  | 'circle-gray'
  | 'circle-shade'    // black circle
  | 'arrow'
  | 'direc'    // directional number
  | 'bar'      // tateyoko bar
  | 'empty'
  | 'ice'
  | 'energy'
  | 'fire'
  | 'forest'
  | 'tint'
  | 'water'
  | 'crossdot'
  | 'objblank'
  | 'info-line'
  | 'info-blk'
  | 'info-ublk'
  | 'info-room';

/**
 * Input modes configuration for edit/play
 */
export interface InputModes {
  /** Tools available in edit (problem creation) mode */
  edit: InputMode[];
  /** Tools available in play (answer input) mode */
  play: InputMode[];
}

/**
 * Grid style for rendering
 */
export type GridStyleType = 'normal' | 'thick' | 'sudoku' | 'dots' | 'dashed';

/**
 * Frame style for grid border
 */
export type FrameStyleType = 'normal' | 'thick' | 'double' | 'none';

/**
 * Line target type - where lines are drawn
 * 'edge': Lines drawn on cell edges (e.g., Slitherlink)
 * 'cell': Lines drawn through cell centers (e.g., Mashu)
 */
export type LineTargetType = 'edge' | 'cell';

/**
 * Auto mode type - what actions the auto mode performs
 * Based on pzprjs autoplay_func / autoedit_func / mouseinput_auto
 *
 * Play mode types:
 * 'cell': Black cell puzzles - cycle through shade/unshade/none (Nurikabe, Heyawake)
 * 'line': Loop puzzles - left=line, right=peke (Slitherlink)
 * 'line-cell': Loop + black cell puzzles - left=line, right=shade/unshade (Yajilin)
 *
 * Edit mode types:
 * 'number': Number input puzzles - enter numbers in cells (Nurikabe, Slitherlink)
 * 'border-number': Room puzzles - drag=border, click=number (Heyawake)
 * 'direc': Directional number puzzles - enter direction+number (Yajilin)
 */
export type AutoModeType = 'cell' | 'line' | 'line-cell' | 'number' | 'border-number' | 'direc';

/**
 * Complete constraint schema for a puzzle type
 */
export interface ConstraintSchema {
  /** pzpr puzzle ID */
  pid: string;

  /** Display name of the puzzle */
  name: string;

  /** i18n key for the puzzle name */
  nameKey: string;

  /** Grid type */
  grid: GridType;

  /** A free drawing profile has no required answer or automatic checks. */
  freeDrawing?: boolean;

  /** Grid style for this puzzle (default: 'normal') */
  gridStyle?: GridStyleType;

  /** Frame style for this puzzle (default: 'normal') */
  frameStyle?: FrameStyleType;

  /** Line target type for this puzzle (default: 'edge') */
  lineTarget?: LineTargetType;

  /** Whether shading is constrained to non-adjacent cells (pzprjs: RBShadeCell) */
  noAdjacentShade?: boolean;

  /** Auto mode type for play mode (default: 'cell' for shade/unshade cycling) */
  autoModePlay?: AutoModeType;

  /** Auto mode type for edit mode (default: 'cell' for shade/unshade cycling) */
  autoModeEdit?: AutoModeType;

  /** Input modes for edit/play (pzprjs-style) */
  inputModes: InputModes;

  /** Problem input constraints */
  problem: ConstraintRule[];

  /** Answer input constraints */
  answer: ConstraintRule[];

  /** Validation constraints */
  validation: ConstraintRule[];

  /** Highlight rules (play-only visual helpers) */
  highlight?: HighlightRule[];

  /** Additional notes */
  notes?: string[];
}

/**
 * Catalog of all available constraint schemas
 */
export interface ConstraintCatalog {
  /** Map of pid to constraint schema */
  schemas: Record<string, ConstraintSchema>;

  /** Get schema by puzzle ID */
  getSchema(pid: string): ConstraintSchema | undefined;

  /** Get all available puzzle IDs */
  getPuzzleIds(): string[];
}

/**
 * Validation result from checking a puzzle
 */
export interface ValidationResult {
  /** Whether the puzzle is complete and correct */
  complete: boolean;

  /** Whether there are undecided cells */
  undecided: boolean;

  /** List of failed validation codes */
  failcodes: string[];

  /** Human-readable error messages */
  messages: string[];
}

/**
 * Preset definition - a pre-configured constraint schema
 */
export interface ConstraintPreset {
  /** Preset ID */
  id: string;

  /** i18n key for preset name */
  nameKey: string;

  /** Reference to base schema */
  schemaId: string;

  /** Version of the preset */
  version: string;

  /** Overrides for validation rules (enabled/disabled) */
  validationOverrides?: Record<string, boolean>;

  /** Custom notes */
  notes?: string[];
}
