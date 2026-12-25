import { numberPack, numberShading } from './number-shading';

export function shadedIslands(corner = true, complete = false) {
  const operator = corner ? 'shade_routes::Kind::Aqua' : 'island_chains::Kind::Archipelago';
  const record = numberShading(operator);
  const tools = ['number', 'sea'];
  return { ...numberPack(), records: [{
    ...record,
    ja: ['数字と最初から黒いマスは黒のままです。',
      corner ? '角でつながる黒マスを島と数えます。' : '辺でつながる黒マスを島と数えます。'],
    en: ['Keep the numbered cells and given black cells shaded.',
      corner ? 'Join island cells at their corners.' : 'Join island cells along their sides.'],
    editor: { tools, profile: {} },
    solver: { ...record.solver, constraints: [
      ...tools.map(tool => ({ type: 'tool', tool })), ...record.solver.constraints.slice(2),
    ] },
    boardSample: { h: 3, w: 3, cells: complete
      ? ['sea', null, null, null, 2, null, null, null, null]
      : [1, null, null, null, null, 'sea', null, null, null] },
  }] };
}
