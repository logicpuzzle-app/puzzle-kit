import { numberPack, numberShading } from './number-shading';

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
