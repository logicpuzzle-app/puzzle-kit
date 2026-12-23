import { createHash } from 'node:crypto';
import { roomProgram } from './room-relations';

export function engineSeries() {
  const original = roomProgram();
  const id = 'lots';
  const entries = [
    { genre: id, n: 1, ...original.boardSample },
    { genre: id, n: 2, ...original.boardSample, borders: [1, 1, 0, 0] },
  ];
  const body = JSON.stringify(entries);
  const exampleDigest = createHash('sha256').update(body).digest('hex');
  const record = { ...original, id, solver: { ...original.solver, genre: id },
    examples: { base: 2, variants: 1 }, exampleDigest };
  const pack = { format: 'puzzle-engine/rule-kit', version: 1, examples: 3, records: [record] };
  return { record, entries, body, pack };
}
