import { numberPack, numberShading } from './number-shading';

export function mirroringTile() {
  const record = numberShading('mirroring_tile::MirroringTile');
  const tools = ['number', 'black'];
  return numberPack({
    ...record,
    ja: ['数字と黒丸は黒マスです。数字は辺でつながる黒マスの数です。',
      '各塊は回転または裏返しで重なる別の塊と角で接します。'],
    en: ['Numbers and solid circles are shaded. Each number gives the size of its block.',
      'Each block touches a matching block at a corner. Rotations and reflections are allowed.'],
    editor: { tools, profile: {} },
    solver: { ...record.solver, constraints: [
      ...tools.map(tool => ({ type: 'tool', tool })), ...record.solver.constraints.slice(2),
    ] },
    boardSample: { h: 3, w: 3, cells: [2, 2, null, null, null, 2, null, null, 'black'] },
  });
}
