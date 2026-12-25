import { createHash } from 'node:crypto';
import { roomProgram } from './room-relations';
import roomTotals from './room-shading-set.json' with { type: 'json' };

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

export function linkedSeries() {
  const { record, body, pack } = engineSeries();
  const source = roomProgram('lits::Lits::Norino');
  const parent = { ...source, id: 'room-index', name: 'Parent', enName: 'Parent',
    solver: { ...source.solver, genre: 'room-index' } };
  const nodes = [{ id: 'rv-linked', name: 'Link to rooms', target: record.id, examples: [1, 2] }];
  return { body, pack: { ...pack, examples: 4, records: [record, parent], variantTrees: [{ root: parent.id, nodes }] } };
}

export function combinationSeries() {
  const [source] = roomTotals.records;
  const { ruleSet, recordId, boardSample } = source;
  const id = 'custom';
  const data = [
    { ...boardSample, genre: id, n: 1 },
    { ...boardSample, genre: id, n: 2, cells: [0, 6, ...boardSample.cells.slice(2)] },
  ];
  const file = { recordId, ruleSet, data };
  const body = JSON.stringify(file);
  const exampleDigest = createHash('sha256').update(body).digest('hex');
  const record = { ...source, id, solver: { ...source.solver, genre: id, ruleSet },
    examples: { base: 2, variants: 0 }, exampleDigest };
  const pack = { ...roomTotals, examples: 2, records: [record] };
  return { record, file, body, pack };
}
