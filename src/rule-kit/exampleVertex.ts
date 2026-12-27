import { dotSymbol } from '../constraints/helpers/fillMarks';
import { jointSymbol, vertexClueSlot, vertexSymbol, type JointLabel } from '../utils/vertexClueSymbols';

export type ExampleVertex = JointLabel | 0 | 1 | 2 | 3 | 4 | keyof typeof dotSymbol;

function dot(value: string): value is keyof typeof dotSymbol {
  return Object.hasOwn(dotSymbol, value);
}

export function exampleVertex(genre: string, value: ExampleVertex) {
  if (genre === 'kouchoku') return { objectKey: vertexClueSlot, symbolType: jointSymbol(value) };
  if (typeof value === 'number') return { objectKey: vertexClueSlot, symbolType: vertexSymbol(value) };
  if (dot(value)) return { symbolType: dotSymbol[value] };
  throw Error('Invalid example vertex mark');
}
