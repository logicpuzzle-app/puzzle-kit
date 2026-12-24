import { segmentLabel, segmentMark, turnCount, turnMarks, type VertexClue } from '../utils/vertexClueSymbols.js';
import type { NodeMode } from './ringPlan.js';

function makeItem(mode: NodeMode, c: [number, number], value: VertexClue) {
  if (mode === 'point-reflections' && value === 'center') return { k: 'node', c, v: 0, t: '●' };
  const label = segmentLabel(value);
  if (mode === 'vertex-connections' && label) return { k: 'node', c, v: 0, t: label };
  const number = turnCount(value);
  if (mode !== 'corner-count' || number === undefined) throw Error('Invalid vertex mark');
  return { k: 'node', c, v: number, t: String(number) };
}

// These are vertex positions in an external rectangular sample. The
// session maps these slots to the current board through vertexRows.
export function sampleNodes(h: number, w: number, items: readonly unknown[], mode: NodeMode) {
  const result = Array<VertexClue | null>((h + 1) * (w + 1)).fill(null);
  for (const entry of items) {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 4 ||
        !('k' in entry) || entry.k !== 'node' || !('c' in entry) || !Array.isArray(entry.c) ||
        entry.c.length !== 2 || !('v' in entry) || typeof entry.v !== 'number' ||
        !Number.isSafeInteger(entry.v) || !('t' in entry)) throw Error('Invalid vertex clue');
    const [y, x] = entry.c;
    if (!Number.isSafeInteger(y) || !Number.isSafeInteger(x) || y <= 0 || y >= h || x <= 0 || x >= w)
      throw Error('Expected an internal vertex');
    const slot = y * (w + 1) + x;
    const mark = mode === 'point-reflections' ? 'center' :
      mode === 'vertex-connections' ? segmentMark(entry.t) : turnMarks[entry.v];
    if (!mark || result[slot] !== null) throw Error('Invalid or duplicate vertex');
    const { v, t } = makeItem(mode, [y, x], mark);
    if (v !== entry.v || t !== entry.t) throw Error('Inconsistent vertex value');
    result[slot] = mark;
  }
  return result;
}

export function nodeItems(w: number, clues: (VertexClue | null)[], mode: NodeMode) {
  return clues.flatMap((value, slot) => value === null ? [] :
    [makeItem(mode, [Math.floor(slot / (w + 1)), slot % (w + 1)], value)]);
}
