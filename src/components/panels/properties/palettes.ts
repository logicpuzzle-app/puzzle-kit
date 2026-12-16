import type { MulticolorSwatch } from '../../../types';

// General color palette for tools
export const COLOR_PALETTE = [
  '#000000', // black
  '#808080', // grey
  '#ffffff', // white
  '#ff0000', // red
  '#0000ff', // blue
  '#00ff00', // green
  '#ff8000', // orange
  '#ffff00', // yellow
  '#00ffff', // cyan
  '#ff00ff', // magenta
  '#800000', // dark red
  '#008000', // dark green
  '#000080', // dark blue
];

// Multicolor palette - standard colors (idx 0-8)
export const MULTICOLOR_PALETTE = [
  { idx: 0, color: 'transparent' },
  { idx: 1, color: '#cfcfcf' }, // light grey
  { idx: 2, color: '#a0a0a0' }, // grey
  { idx: 3, color: '#000000' }, // black
  { idx: 4, color: '#ff0000' }, // red
  { idx: 5, color: '#0000ff' }, // blue
  { idx: 6, color: '#00ff00' }, // green
  { idx: 7, color: '#ffff00' }, // yellow
  { idx: 8, color: '#ff8000' }, // orange
];

// Custom colors start at index 9
export const CUSTOM_COLOR_START_IDX = 9;

// Default patterns
// Pattern 'x' uses triangles: 0=left, 1=top, 2=right, 3=bottom
// Pattern 'cross' uses quadrants: 0=top-left, 1=top-right, 2=bottom-left, 3=bottom-right
// Color indices: 0=transparent, 2=grey (#999999), 3=black
export const DEFAULT_PATTERNS: MulticolorSwatch[] = [
  // === Cross (+) patterns with BLACK (idx 3) ===
  { id: 'default-cross-top-b', slots: [3, 3, 0, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-bottom-b', slots: [0, 0, 3, 3], pattern: 'cross', customColors: [] },
  { id: 'default-cross-left-b', slots: [3, 0, 3, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-right-b', slots: [0, 3, 0, 3], pattern: 'cross', customColors: [] },
  { id: 'default-cross-check1-b', slots: [3, 0, 0, 3], pattern: 'cross', customColors: [] },
  { id: 'default-cross-check2-b', slots: [0, 3, 3, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-tl-b', slots: [3, 0, 0, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-tr-b', slots: [0, 3, 0, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-bl-b', slots: [0, 0, 3, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-br-b', slots: [0, 0, 0, 3], pattern: 'cross', customColors: [] },
  // === Cross (+) patterns with GREY (idx 2) ===
  { id: 'default-cross-top-g', slots: [2, 2, 0, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-bottom-g', slots: [0, 0, 2, 2], pattern: 'cross', customColors: [] },
  { id: 'default-cross-left-g', slots: [2, 0, 2, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-right-g', slots: [0, 2, 0, 2], pattern: 'cross', customColors: [] },
  { id: 'default-cross-check1-g', slots: [2, 0, 0, 2], pattern: 'cross', customColors: [] },
  { id: 'default-cross-check2-g', slots: [0, 2, 2, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-tl-g', slots: [2, 0, 0, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-tr-g', slots: [0, 2, 0, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-bl-g', slots: [0, 0, 2, 0], pattern: 'cross', customColors: [] },
  { id: 'default-cross-br-g', slots: [0, 0, 0, 2], pattern: 'cross', customColors: [] },
  // === X (diagonal) patterns with BLACK (idx 3) ===
  { id: 'default-x-half-tl-b', slots: [3, 3, 0, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-half-tr-b', slots: [0, 3, 3, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-half-br-b', slots: [0, 0, 3, 3], pattern: 'x', customColors: [] },
  { id: 'default-x-half-bl-b', slots: [3, 0, 0, 3], pattern: 'x', customColors: [] },
  { id: 'default-x-left-b', slots: [3, 0, 0, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-top-b', slots: [0, 3, 0, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-right-b', slots: [0, 0, 3, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-bottom-b', slots: [0, 0, 0, 3], pattern: 'x', customColors: [] },
  // === X (diagonal) patterns with GREY (idx 2) ===
  { id: 'default-x-half-tl-g', slots: [2, 2, 0, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-half-tr-g', slots: [0, 2, 2, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-half-br-g', slots: [0, 0, 2, 2], pattern: 'x', customColors: [] },
  { id: 'default-x-half-bl-g', slots: [2, 0, 0, 2], pattern: 'x', customColors: [] },
  { id: 'default-x-left-g', slots: [2, 0, 0, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-top-g', slots: [0, 2, 0, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-right-g', slots: [0, 0, 2, 0], pattern: 'x', customColors: [] },
  { id: 'default-x-bottom-g', slots: [0, 0, 0, 2], pattern: 'x', customColors: [] },
];
