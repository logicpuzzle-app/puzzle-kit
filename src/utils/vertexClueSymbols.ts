/** A vertex clue uses the position of a grid intersection, independently
 * of any cell mark with the same key. */
export const turnMarks = ['turn-0', 'turn-1', 'turn-2', 'turn-3'] as const;

// The multiset of positive section sizes partitions at most four points.
// Empty input removes a clue, while zero explicitly excludes every point.
const sections = [
  ['group-0', '0'], ['group-1', '1'], ['group-2', '2'], ['group-3', '3'], ['group-4', '4'],
  ['group-11', '1,1'], ['group-12', '1,2'], ['group-13', '1,3'], ['group-22', '2,2'],
  ['group-111', '1,1,1'], ['group-112', '1,1,2'], ['group-1111', '1,1,1,1'],
] as const;
export const segmentMarks = sections.map(([mark]) => mark);
const labels = new Map<VertexClue, string>(sections);
const isSegment = (value: VertexClue): value is typeof segmentMarks[number] => labels.has(value);
export const segmentLabel = (value: VertexClue) => labels.get(value);
export const segmentMark = (label: unknown) => sections.find(([, text]) => text === label)?.[0];

export const angleMarks = ['acute', 'right-angle', 'obtuse', 'question'] as const;
export const vertexClues = [0, 1, 2, 3, 4, 'white', 'black', 'checker', 'center', ...turnMarks, ...segmentMarks, ...angleMarks] as const;
export type VertexClue = typeof vertexClues[number];
export const vertexClueSlot = 'vertex-clue';

// Each editor tool is a typed mark, independent of the vertex it occupies.
export const jointLabels = ['dot', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'] as const;
export type JointLabel = typeof jointLabels[number];
export const joints = jointLabels.map((label, index) => ({ label, index, mode: `joint-${label}` as const }));
export type JointMode = typeof joints[number]['mode'];
export const jointMark = (symbol: string | null | undefined) => joints.find(j => j.mode === symbol);
export function jointSymbol(label: unknown) {
  const mark = joints.find(j => j.label === label);
  if (!mark) throw Error('Unknown marked vertex');
  return mark.mode;
}

const shapes: Record<Exclude<VertexClue, typeof segmentMarks[number]>, string> = {
  0: 'vertex-count-0', 1: 'vertex-count-1', 2: 'vertex-count-2', 3: 'vertex-count-3', 4: 'vertex-count-4',
  acute: 'vertex-acute', 'right-angle': 'vertex-right-angle', obtuse: 'vertex-obtuse', question: 'vertex-question',
  white: 'vertex-white', black: 'vertex-black', checker: 'vertex-checker', center: 'vertex-center',
  'turn-0': 'vertex-turn-0', 'turn-1': 'vertex-turn-1', 'turn-2': 'vertex-turn-2', 'turn-3': 'vertex-turn-3',
};
const values = new Map(vertexClues.map(clue => [vertexSymbol(clue), clue]));
const counts = new Map<VertexClue, number>(turnMarks.map((mark, value) => [mark, value]));

export function vertexSymbol(clue: VertexClue) {
  return isSegment(clue) ? clue : shapes[clue];
}

export function readVertexSymbol(symbolType: string) {
  return values.get(symbolType);
}

export function turnCount(value: VertexClue) {
  return counts.get(value);
}

export function interiorMark(value: VertexClue | undefined) {
  return value === 'checker' || value === 'center' || value !== undefined && (counts.has(value) || isSegment(value));
}
