import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/room-tours.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardForRelation } from '../rule-kit/boardPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

function lineRequest(...args: Parameters<typeof programRequest>) {
  const request = programRequest(...args);
  if (!('line' in request.state)) throw Error('Missing line output');
  return { ...request, state: request.state };
}

const runtime = readRuleRuntime(fixture, puzzleKitHost);
const [country] = runtime.programs;
const cross = { layer: 'answer', pointType: 'edge', symbolType: 'cross', rotation: 0, color: '#1155aa', size: 'medium' } as const;

it('requires the exact room tools, line output and installed sample, regardless of title', () => {
  const [row] = fixture.records;
  const { boardSample: sample } = row;
  const install = (change: object) => readRuleRuntime({ ...fixture, examples: 1, records: [{ ...row, ...change }] },
    puzzleKitHost).programs[0].board;
  expect(install({ name: '別名', enName: 'Another' })).toMatchObject({
    answer: 'path', path: 'line', region: true, number: 'number-zero', marks: ['question'], sample,
  });
  expect(() => install({ player: { layers: ['border'] } })).toThrow('constraints.interface');
  expect(() => install({ editor: { ...row.editor, tools: ['region', 'number', 'question'] } })).toThrow('constraints.interface');
  for (const change of [
    { editor: { ...row.editor, profile: {} } },
    { boardSample: { ...sample, borders: [1] } }, { boardSample: { ...sample, borders: sample.borders.map(Boolean) } },
    ...[-1, 0.1, '0', '?', 'circle'].map(v => ({ boardSample: { ...sample, cells: [v, ...sample.cells.slice(1)] } })),
  ]) expect(install(change)).toBeUndefined();
  const cs = [...country.constraints].reverse();
  expect(boardForRelation(cs, sample)?.sample).toEqual(sample);
  expect(boardForRelation(cs, sample, 'hex')).toBeUndefined();
  for (const type of ['output', 'relation', 'tool']) expect(boardForRelation(cs.filter(c => c.type !== type))).toBeUndefined();
  expect(boardForRelation(cs.map(c => c.type === 'output' ? { ...c, layer: 'shade' } : c))).toBeUndefined();
});

it.each(runtime.programs)('keeps room borders, player lines and explicit crosses distinct in $doc.name', program => {
  const session = createProgramSession(program, 'Tours', true);
  const { store, controls } = session;
  expect(controls.choices.map(c => c.kind)).toEqual(['line', 'cross']);
  const state = store.getState();
  const check = () => lineRequest(program, store.getState(), 'check');
  const sample = program.board!.sample!;
  expect(check().puzzle).toEqual(sample);
  expect(check().state.line).toEqual(Array(7).fill(null));
  const view = solverBoard(state, program);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const line = [1, 1, 1, 1, 1, 0, 1];
  const solved = view.result(result({ status: 'unique', facts: { line } })).answer!;
  const answer = { ...state, puzzle: { ...state.puzzle, answer: solved } };
  expect(lineRequest(program, answer, 'judge').state.line).toEqual(line);
  expect(lineRequest(program, answer, 'check').state.line).toEqual(line);
  const edges = Object.values(solved.lines);
  expect(edges).toHaveLength(6);
  const segment = edges[1];
  expect(segment.fromType).toBe('cell');
  expect(state.addLine(segment)).toBeTruthy();
  const cellId = edges[4].edgeId!;
  expect(state.addSymbol({ ...cross, cellId })).toBeTruthy();
  expect(check().state.line).toEqual([null, 1, null, null, 0, null, null]);
  expect(lineRequest(program, store.getState(), 'judge').state.line).toEqual([0, 1, 0, 0, 0, 0, 0]);
  state.undo();
  expect(check().state.line).toEqual([null, 1, null, null, null, null, null]);
  state.redo();
  const file = writeBoardFile(session, 'play', runtime);
  const copy = readBoardFile(JSON.parse(file), runtime, true).session;
  expect(lineRequest(copy.program, copy.store.getState(), 'check')).toEqual(check());
  expect(check().puzzle).toEqual(sample);
});

