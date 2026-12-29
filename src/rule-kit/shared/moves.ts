import { algorithm } from '../../algorithms/runtime.js';

export type MovePattern = 'octo' | 'knight' | 'jumprope' | 'twothree' | 'octovertex';

export function isMovePattern(name: unknown): name is MovePattern {
  return name === 'octo' || name === 'knight' || name === 'jumprope' || name === 'twothree' || name === 'octovertex';
}

export function moves(pattern: MovePattern, h: number, w: number) {
  const list = algorithm<[number, number][]>({ inputMoves: { h, w, pattern } });
  if (!list) throw Error('Invalid move geometry');
  return list;
}
