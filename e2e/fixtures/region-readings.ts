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
