import { pencilTips } from './helpers/pencilMarks.js';
import { grayClueColor } from './helpers/cellBackground';
import { terrainColors, type TerrainBrush } from './helpers/terrainClues';
import { dotSymbol, guideSymbol, mazeSymbol } from './helpers/fillMarks';
import { shipParts, type ShipMode } from './helpers/fleet.js';
import { joints, type JointMode, vertexSymbol } from '../utils/vertexClueSymbols';
/**
 * InputMode Mapping - Maps pzprjs inputModes to puzzle-kit tools
 *
 * This module provides the bridge between pzprjs's inputModes system
 * and puzzle-kit's tool/category system.
 */

import type { InputMode, ConstraintSchema, AutoModeType } from './types';
import type { ToolType, ToolCategory } from '../types';

/**
 * Input target - where the input is placed
 */
export type InputTarget = 'cell' | 'edge' | 'vertex' | 'cross';

/**
 * Input constraint for shading tools
 */
export type InputConstraint = 'none' | 'noAdjacent';

/**
 * Mapping from pzprjs inputMode to puzzle-kit tool configuration
 */
export interface ToolMapping {
  /** puzzle-kit tool type */
  tool: ToolType;
  /** puzzle-kit tool category */
  category: ToolCategory;
  /** Where the input is placed (cell, edge, vertex, cross) */
  target: InputTarget;
  /** Override symbol type (e.g., 'circle-filled' instead of 'circle') */
  symbolType?: string;
  /** Input constraint for shading (e.g., 'noAdjacent' prevents shading adjacent cells) */
  inputConstraint?: InputConstraint;
  /** Additional tool settings to apply */
  settings?: Partial<{
    color: string;
    secondaryColor: string;
    lineStyle: 'solid' | 'dashed' | 'dotted' | 'double';
    lineThickness: 'thinnest' | 'thin' | 'normal' | 'thick' | 'thickest';
    symbolSize: 'largest' | 'large' | 'medium' | 'small';
    symbolGridPoints: ('cell' | 'vertex' | 'edge')[];
    lineGridPoints: ('cell' | 'vertex' | 'edge')[];
  }>;
}

function terrainMark(brush: TerrainBrush): ToolMapping {
  return {
    tool: 'surface-fill', category: 'surface', target: 'cell',
    settings: { color: terrainColors[brush] },
  };
}

function entryMark(symbolType: string, target: 'edge' | 'cell'): ToolMapping {
  return {
    tool: 'symbol-circle', category: 'symbol', target, symbolType,
    settings: { color: '#000000', symbolSize: 'large', symbolGridPoints: [target] },
  };
}

function contactMark(symbolType: string): ToolMapping {
  const base = entryMark(symbolType, 'cell');
  return { ...base, settings: { ...base.settings, symbolGridPoints: ['cell', 'edge', 'vertex'] } };
}

function intersection(n: 0 | 1 | 2 | 3 | 4): ToolMapping {
  return {
    tool: 'symbol-circle', category: 'symbol', target: 'vertex', symbolType: vertexSymbol(n),
    settings: { color: '#000000', symbolSize: 'large', symbolGridPoints: ['vertex'] },
  };
}

/**
 * Map pzprjs inputModes to puzzle-kit tools
 */
