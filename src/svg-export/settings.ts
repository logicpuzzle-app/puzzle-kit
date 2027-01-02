import type { Board, Mark, Point } from './import';

export const fonts = {
  IPAexMincho: { labelKey: 'print.font.mincho', file: '/fonts/ipa/ipaexm.ttf' },
  IPAexGothic: { labelKey: 'print.font.gothic', file: '/fonts/ipa/ipaexg.ttf' },
};

export const presets = {
  write: 'print.preset.write',
  shade: 'print.preset.shade',
  symbol: 'print.preset.symbol',
  center: 'print.preset.center',
  block: 'print.preset.block',
  loop: 'print.preset.loop',
  words: 'print.preset.words',
};

// IPAex numeral height is about 0.74 em. Target 55% of a cell, to the nearest half point.
export const recommendedSize = (cell: number) => Math.min(48, Math.round(cell * 2.1 * 2) / 2);

// Scale the outline with the cell width and round to hundredths of a point.
export const recommendedOutline = (cell: number) => Math.round(cell * 2.5) / 100;

const weight = (value: number) => [value, 0.1, 10, 0.1, 'pt'] as const;
const ink = (value: number) => [value, 0, 100, 1, '%'] as const;
const size = (value: number) => [value, 3, 48, 0.5, 'pt'] as const;
// Default, minimum, maximum, step, unit. Shared by controls and JSON validation.
export const fields = {
  cell: [8, 4, 30, 0.5, 'mm'],
  margin: [2, 0, 30, 0.5, 'mm'],
  frame: weight(2),
  frameK: ink(100),
  grid: weight(0.4),
  gridK: ink(60),
  dash: weight(2),
  gap: weight(3.5),
  border: weight(2),
  borderK: ink(100),
  edge: weight(1.5),
  edgeK: ink(100),
  center: weight(2),
  centerK: ink(60),
  opacity: ink(100),
  shadeK: ink(60),
  writeInK: ink(20),
  problemK: ink(100),
  clueSize: size(recommendedSize(8)),
  clueK: ink(100),
  solutionSize: size(recommendedSize(8)),
  solutionK: ink(100),
  digitOutline: [recommendedOutline(8), 0, 2, 0.01, 'pt'],
  labelSize: size(9),
  labelK: ink(100),
  inset: [0.7, 0, 5, 0.1, 'mm'],
} as const;
export type Field = keyof typeof fields;
export type Settings = Record<Field, number> & {
  preset: keyof typeof presets;
  dashed: boolean;
  align: boolean;
  joinLines: boolean;
  arrowStyle: 'short' | 'long';
  gridFrame: boolean;
  pdfGrouping: 'none' | 'layers' | 'nested';
  fullWidthDigits: boolean;
  autoDigitOutline: boolean;
  clueFont: keyof typeof fonts;
  solutionFont: keyof typeof fonts;
  labelFont: keyof typeof fonts;
};
export const defaults: Settings = {
  ...(Object.fromEntries(Object.entries(fields).map(([k, [v]]) => [k, v])) as Record<Field, number>),
  preset: 'loop',
  dashed: true,
  align: true,
  joinLines: true,
  arrowStyle: 'short',
  gridFrame: false,
  pdfGrouping: 'nested',
  fullWidthDigits: true,
  autoDigitOutline: true,
  clueFont: 'IPAexGothic',
  solutionFont: 'IPAexGothic',
  labelFont: 'IPAexMincho',
};

export function presetChanges(preset: Settings['preset']) {
  const dashed = preset === 'block' || preset === 'loop';
  return {
    preset,
    dashed,
    gridK: dashed ? 60 : 80,
    edge: preset === 'loop' ? 1.5 : 2,
    centerK: preset === 'words' ? 100 : 60,
    opacity: preset === 'words' ? 60 : 100,
  };
}

