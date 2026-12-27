import type { PuzzleElements } from '../../types';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';
import { arrowCounts } from './arrowCounts.js';

export const pipeTypes = [
  { mark: 'pipe-cross', mask: 15, token: 'g', glyph: '┼' },
  { mark: 'pipe-ud', mask: 3, token: 'h', glyph: '│' },
  { mark: 'pipe-lr', mask: 12, token: 'i', glyph: '─' },
  { mark: 'pipe-ur', mask: 9, token: 'j', glyph: '└' },
  { mark: 'pipe-lu', mask: 5, token: 'k', glyph: '┘' },
  { mark: 'pipe-dl', mask: 6, token: 'l', glyph: '┐' },
  { mark: 'pipe-rd', mask: 10, token: 'm', glyph: '┌' },
] as const;

export function pipeClues(b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h*b.w || !onlyLoopFields(problem, ['numbers']) ||
      !plainCellNumbers(problem, 'problem') ||
      Object.values(problem.numbers).some(n => n.clueShade !== undefined || n.sightOrder !== undefined)) return null;
  const values = cellLabels(b, problem);
  if (!values || values.size !== Object.keys(problem.numbers).length) return null;
  const pipes = new Map<string, number>(), circles = new Map<string, number>();
  for (const [id, value] of values) {
    const pipe = pipeTypes.find(p => p.mark === value);
    if (pipe) pipes.set(id, pipe.mask);
    else if (value === '?') circles.set(id, -1);
    else if (/^(?:0|[1-9]\d{0,3})$/.test(value) && Number(value) <= 4095) circles.set(id, Number(value));
    else return null;
  }
  return { pipes, circles };
}

export function castleClues(b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h*b.w || !onlyLoopFields(problem, ['numbers'])) return null;
  const counts = arrowCounts(b, problem);
  if (!counts || counts.size !== Object.keys(problem.numbers).length) return null;
  const walls = new Map<string, [number, number, number]>();
  for (const [id, n] of Object.entries(problem.numbers)) {
    const count = counts.get(n.cellId);
    if (n.id !== id || n.layer !== 'problem' || n.candidates || n.sightOrder !== undefined ||
        typeof n.value !== 'string' || !count || count.value !== '?' && count.value > 255 ||
        (n.clueShade !== undefined && n.clueShade !== 'white' && n.clueShade !== 'black')) return null;
    walls.set(n.cellId, [n.clueShade === 'black' ? 2 : n.clueShade === 'white' ? 1 : 0,
      n.direction ?? 0, count.value === '?' ? -1 : count.value]);
  }
  return walls;
}

/** Both the built-in examples and the pack fixtures use slash-separated walls. */
export function wallExample(value: string | number) {
  const match = /^(wall|inside|outer-wall)(?:\/(up|down|left|right):(\?|0|[1-9]\d{0,2}))?$/.exec(String(value));
  if (!match) throw Error('Invalid castle wall');
  const [, color, side, number] = match;
  const directions = { up: 1, down: 2, left: 3, right: 4 } as const;
  return {
    value: number ?? '?',
    direction: side ? directions[side as keyof typeof directions] : 0 as const,
    ...(color !== 'wall' && { clueShade: color === 'inside' ? 'white' as const : 'black' as const }),
  };
}