export const inputModeToTool: Record<InputMode, ToolMapping | null> = {
  ...Object.fromEntries(shipParts.map(({ mode,symbol }) => [mode,entryMark(symbol,'cell')])) as Record<ShipMode,ToolMapping>,
  ...Object.fromEntries(joints.map(({ mode }) => [mode, {
    ...intersection(0), symbolType: mode,
  }])) as Record<JointMode, ToolMapping>,
  'growth-square': entryMark('square-filled', 'cell'),
  'growth-block': entryMark('cross', 'cell'),
  'growth-arrow': {
    tool: 'line-normal', category: 'line', target: 'cell',
    settings: { color: '#3975cb', lineStyle: 'solid', lineThickness: 'normal', lineGridPoints: ['cell'] },
  },
  'road-triangle': entryMark(mazeSymbol.triangle, 'cell'),
  'point-circle': contactMark(dotSymbol.circle),
  'point-white': contactMark(dotSymbol.white),
  'point-black': contactMark(dotSymbol.black),
  'point-gray': contactMark(dotSymbol.gray),
  'pencil-up': entryMark(pencilTips[0].symbol, 'cell'),
  'pencil-down': entryMark(pencilTips[1].symbol, 'cell'),
  'pencil-left': entryMark(pencilTips[2].symbol, 'cell'),
  'pencil-right': entryMark(pencilTips[3].symbol, 'cell'),
  'maze-start': entryMark(mazeSymbol.start, 'cell'),
  'maze-goal': entryMark(mazeSymbol.goal, 'cell'),
  'maze-circle': entryMark(mazeSymbol.circle, 'cell'),
  'maze-triangle': entryMark(mazeSymbol.triangle, 'cell'),
  'maze-both': entryMark(mazeSymbol.both, 'cell'),
  'guide-star': entryMark(guideSymbol.star, 'cell'),
  'guide-up': entryMark(guideSymbol.up, 'cell'),
  'guide-down': entryMark(guideSymbol.down, 'cell'),
  'guide-left': entryMark(guideSymbol.left, 'cell'),
  'guide-right': entryMark(guideSymbol.right, 'cell'),
  'guide-question': entryMark(guideSymbol.question, 'cell'),
  'white-edge-dot': entryMark('circle', 'edge'),
  'black-edge-dot': entryMark('circle-filled', 'edge'),
  'diagonal-backslash': entryMark('diagonal-backslash', 'cell'),
  'diagonal-slash': entryMark('diagonal-slash', 'cell'),
  'triangle-nw': entryMark('triangle-nw', 'cell'),
  'triangle-ne': entryMark('triangle-ne', 'cell'),
  'triangle-se': entryMark('triangle-se', 'cell'),
  'triangle-sw': entryMark('triangle-sw', 'cell'),
  'triangle-white': entryMark('triangle-white', 'cell'),
  'entry-circle': entryMark('circle', 'cell'),
  'entry-cross': entryMark('cross', 'cell'),
  'balloon-gray': {
    tool: 'surface-fill', category: 'surface', target: 'cell',
    settings: { color: grayClueColor },
  },
  'division-gray': {
    tool: 'surface-fill', category: 'surface', target: 'cell',
    settings: { color: grayClueColor },
  },
  'division-hole': {
    tool: 'number-normal', category: 'number', target: 'cell',
    settings: { color: '#000000' },
  },
  'entry-question': entryMark('text-clue:?', 'cell'),
  'intersection-0': intersection(0),
  'intersection-1': intersection(1),
  'intersection-2': intersection(2),
  'intersection-3': intersection(3),
  'intersection-4': intersection(4),
  // Auto mode - behavior depends on autoModePlay/autoModeEdit in schema
  // Default: cycle through states (none -> shade -> unshade -> none) for black cell puzzles
  // This is overridden by getToolForInputMode() based on schema.autoModePlay/autoModeEdit
  'auto': {
    tool: 'surface-cycle',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#444444', // Shade color
      secondaryColor: '#A0FFA0', // Unshade color
    },
  },

  // Number input modes - problem mode uses black
  'number': {
    tool: 'number-normal',
    category: 'number',
    target: 'cell',
    settings: {
      color: '#000000', // Black for problem mode numbers
    },
  },
  'number-': {
    tool: 'number-normal',
    category: 'number',
    target: 'cell',
    settings: {
      color: '#000000', // Black for problem mode numbers
    },
    // Note: number- means mouse buttons are inverted (handled separately)
  },
  'numexist': {
    tool: 'symbol-circle',
    category: 'symbol',
    target: 'cell',
    settings: {
      symbolSize: 'small',
      color: '#00A000',
    },
  },
  'numblank': {
    tool: 'symbol-cross',
    category: 'symbol',
    target: 'cell',
    settings: {
      symbolSize: 'small',
      color: '#00A000',
    },
  },

  // Clear mode
  'clear': null, // Clear is handled as an action, not a tool

  // Line drawing modes (pzprjs: rgb(0, 160, 0))
  // Note: for edge-based puzzles like Slitherlink, lineGridPoints should be set to ['vertex']
  'line': {
    tool: 'edge-normal',
    category: 'edge',
    target: 'edge',
    settings: {
      color: '#00A000', // pzprjs linecolor
      lineStyle: 'solid',
      lineThickness: 'normal',
      lineGridPoints: ['vertex'], // Edge lines connect vertices
    },
  },

  'double-line': {
    tool: 'line-normal', category: 'line', target: 'cell',
    settings: { color: '#00A000', lineStyle: 'double', lineThickness: 'normal', lineGridPoints: ['cell'] },
  },

  // X mark on edges (peke = X) (pzprjs: rgb(0, 127, 0))
  'peke': {
    tool: 'symbol-cross',
    category: 'symbol',
    target: 'edge',
    settings: {
      color: '#007F00', // pzprjs pekecolor
      symbolSize: 'small',
      symbolGridPoints: ['edge'], // Place on edge centers
    },
  },

  // Cell shading modes (penpa-edit style: #444444)
  'shade': {
    tool: 'surface-fill',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#444444', // penpa-edit shadecolor (pzprjs uses #000000)
    },
  },
  // unshade uses qsubcolor1 (light green) in pzprjs
  'unshade': {
    tool: 'surface-fill',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#A0FFA0', // pzprjs qsubcolor1: rgb(160,255,160)
    },
  },

  // Border drawing (thick edge for room boundaries) - problem mode uses black
  'border': {
    tool: 'edge-normal',
    category: 'edge',
    target: 'edge',
    settings: {
      color: '#000000', // Black for problem mode borders
      lineThickness: 'normal',
      lineGridPoints: ['vertex'], // Edge lines connect vertices
    },
  },

  // Auxiliary line
  'subline': {
    tool: 'edge-normal',
    category: 'edge',
    target: 'edge',
    settings: {
      lineStyle: 'dotted',
      lineThickness: 'thin',
      color: '#888888',
    },
  },

  // Background color modes (pzprjs qsubcolor)
  // bgcolor: cycles through bgcolor1 -> bgcolor2 -> none (like pzprjs inputBGcolor)
  // Left click: none -> color1 -> color2 -> none
  // Right click: none -> color2 -> color1 -> none
  'bgcolor': {
    tool: 'surface-cycle',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#A0FFA0', // pzprjs qsubcolor1: rgb(160,255,160) light green
      secondaryColor: '#FFFF7F', // pzprjs qsubcolor2: rgb(255,255,127) light yellow
    },
  },
  'bgcolor1': {
    tool: 'surface-fill',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#A0FFA0', // pzprjs qsubcolor1: rgb(160,255,160) light green
    },
  },
  'bgcolor2': {
    tool: 'surface-fill',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#FFFF7F', // pzprjs qsubcolor2: rgb(255,255,127) light yellow
    },
  },

  // Auxiliary mark modes (pzprjs: subcolor = rgb(127, 127, 255))
  'subcircle': {
    tool: 'symbol-circle',
    category: 'symbol',
    target: 'cell',
    settings: {
      symbolSize: 'small',
      color: '#7F7FFF', // pzprjs subcolor
    },
  },
  'subcross': {
    tool: 'symbol-cross',
    category: 'symbol',
    target: 'cell',
    settings: {
      symbolSize: 'small',
      color: '#7F7FFF', // pzprjs subcolor
    },
  },

  'tree-clue': {
    tool: 'symbol-circle', category: 'symbol', target: 'cell', symbolType: 'treePine',
    settings: { color: '#155032', symbolSize: 'large' },
  },

  // Circle placement (for Mashu, etc.)
  // Both use black color - the difference is filled vs outlined
  'circle-unshade': {
    tool: 'symbol-circle',
    category: 'symbol',
    target: 'cell',
    symbolType: 'circle', // Outlined circle (white pearl)
    settings: {
      color: '#000000',
      symbolSize: 'medium',
    },
  },
  'circle-gray': entryMark(dotSymbol.gray, 'cell'),
  'circle-shade': {
    tool: 'symbol-circle',
    category: 'symbol',
    target: 'cell',
    symbolType: 'circle-filled', // Filled circle (black pearl)
    settings: {
      color: '#000000',
      symbolSize: 'medium',
    },
  },

  // Arrow and direction modes
  'arrow': {
    tool: 'symbol-arrow',
    category: 'symbol',
    target: 'cell',
    settings: {
      symbolGridPoints: ['cell'],
    },
  },
  'direc': {
    tool: 'number-directional',
    category: 'number',
    target: 'cell',
  },

  // Bar placement (tateyoko)
  'bar': {
    tool: 'symbol-line',
    category: 'symbol',
    target: 'cell',
  },

  // Empty cell marking
  'empty': {
    tool: 'surface-fill',
    category: 'surface',
    target: 'cell',
    settings: {
      color: '#000000',
    },
  },

  'ice': terrainMark('ice'),
  'energy': terrainMark('energy'),
  'fire': terrainMark('fire'),
  'forest': terrainMark('forest'),
  'tint': terrainMark('tint'),
  'water': terrainMark('water'),

  // Cross dot at intersections
  'crossdot': {
    tool: 'symbol-circle',
    category: 'symbol',
    target: 'cross',
    settings: {
      symbolSize: 'small',
    },
  },

  // Object blank marker
  'objblank': {
    tool: 'surface-dot',
    category: 'surface',
    target: 'cell',
  },

  // Info modes (display only, not input tools)
  'info-line': null,
  'info-blk': null,
  'info-ublk': null,
  'info-room': null,
};

