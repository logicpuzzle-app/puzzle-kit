import { numberPack, numberShading } from './number-shading';

export function positiveRooms(stone = false) {
  const operator = stone ? 'gravity::Gravity::Stone' : 'firewall::Firewall';
  const record = numberShading(operator);
  const tools = ['region', 'number'];
  return { ...numberPack(), records: [{
    ...record,
    ja: ['太線で部屋を区切ります。数字のマスも塗れます。',
      stone ? '数字は部屋の黒マスの数です。' : '数字は部屋で最も大きな白マスのかたまりの面積です。'],
    en: ['Bold lines separate rooms. Clue cells can be shaded.',
      stone ? 'Count shaded cells in each room.' : 'Count the cells in the largest white group in each room.'],
    editor: { tools, profile: { regions: true } },
    solver: { ...record.solver, constraints: [
      ...tools.map(tool => ({ type: 'tool', tool })), ...record.solver.constraints.slice(2),
    ] },
    boardSample: stone
      ? { h: 2, w: 2, cells: [1, 1, null, null], borders: [1, 0, 1, 0] }
      : { h: 3, w: 3, cells: [null, null, 3, null, 5, null, null, null, null],
        borders: [0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0] },
  }] };
}

export function regionReading(operator = 'shade_routes::Kind::Kuro') {
  const source = numberShading(operator, 'number-zero');
  const tools = ['number-zero', 'question', 'region'];
  const refs = [['/constraints/0', '/constraints/1', '/constraints/2'], ['/constraints/3', '/constraints/4']];
  const record = {
    ...source,
    ja: ['数字と？のマスは白です。壁が白い領域を区切ります。', '数字は領域に辺で接する黒マスの数です。'],
    en: ['Keep clues white. Walls separate white regions.', 'Count distinct black neighbors of each region.'],
    editor: { tools, profile: { regions: true } },
    solver: { ...source.solver, constraints: [
      ...tools.map(tool => ({ type: 'tool', tool })),
      { type: 'output', layer: 'shade' }, { type: 'relation', operator },
    ] },
    constraintRefs: { ja: refs, en: refs },
    boardSample: { h: 2, w: 3, cells: [1, null, null, 'question', null, 2], borders: [0, 0, 0, 0, 1, 1, 1] },
  };
  return { ...numberPack(), records: [record] };
}

export function roomTotal(tetromino = false) {
  const operator = tetromino ? 'island_chains::Kind::TetroCtb' : 'island_chains::Kind::Cocktail';
  const pack = regionReading(operator);
  const [record] = pack.records;
  const tools = ['region', 'number-zero', 'question'];
  return { ...pack, records: [{
    ...record, editor: { ...record.editor, tools },
    ja: ['数字は部屋の黒マスの数です。？のある部屋は数を指定しません。', '数字のマスも塗れます。'],
    en: ['Count shaded cells in each room. A question mark leaves the total open.', 'Clue cells can be shaded.'],
    boardSample: {
      h: 2, w: 3,
      cells: tetromino ? [1, 'question', 1, 0, 1, 0] : [0, null, null, 3, null, null],
      borders: tetromino ? [1, 1, 1, 1, 1, 1, 1] : [0, 0, 0, 0, 1, 1, 1],
    },
  }] };
}

export function twinRooms() {
  const tools = ['region', 'number', 'question'];
  const pack = regionReading('island_chains::Kind::Twin');
  const [record] = pack.records;
  return { ...pack, records: [{
    ...record, editor: { ...record.editor, tools },
    solver: { ...record.solver, constraints: [
      ...tools.map(tool => ({ type: 'tool', tool })), ...record.solver.constraints.slice(3),
    ] },
    ja: ['部屋の数字は各かたまりの面積です。？は面積を指定しません。', '各部屋に同じ面積の黒いかたまりを二つ作ります。'],
    en: ['A number gives the size of each group. A question mark leaves the size open.', 'Make two equal black groups in each room.'],
    boardSample: {
      h: 3, w: 3, cells: [1, null, 'question', null, null, null, null, null, null],
      borders: [0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    },
  }] };
}
