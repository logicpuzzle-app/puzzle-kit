/** A vertex clue uses the position of a grid intersection, independently
 * of any cell mark with the same key. */
export const turnMarks = ['turn-0', 'turn-1', 'turn-2', 'turn-3'] as const;
export const vertexClues = [0, 1, 2, 3, 4, 'white', 'black', 'checker', 'center', ...turnMarks] as const;
export type VertexClue = typeof vertexClues[number];
export const vertexClueSlot = 'vertex-clue';

const shapes: Record<VertexClue, string> = {
  0: 'vertex-count-0', 1: 'vertex-count-1', 2: 'vertex-count-2', 3: 'vertex-count-3', 4: 'vertex-count-4',
  white: 'vertex-white', black: 'vertex-black', checker: 'vertex-checker', center: 'vertex-center',
  'turn-0': 'vertex-turn-0', 'turn-1': 'vertex-turn-1', 'turn-2': 'vertex-turn-2', 'turn-3': 'vertex-turn-3',
};
const values = new Map(vertexClues.map(clue => [shapes[clue], clue]));
const counts = new Map<VertexClue, number>(turnMarks.map((mark, value) => [mark, value]));

export function vertexSymbol(clue: VertexClue) {
  return shapes[clue];
}

export function readVertexSymbol(symbolType: string) {
  return values.get(symbolType);
}

export function turnCount(value: VertexClue) {
  return counts.get(value);
}

export function interiorMark(value: VertexClue | undefined) {
  return value === 'checker' || value === 'center' || value !== undefined && counts.has(value);
}