/**
 * Get the puzzle-kit tool configuration for a given inputMode
 * @param mode - The input mode
 * @param schema - Optional constraint schema to customize tool mapping
 */
export function getToolForInputMode(mode: InputMode, schema?: ConstraintSchema | null): ToolMapping | null {
  const baseMapping = inputModeToTool[mode];
  if (!baseMapping) return null;

  // If schema has lineTarget='cell' and mode is 'line', use line-normal instead of edge-normal
  // Lines connect cell centers (Mashu, Yajilin, etc.)
  if (mode === 'line' && schema?.lineTarget === 'cell') {
    return {
      tool: 'line-normal',
      category: 'line',
      target: 'cell',
      settings: {
        ...baseMapping.settings,
        lineGridPoints: ['cell'], // Lines connect cell centers
      },
    };
  }

  // Note: 'peke' (X mark) is always placed on edges, even for cell-line puzzles like Mashu

  // If schema has noAdjacentShade=true and mode is 'shade', add input constraint
  // This prevents shading cells that are orthogonally adjacent to already shaded cells
  if (mode === 'shade' && schema?.noAdjacentShade) {
    console.log('[getToolForInputMode] shade mode with noAdjacent:', { mode, noAdjacentShade: schema.noAdjacentShade });
    return {
      ...baseMapping,
      inputConstraint: 'noAdjacent',
    };
  }

  // If schema has noAdjacentShade=true and mode is 'auto', add input constraint
  if (mode === 'auto' && schema?.noAdjacentShade) {
    console.log('[getToolForInputMode] auto mode with noAdjacent:', { mode, noAdjacentShade: schema.noAdjacentShade });
    return {
      ...baseMapping,
      inputConstraint: 'noAdjacent',
    };
  }

  return baseMapping;
}