export function suggestedSettings(board: Board): Settings {
  const { marks } = board.solution;
  const degrees = new Map<Point, number>();
  for (const mark of marks) {
    if (mark.kind !== 'edge') continue;
    for (const p of mark.points) degrees.set(p, (degrees.get(p) ?? 0) + 1);
  }
  let preset: Settings['preset'] = 'write';
  if (degrees.size) preset = [...degrees.values()].every((d) => d === 2) ? 'loop' : 'block';
  else if (marks.some((m) => m.kind === 'center')) preset = 'center';
  else if (marks.some((m) => m.kind === 'shade')) preset = 'shade';
  else if (marks.some((m) => m.kind === 'symbol' || m.kind === 'circle' || (m.kind === 'arrow' && !m.value))) preset = 'symbol';
  const written = marks.filter((m) => m.kind === 'clue');
  // Distinguish entries from givens in playable cells. Outside clues and
  // corner labels do not compete visually with the completed grid.
  const inGrid = (mark: Mark) => {
    if (mark.kind !== 'clue' || mark.white) return false;
    const [x, y] = mark.at.map(Math.floor);
    return x >= 0 && x < board.cols && y >= 0 && y < board.rows && !board.missing?.has(y * board.cols + x);
  };
  const cell = !written.length
    ? 8
    : written.some((m) => 'text' in m && /\p{Script=Han}/u.test(m.text))
      ? 12
      : 10;
  return {
    ...defaults,
    ...presetChanges(preset),
    cell,
    clueSize: recommendedSize(cell),
    solutionSize: recommendedSize(cell),
    solutionK: written.some(inGrid) && board.problem.marks.some(inGrid) ? 60 : defaults.solutionK,
    digitOutline: recommendedOutline(cell),
  };
}

export function updateSettings(current: Settings, patch: Partial<Settings>): Settings {
  const next = { ...current, ...patch };
  // A preset or size change should not undo a custom point size or a saved layout.
  if (patch.cell === undefined && patch.preset && patch.preset !== current.preset) {
    if (patch.preset === 'write' && current.cell === 8) next.cell = 10;
    else if (current.preset === 'write' && current.cell === 10) next.cell = 8;
  }
  if (next.cell !== current.cell) {
    for (const key of ['clueSize', 'solutionSize'] as const) {
      if (patch[key] === undefined && current[key] === recommendedSize(current.cell)) {
        next[key] = recommendedSize(next.cell);
      }
    }
  }
  if (patch.digitOutline !== undefined && patch.autoDigitOutline === undefined) next.autoDigitOutline = false;
  if (next.autoDigitOutline) next.digitOutline = recommendedOutline(next.cell);
  return next;
}

export function parseSettings(text: string): Settings {
  const { version, settings } = JSON.parse(text);
  if (settings && typeof settings === 'object') {
    if (!Object.hasOwn(settings, 'pdfGrouping')) settings.pdfGrouping = defaults.pdfGrouping;
    if (!Object.hasOwn(settings, 'arrowStyle')) settings.arrowStyle = defaults.arrowStyle;
    // Older layouts shared a single text style across both layers.
    if (!['solutionSize', 'solutionK', 'solutionFont'].some((key) => Object.hasOwn(settings, key))) {
      settings.solutionSize = settings.clueSize;
      settings.solutionK = settings.clueK;
      settings.solutionFont = settings.clueFont;
    }
  }
  // Older layouts used the input digits without an outline.
  if (
    settings &&
    typeof settings === 'object' &&
    !['fullWidthDigits', 'digitOutline', 'autoDigitOutline'].some((k) => Object.hasOwn(settings, k))
  ) {
    Object.assign(settings, { fullWidthDigits: false, digitOutline: 0, autoDigitOutline: false });
  }
  // Layouts from the preview could specify a position. Geometry now determines it.
  if (settings?.framePosition === 'outside' || settings?.framePosition === 'center') {
    delete settings.framePosition;
  }
  if (
    version !== 1 ||
    !settings ||
    typeof settings.gridFrame !== 'boolean' ||
    !['none', 'layers', 'nested'].includes(settings.pdfGrouping) ||
    typeof settings.fullWidthDigits !== 'boolean' ||
    typeof settings.autoDigitOutline !== 'boolean' ||
    typeof settings.joinLines !== 'boolean' ||
    !['short', 'long'].includes(settings.arrowStyle) ||
    typeof settings.preset !== 'string' ||
    typeof settings.labelFont !== 'string' ||
    typeof settings.clueFont !== 'string' ||
    typeof settings.solutionFont !== 'string' ||
    !Object.hasOwn(presets, settings.preset) ||
    !Object.hasOwn(fonts, settings.labelFont) ||
    !Object.hasOwn(fonts, settings.clueFont) ||
    !Object.hasOwn(fonts, settings.solutionFont) ||
    typeof settings.dashed !== 'boolean' ||
    typeof settings.align !== 'boolean' ||
    Object.keys(settings).length !== Object.keys(defaults).length
  )
    throw new Error('設定の形式が違います');
  for (const [key, [, min, max]] of Object.entries(fields)) {
    const n = settings[key];
    if (!Number.isFinite(n) || n < min || n > max) throw new Error('設定値が範囲外です');
  }
  if (settings.autoDigitOutline) settings.digitOutline = recommendedOutline(settings.cell);
  return settings;
}