it('resolves only shared edges on the active board and rejects conflicting marks', () => {
  const { store } = createProgramSession(country, 'Opaque', true);
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements(), answer = createEmptyElements();
  const view = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
  const check = () => lineRequest(country, view, 'check').state;
  const mark = { ...cross, id: 'cell-0-0', cellId: 'border / 1' };
  answer.symbols[mark.id] = mark;
  expect(topology?.cells.has('a') && topology.vertices.has('a')).toBe(true);
  expect(check()).toEqual({ line: [0, null, null, null] });
  const b = lattice({ ...view, referenceMode: 'topology' })!;
  for (const invalid of [{ cellId: 'edge-0-0' }, { cellId: 'a|b' }, { cellId: 'border / 1 ' },
    { pointType: 'cell' }, { pointType: undefined }, { symbolType: 'star-filled' }, { layer: 'problem' }]) {
    Object.assign(mark, invalid);
    expect(check).toThrow();
    Object.assign(mark, cross, { cellId: 'border / 1' });
  }
  answer.symbols.other = { ...mark, id: 'other' };
  expect(check).toThrow();
  delete answer.symbols.other;
  answer.lines.segment = { id: 'segment', layer: 'answer', from: b.rows[0][1], to: b.rows[0][0],
    fromType: 'cell', toType: 'cell', lineTarget: 'cell', style: 'solid', thickness: 'normal', color: 'blue' };
  expect(check).toThrow();
  delete answer.lines.segment;
  const duplicate = { ...topology!.edges.get(mark.cellId)!, id: 'edge-0-0' };
  topology!.edges.set(duplicate.id, duplicate);
  expect(check).toThrow();
  topology!.edges.delete(duplicate.id);
  topology!.edges.delete(mark.cellId);
  expect(check).toThrow();
});

it('follows edge incidence after renaming or moving the same edge ID', () => {
  const file = JSON.stringify(opaque);
  const read = (data: string, cellId: string) => {
    const { store } = createProgramSession(country, 'Moved');
    expect(store.getState().importPuzzle(data)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    answer.symbols.A = { ...cross, id: 'A', cellId };
    return lineRequest(country, { grid, topology, useTopology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check').state.line;
  };
  const renamed = file.replaceAll('"border / 1"', '"cell-0-0"');
  expect(read(renamed, 'cell-0-0')).toEqual([0, null, null, null]);
  expect(() => read(renamed, 'border / 1')).toThrow();
  expect(read(renamed.replaceAll('"border / 2"', '"border / 1"'), 'border / 1')).toEqual([null, null, 0, null]);
});

it('treats line replacement as one undoable edit and keeps partial facts open', () => {
  const session = createProgramSession(country, 'Choice', true);
  const state = session.store.getState();
  const check = () => lineRequest(country, session.store.getState(), 'check').state.line;
  const view = solverBoard(state, country);
  const { result } = prepareRuleBoard(country, view.grid, view.problem);
  const line = [null, 1, null, null, null, 0, null];
  const partial = view.result(result({ status: 'multiple', facts: { line } })).partialAnswer!;
  expect(lineRequest(country, { ...state, puzzle: { ...state.puzzle, answer: partial } }, 'check').state.line).toEqual(line);
  const [segment] = Object.values(partial.lines);
  const cellId = segment.edgeId!;
  for (const pointType of ['cell', 'vertex', undefined] as const)
    expect(state.addSymbol({ ...cross, pointType, cellId })).toBe('');
  expect(state.addSymbol({ ...cross, cellId: 'edge-0-0' })).toBe('');
  expect(state.addLine({ ...segment, fromType: 'vertex' })).toBe('');
  expect(state.addLine(segment)).toBeTruthy();
  expect(check()[1]).toBe(1);
  expect(state.addSymbol({ ...cross, cellId })).toBeTruthy();
  expect(check()[1]).toBe(0);
  state.undo();
  expect(check()[1]).toBe(1);
  state.redo();
  expect(check()[1]).toBe(0);
  expect(state.addLine(segment)).toBeTruthy();
  expect(check()[1]).toBe(1);
  state.undo();
  expect(check()[1]).toBe(0);
});
