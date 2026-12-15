/** A single vertex clue may change its value or shape. This slot is distinct
 * from the vertex itself and from free-form marks on the same point. */
export const vertexClues = [0, 1, 2, 3, 4, 'white', 'black', 'checker'] as const;
export type VertexClue = typeof vertexClues[number];
export const vertexClueSlot = 'vertex-clue';

const shapes: Record<VertexClue, string> = {
  0: 'vertex-count-0', 1: 'vertex-count-1', 2: 'vertex-count-2', 3: 'vertex-count-3', 4: 'vertex-count-4',
  white: 'vertex-white', black: 'vertex-black', checker: 'vertex-checker',
};
const values = new Map(vertexClues.map(clue => [shapes[clue], clue]));

export function vertexSymbol(clue: VertexClue) {
  return shapes[clue];
}

export function readVertexSymbol(symbolType: string) {
  return values.get(symbolType);
}
