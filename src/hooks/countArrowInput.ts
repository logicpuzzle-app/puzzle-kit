import type { PuzzleStore } from '../store/slices/types';
import { isArrowPuzzle } from '../constraints/schemas/arrowClues';
import { countedArrow } from '../constraints/schemas/coloring';
import { fillProfile } from '../constraints/inputProfile';

export const hasArrowPad = (pid: string | null) => isArrowPuzzle(pid) || countedArrow(fillProfile(pid)?.clue);

/** Keypad, keyboard and flicks edit a single annotation. A first digit
 * points right by default. A first flick leaves the count open. */
export function writeCountArrow(state: PuzzleStore, cellId: string, value?: string, direction?: 0 | 1 | 2 | 3 | 4,
  wall?: 'white' | 'black' | 'gray') {
  if (state.activeLayer !== 'problem' || !hasArrowPad(state.currentSchemaId)) return;
  const matches = Object.entries(state.puzzle.problem.numbers).filter(([, n]) => n.cellId === cellId);
  if (matches.length > 1) return;
  const [old] = matches;
  if (old && (old[0] !== old[1].id || old[1].position !== 'center')) return;
  if (value === '') {
    if (old) state.removeNumber(old[0]);
    return;
  }
  let text = value ?? old?.[1].value ?? '?';
  if (state.currentSchemaId === 'yajisoko') {
    if (direction && (text === 'box' || text === 'wall')) text = '?';
    if (text === 'box' || text === 'wall') direction = 0;
    else direction ??= old?.[1].direction || 4;
  }
  // In these puzzles a directionless clue may also have a number.
  const next = direction ?? (isArrowPuzzle(state.currentSchemaId) && old ?
    old[1].direction ?? 0 : old?.[1].direction || (text === '?' ? 0 : 4));
  const tone = state.currentSchemaId === 'castle' && wall ? { clueShade: wall === 'gray' ? undefined : wall } : {};
  if (old) state.updateNumber(old[0], text, { direction: next, ...tone });
  else state.addNumber({ cellId, direction: next, ...tone, position: 'center', value: text,
    layer: 'problem', size: 'large', color: '#000000' });
}
