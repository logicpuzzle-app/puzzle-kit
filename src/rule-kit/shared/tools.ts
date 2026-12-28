import { algorithm } from '../../algorithms/runtime.js';
import type { InputView } from './actions';
import { locationOf, type BoardWithGenre, type Mark } from './profile';
export { locationOf } from './profile';

export interface Choice {
  tool: string;
  values: string[];
  direction: string;
  wall: string;
}
export const cardinals = {
  up: { glyph: '↑', name: '上' }, right: { glyph: '→', name: '右' },
  down: { glyph: '↓', name: '下' }, left: { glyph: '←', name: '左' },
};

export function clueTools({ api, spec, board }: InputView) {
  const options = api.genreOptions(spec.genre, board);
  return spec.tools.filter(tool => {
    if (tool === 'number' && spec.genre === 'doppelblock' && !options.valueMax?.(board)) return false;
    if (tool === 'number' && spec.fields?.includes('figures') && !board.figures?.length) return false;
    if (board.shape === 'classic' && locationOf(tool) === 'vertexClues') return false;
    if (spec.fields?.includes('pieceSize') && /^[A-Z]$/.test(tool))
      return options.canPlace?.(board, 'cells', 0, tool) ?? true;
    return true;
  });
}

export function directions(view: InputView) {
  return view.api.genreOptions(view.spec.genre, view.board).arrowDirections ?? cardinals;
}

// The seven non-empty subsets are written in the provider's canonical order.
// A bare question mark has its own stamp and needs no direction.
export const lixTypes: readonly string[] = ['L', 'I', 'X', 'LI', 'LX', 'IX', 'LIX', '?'];

export function numberRange(view: InputView, tool: string): [number, number] | undefined {
  const { board, api } = view;
  if (board.genre === 'ququ' && tool === 'number') return [1, 4 * board.cells.length];
  if (tool === 'circle-count') return [0, board.cells.length];
  if (tool === 'body-length' && board.genre === 'pencils') return [0, 255];
  if (board.genre === 'topo') {
    if (tool === 'area-total') return [0, 99];
    if (tool === 'edge-area-total') return [0, 98];
  }
  const n = api.numberInput(tool);
  if (!n || n.format === 'series') return;
  const options = api.genreOptions(board.genre, board);
  let max = n.max ?? board.cells.length;
  if (tool === 'number' || tool === 'number-zero') max = board.figures?.length ?? options.numberMax?.(board) ?? max;
  if (tool === 'arrow-number') max = options.arrowNumberMax ?? max;
  if ((tool === 'number' || tool === 'digit') && view.spec.layers.includes('value') && view.spec.layers.includes('shade'))
    max = Math.min(max, options.valueMax?.(board) ?? max);
  const bounds: [number, number] = [view.spec.minimum?.[tool] ?? n.min, max];
  return options.editorNumberRange?.(tool, bounds) ?? bounds;
}