/**
 * Auto mode configuration - defines left/right button behaviors
 */
export interface AutoModeConfig {
  /** Auto mode type identifier */
  type: AutoModeType;
  /** Tool mapping for left button */
  leftButton: ToolMapping;
  /** Tool mapping for right button */
  rightButton: ToolMapping;
  /** Whether noAdjacent constraint applies to shading */
  noAdjacentShade?: boolean;
}

/**
 * Get auto mode configuration based on schema
 * @param schema - The constraint schema
 * @param isEditMode - Whether we're in edit mode (vs play mode)
 */
export function getAutoModeConfig(schema: ConstraintSchema | null | undefined, isEditMode: boolean = false): AutoModeConfig {
  const autoModeType = isEditMode
    ? (schema?.autoModeEdit ?? 'cell')
    : (schema?.autoModePlay ?? 'cell');

  const noAdjacentShade = schema?.noAdjacentShade ?? false;

  switch (autoModeType) {
    // ===== Play mode types =====
    case 'line':
      // Loop puzzles: left=line, right=peke (Slitherlink)
      return {
        type: 'line',
        leftButton: {
          tool: schema?.lineTarget === 'cell' ? 'line-normal' : 'edge-normal',
          category: schema?.lineTarget === 'cell' ? 'line' : 'edge',
          target: 'edge',
          settings: {
            color: '#00A000',
            lineStyle: 'solid',
            lineThickness: 'normal',
            lineGridPoints: schema?.lineTarget === 'cell' ? ['cell'] : ['vertex'],
          },
        },
        rightButton: {
          tool: 'symbol-cross',
          category: 'symbol',
          target: 'edge',
          settings: {
            color: '#007F00',
            symbolSize: 'small',
            symbolGridPoints: ['edge'],
          },
        },
      };

    case 'line-cell':
      // Loop + black cell puzzles: left=line, right=shade/unshade (Yajilin)
      // pzprjs style: line=green (#00A000), shade=#444444
      return {
        type: 'line-cell',
        leftButton: {
          tool: schema?.lineTarget === 'cell' ? 'line-normal' : 'edge-normal',
          category: schema?.lineTarget === 'cell' ? 'line' : 'edge',
          target: 'edge',
          settings: {
            color: '#00A000', // pzprjs linecolor (green)
            lineStyle: 'solid',
            lineThickness: 'normal',
            lineGridPoints: schema?.lineTarget === 'cell' ? ['cell'] : ['vertex'],
          },
        },
        rightButton: {
          tool: 'surface-cycle',
          category: 'surface',
          target: 'cell',
          inputConstraint: noAdjacentShade ? 'noAdjacent' : undefined,
          settings: {
            color: '#444444', // shade color
            secondaryColor: '#A0FFA0',
          },
        },
        noAdjacentShade,
      };

    case 'cell':
      // Black cell puzzles: cycle through shade/unshade/none (Nurikabe, Heyawake)
      return {
        type: 'cell',
        leftButton: {
          tool: 'surface-cycle',
          category: 'surface',
          target: 'cell',
          inputConstraint: noAdjacentShade ? 'noAdjacent' : undefined,
          settings: {
            color: '#444444',
            secondaryColor: '#A0FFA0',
          },
        },
        rightButton: {
          tool: 'surface-cycle',
          category: 'surface',
          target: 'cell',
          inputConstraint: noAdjacentShade ? 'noAdjacent' : undefined,
          settings: {
            color: '#444444',
            secondaryColor: '#A0FFA0',
          },
        },
        noAdjacentShade,
      };

    // ===== Edit mode types =====
    case 'number':
      // Number input puzzles: enter numbers in cells (Nurikabe, Slitherlink)
      return {
        type: 'number',
        leftButton: {
          tool: 'number-normal',
          category: 'number',
          target: 'cell',
          settings: {
            color: '#000000',
          },
        },
        rightButton: {
          tool: 'number-normal',
          category: 'number',
          target: 'cell',
          settings: {
            color: '#000000',
          },
        },
      };

    case 'border-number':
      // Room puzzles: drag=border, click=number (Heyawake)
      return {
        type: 'border-number',
        leftButton: {
          tool: 'edge-normal',
          category: 'edge',
          target: 'edge',
          settings: {
            color: '#000000',
            lineThickness: 'normal',
            lineGridPoints: ['vertex'],
          },
        },
        rightButton: {
          tool: 'number-normal',
          category: 'number',
          target: 'cell',
          settings: {
            color: '#000000',
          },
        },
      };

    case 'direc':
      // Directional number puzzles: enter direction+number (Yajilin)
      return {
        type: 'direc',
        leftButton: {
          tool: 'number-directional',
          category: 'number',
          target: 'cell',
          settings: {
            color: '#000000',
          },
        },
        rightButton: {
          tool: 'number-directional',
          category: 'number',
          target: 'cell',
          settings: {
            color: '#000000',
          },
        },
      };

    default:
      // Fallback to cell mode
      return {
        type: 'cell',
        leftButton: {
          tool: 'surface-cycle',
          category: 'surface',
          target: 'cell',
          inputConstraint: noAdjacentShade ? 'noAdjacent' : undefined,
          settings: {
            color: '#444444',
            secondaryColor: '#A0FFA0',
          },
        },
        rightButton: {
          tool: 'surface-cycle',
          category: 'surface',
          target: 'cell',
          inputConstraint: noAdjacentShade ? 'noAdjacent' : undefined,
          settings: {
            color: '#444444',
            secondaryColor: '#A0FFA0',
          },
        },
        noAdjacentShade,
      };
  }
}

/**
 * Check if an inputMode is an info/display mode (not an input tool)
 */
export function isInfoMode(mode: InputMode): boolean {
  return mode.startsWith('info-');
}

/**
 * Check if an inputMode requires special handling
 */
export function isSpecialMode(mode: InputMode): boolean {
  return mode === 'auto' || mode === 'clear' || isInfoMode(mode);
}

/**
 * Get the default inputMode for a puzzle in edit or play mode
 */
export function getDefaultInputMode(modes: InputMode[], preferAuto: boolean = true): InputMode {
  if (preferAuto && modes.includes('auto')) {
    return 'auto';
  }
  // Return the first non-info, non-clear mode
  const primaryModes = modes.filter(m => !isInfoMode(m) && m !== 'clear');
  return primaryModes[0] || 'auto';
}