export const mirrorLetters = ['', '2'].flatMap(prefix =>
  Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', letter => prefix + letter));
const multi: Record<string, string[]> = {
  'outside-mirror-pair': ['beam-letter', 'beam-count'],
  'body-length': ['length-count'], 'circle-count': ['circle-count'],
  compass: ['arm-0', 'arm-1', 'arm-2', 'arm-3'],
  fraction: ['frac-top', 'frac-bottom'],
  lengths: ['room-lengths'], kana: ['kana-letter'], 'goal-count': ['symbol-count'], 'neighbor-count': ['symbol-count'],
};
function parts(tool: string) {
  if (tool.startsWith('uto-')) return tool === 'uto-gray' ? ['uto-area-a'] : ['uto-area-a', 'uto-area-b'];
  return Object.hasOwn(multi, tool) ? multi[tool] : undefined;
}
function letterTool(tool: string) {
  return tool === 'letter' || tool === 'outside-letter' || tool === 'edge-letter' || tool === 'vertex-letter';
}
export function valueLabels(view: InputView, tool: string, en: boolean) {
  const range = numberRange(view, tool);
  if (tool === 'outside-mirror-pair') return en ? ['Letter', 'Reflections'] : ['外周の文字', '反射回数'];
  if (tool === 'lix-clue') return [en ? 'Most frequent' : '最多の種類'];
  if (tool === 'circle-count') return [en ? 'Visible cells' : '見通し'];
  if (range) return [en ? 'Number' : '数字'];
  if (letterTool(tool)) return [en ? 'Letter' : '文字'];
  if (tool === 'compass') return ['↑','→','↓','←'];
  if (tool === 'fraction') return en ? ['Numerator', 'Denominator'] : ['分子', '分母'];
  if (tool === 'goal-count' || tool === 'neighbor-count') return [en ? 'Count' : '個数'];
  if (tool === 'kana') return [en ? 'Kana' : '仮名'];
  if (tool.startsWith('uto-')) return (en ? ['Area 1', 'Area 2'] : ['面積1', '面積2']).slice(0, parts(tool)!.length);
  const n = view.api.numberInput(tool);
  if (n?.format === 'series' || tool === 'lengths') {
    if (en && tool === 'outside-track-counts') return ['Cross', 'Tee', 'Straight', 'Bend'];
    if (en && tool === 'split-counts') return ['Down', 'Right'];
    if (en && tool === 'sum-dots') return ['Sum', 'Dots'];
    return n?.slots ?? [en ? 'Sequence' : '数列'];
  }
  return [];
}

export function chooseClue(view: InputView, tool: string): Choice {
  const range = numberRange(view, tool);
  const values = valueLabels(view, tool, false).map((_, i) => {
    if (tool === 'outside-mirror-pair' && !i) return 'A';
    if (range) return String(Math.max(range[0], 1));
    if (letterTool(tool)) return typeof view.board.alphabet === 'string' ? view.board.alphabet[0] : 'A';
    if (tool === 'lix-clue') return 'L';
    if (tool === 'kana') return 'ア';
    if (tool === 'compass' || tool.startsWith('uto-')) return '';
    return '1';
  });
  return { tool, values, direction: Object.keys(directions(view))[0], wall: 'wall' };
}

/** The provider's typed input functions need only the named fields of the
 * current tool. No editor document, selectors or event handlers are used. */
export function clueValue(view: InputView, choice: Choice, previous: Mark, draft?: BoardWithGenre): Mark | undefined {
  const { spec, api } = view;
  const board = draft ?? view.board;
  const { tool, direction, wall } = choice;
  if (!spec.tools.includes(tool)) return;
  if (tool === 'region') return previous === 1 ? null : 1;
  const fields = choice.values.map(v => v.trim().normalize('NFKC'));
  const range = numberRange(view, tool);
  const n = fields[0] ? Number(fields[0]) : NaN;
  if (range && (!Number.isInteger(n) || n < range[0] || n > range[1])) return;
  const options = api.genreOptions(spec.genre, board);
  const named: Record<string, string> = {
    rows: String(board.h), cols: String(board.w), direction, num: fields[0], 'castle-color': wall,
  };
  if (tool === 'vertex-letter' && spec.genre === 'kouchoku') {
    if (fields.length !== 1 || !/^[a-zA-Z]$/.test(fields[0])) return;
    named['point-letter'] = fields[0].toUpperCase();
  }
  if ((tool === 'sum-arrow' && spec.genre === 'oddstitch' || tool === 'arrow-number' && spec.genre === 'rgb-loop') &&
      !Object.hasOwn(directions(view), direction)) return;
  if (tool === 'outside-mirror-pair') {
    if (fields.length !== 2 || !mirrorLetters.includes(fields[0]) ||
        !/^\d{0,3}$/.test(fields[1]) || Number(fields[1]) > 288 || !options.editorValue) return;
  }
  parts(tool)?.forEach((key, i) => { named[key] = fields[i] ?? ''; });
  if ((tool === 'diagonal-count' || tool === 'sight-question') && spec.genre === 'line-of-sight' &&
      !Object.hasOwn(directions(view), direction)) return;
  if (tool === 'lix-clue') {
    if (!Object.hasOwn(cardinals, direction) || fields.length !== 1 || !lixTypes.includes(fields[0])) return;
    named['lix-dir'] = direction;
    named['lix-types'] = fields[0];
  }
  const custom = options.editorValue?.(tool, key => {
    const value = named[key] ?? '';
    const valueAsNumber = value ? Number(value) : NaN;
    let error = '';
    return { value, valueAsNumber, setCustomValidity: reason => { error = reason; },
      reportValidity: () => !error && (key === 'kana-letter' || key === 'room-lengths' ||
        (key !== 'symbol-count' && !value) || Number.isInteger(valueAsNumber) && valueAsNumber >= 0) };
  });
  if (tool === 'outside-mirror-pair' && typeof custom !== 'string') return;
  const raw = custom === undefined ? api.toolValue(tool, n, direction, fields[0]?.toUpperCase(), fields) : custom;
  if (raw == null || typeof raw === 'number' && !Number.isSafeInteger(raw)) return;
  // An endpoint can move a second mark. Previewing a value must never
  // mutate the source board. Only a gesture-local draft receives edits.
  if (spec.genre === 'turtle-shell-loop' && locationOf(tool) === 'cells') {
    const next = algorithm<{ clue: string | null }>({ inputHexToggle: [previous, raw] });
    if (!next || next.clue !== options.combineClue?.(previous, raw, structuredClone(board))) return;
    return next.clue;
  }
  const merged = locationOf(tool) === 'cells' && options.combineClue
    ? options.combineClue(previous, raw, draft && draft !== view.board ? draft : structuredClone(board)) : raw;
  return merged === previous ? null : merged;
}

export function answerChoices(view: InputView, english: boolean, layout = view.answer.layers[0]): [number, string][] {
  const { api, spec, board } = view;
  const options = api.genreOptions(spec.genre, board);
  if (layout.targets.pairs && layout.lineMode === 'directed')
    return [[1, english ? 'First to second' : '指定した順'], [2, english ? 'Second to first' : '逆順'], [0, '×']];
  if (layout.layer === 'triangleShade' && english) return [[1, 'Shade'], [0, 'White dot']];
  if (layout.choices) return layout.choices.map(([v, text]) => [Number(v), english ? answerEnglish(text) : text]);
  if (layout.categorical) {
    const min = options.valueMin ?? (options.zeroIsNumber ? 0 : 1);
    const digits = Array.from({ length: Math.min(9, layout.max) - min + 1 },
      (_, i): [number, string] => [min + i, String(min + i)]);
    if (min && options.emptyValue) digits.push([0, english ? 'Blank' : '空き']);
    return digits;
  }
  if (layout.layer === 'shade') return [[1, english ? 'Shade' : '黒く塗る'], [0, english ? 'White dot' : '白い点']];
  return [[1, layout.layer === 'line' || layout.layer === 'vertexLine' ? (english ? 'Line' : '線') : (english ? 'Border' : '境界線')], [0, '×']];
}

const terms: Record<string, string> = {
  上辺の弧: 'Top arc', 右辺の弧: 'Right arc', 下辺の弧: 'Bottom arc', 左辺の弧: 'Left arc',
  登山道: 'Trail', 等高線: 'Contour',
  ピン: 'Pin', ひし形: 'Diamond', 黄の枝: 'Yellow branch', マゼンタの枝: 'Magenta branch', シアンの枝: 'Cyan branch',
  '＼の鏡': '＼ mirror', '／の鏡': '／ mirror', 鏡なし: 'No mirror', 交差: 'Crossing', 斜線なし: 'No slash',
  '芯なし': 'No tip', '上向きの芯': 'Tip up', '右向きの芯': 'Tip right', '下向きの芯': 'Tip down', '左向きの芯': 'Tip left',
  '上と右・下と左': 'Up–right / down–left', '上と左・下と右': 'Up–left / down–right', '二重の曲がりなし': 'No double turn',
  '白丸 ○': 'Hollow circle ○', '黒丸 ●': 'Filled circle ●', 風船: 'Balloon', 鉄球: 'Iron ball',
  'つなぐ（×）': 'Join (×)', 道: 'Road',
  空き: 'Blank', 空きマス: 'Blank', 横棒: 'Horizontal', 縦棒: 'Vertical', 十字: 'Cross', 丸: 'Circle', 三角: 'Triangle',
  四角: 'Square', 駒なし: 'No piece', 向きなし: 'No direction', 横はしご: 'Horizontal', 縦はしご: 'Vertical',
  丸なし: 'No circle', 偽物: 'Fake', 本物: 'Real', 星: 'Star', 星なし: 'No star',
  合流点: 'Junction', 合流点なし: 'No junction', 明のマス: 'Light cell', 暗のマス: 'Dark cell', 通らない: 'Unused',
  根元: 'Root', 根元なし: 'No root', ピースのマス: 'Piece cell',
  ブーバの線: 'Bouba line', キキの線: 'Kiki line', 緑の線: 'Green line',
  赤の線: 'Red line', 青の線: 'Blue line', 基地: 'Base', 基地なし: 'No base',
  電球なし: 'No bulb', 赤の電球: 'Red bulb', 緑の電球: 'Green bulb', 青の電球: 'Blue bulb',
  木を倒す: 'Fell tree', 倒さない辺: 'No tree', '順方向 ↘': 'Forward ↘', '逆方向 ↖': 'Reverse ↖',
  '＼ 右下がり': '↘', '／ 右上がり': '↗', '× 斜線なし': '× No slash',
  ハートの上: 'Heart top', クラブの上: 'Club top', 尖った上: 'Pointed top', 尖った底: 'Pointed base', 茎のある底: 'Stem',
  上が開くＴ字: 'T ↑', 右が開くＴ字: 'T →', 下が開くＴ字: 'T ↓', 左が開くＴ字: 'T ←',
  '枕・右に足元': 'Pillow →', '足元・左に枕': '← Feet', '足元・右に枕': 'Feet →',
  '枕・左に足元': '← Pillow', '足元・下に枕': 'Feet ↓', '枕・上に足元': '↑ Pillow',
  上矢印: '↑', 右矢印: '→', 下矢印: '↓', 左矢印: '←', 通路: 'Aisle', 笑顔: 'Smile', 困り顔: 'Frown',
};
export function answerEnglish(text: string) {
  if (Object.hasOwn(terms, text)) return terms[text];
  return text.replace(/([＋−])極/u, '$1').replace(/([♔-♟↑↗→↘↓↙←↖])︎? .+/u, '$1');
}
