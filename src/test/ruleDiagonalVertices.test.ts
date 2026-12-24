import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/diagonal-vertices.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { answerTile, tiles } from '../constraints/helpers/answerTiles';
import { lattice } from '../constraints/helpers/lattice';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { boardForRelation } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { vertexRows } from '../rule-kit/vertexClues';
import { createEmptyElements } from '../store/slices/elements/state';
import { vertexSymbol } from '../utils/vertexClueSymbols';

const runtime = readRuleRuntime(fixture, puzzleKitHost);
const [slant, shaka, angles] = runtime.programs;
const facts = {
  slant: { shade: [1, 2, 2, 1] },
  shakashaka: { shade: [1, 2, 0, 4, 3, 0] },
  'angle-loop': { vertexLine: [1, 0, 1, 0, 1, 0, 0, 0, 1, 1] },
};
const vertex = { layer: 'problem', pointType: 'vertex', rotation: 0, color: 'black', size: 'large' } as const;
const tile = { ...vertex, layer: 'answer', pointType: 'cell', symbolType: 'triangle-white' } as const;
const segment = { layer: 'answer', lineTarget: 'edge', style: 'solid', color: '#1155aa',
  thickness: 'normal', fromType: 'vertex', toType: 'vertex' } as const;

it.each(runtime.programs)('preserves the exact provider interface and solution for $doc.id', program => {
  const { constraints, board } = program;
  const session = createProgramSession(program, 'Shape', true);
  const state = session.store.getState();
  expect(boardForRelation([...constraints].reverse(), board!.sample)).toEqual(board);
  expect(boardForRelation([...constraints, { type: 'tool', tool: 'region' }])).toBeUndefined();
  expect(boardForRelation(constraints, board!.sample, 'torus')).toBeUndefined();
  const other = { ...board!.sample, borders: [] };
  expect(boardForRelation(constraints, other)?.sample).toBeUndefined();
  const broken = structuredClone(fixture);
  const row = broken.records.find(r => r.id === program.doc.id)!;
  row.editor.profile.topology = 'square';
  expect(readRuleRuntime(broken, puzzleKitHost).programs.find(p => p.doc.id === program.doc.id)?.board).toBeUndefined();

  const view = solverBoard(state, program);
  const prepared = prepareRuleBoard(program, view.grid, view.problem);
  expect(prepared.request.puzzle).toEqual(board!.sample);
  const solution = facts[program.doc.id as keyof typeof facts];
  const answer = view.result(prepared.result({ status: 'unique', facts: solution })).answer!;
  session.store.setState({ puzzle: { ...state.puzzle, answer } });
  expect(programRequest(program, session.store.getState(), 'judge').state).toEqual(solution);
  const saved = writeBoardFile(session, 'play', runtime);
  const copy = readBoardFile(JSON.parse(saved), runtime, true).session;
  expect(programRequest(copy.program, copy.store.getState(), 'judge')).toEqual(programRequest(program, session.store.getState(), 'judge'));
});

it('keeps an explicit white triangle slot separate from two kinds of wall and a blank', () => {
  const { store } = createProgramSession(shaka, 'Tiles', true);
  const state = store.getState();
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const read = () => programRequest(shaka, store.getState(), 'check');
  const [cellId, , black] = board.rows[0];
  state.setActiveLayer('answer');
  expect(read().state).toEqual({ shade: [null, null, 0, null, null, 0] });
  for (const id of [black, board.rows[1][2], 'cell-99-99'])
    expect(state.addSymbol({ ...tile, cellId: id })).toBe('');
  for (const mark of tiles.triangle) {
    expect(state.addSymbol({ ...tile, cellId, symbolType: mark.symbol })).toBeTruthy();
    expect(read().state).toEqual({ shade: [mark.value, null, 0, null, null, 0] });
  }
  for (const extra of [{ pointType: 'vertex' as const }, { rotation: 90 }, { directions: [] }, { symbolType: 'diagonal-slash' }])
    expect(state.addSymbol({ ...tile, cellId, ...extra })).toBe('');
  state.undo();
  expect(read().state).toEqual({ shade: [4, null, 0, null, null, 0] });
  state.redo();
  state.setActiveLayer('problem');
  expect(state.addNumber({ layer: 'problem', position: 'center', color: 'black', size: 'large', cellId, value: '0' })).toBeTruthy();
  expect(read().puzzle.cells[0]).toBe(0);
  expect(store.getState().puzzle.answer.symbols).toEqual({});
  state.undo();
  expect(read().puzzle.cells[0]).toBeNull();
  expect(read().state).toEqual({ shade: [0, null, 0, null, null, 0] });
  expect(answerTile('diagonal', 0)).toBeUndefined();
});

it.each([slant, shaka])('rejects mismatched tiles and restores partial facts in $doc.id', program => {
  const diagonal = program === slant;
  const { store } = createProgramSession(program, 'Tiles', true);
  const state = store.getState();
  const view = solverBoard(state, program);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const shade = diagonal ? [null, 1, 2, null] : [null, 0, 0, 3, null, 0];
  const partial = view.result(result({ status: 'multiple', facts: { shade } })).partialAnswer!;
  const projected = { ...state, puzzle: { ...state.puzzle, answer: partial } };
  expect(programRequest(program, projected, 'check').state).toEqual({ shade });
  expect(programRequest(program, projected, 'judge').state).toEqual({ shade: shade.map(n => n ?? 0) });
  const first = Object.values(partial.symbols)[0];
  for (const extra of [{ rotation: 90 }, { pointType: undefined }, { pointType: 'vertex' as const },
    { symbolType: diagonal ? 'triangle-ne' : 'diagonal-slash' }, { layer: 'problem' as const }]) {
    partial.symbols[first.id] = { ...first, ...extra };
    expect(() => programRequest(program, projected, 'check')).toThrow();
  }
  partial.symbols[first.id] = first;
  partial.symbols.duplicate = { ...first, id: 'duplicate' };
  expect(() => programRequest(program, projected, 'check')).toThrow();
  const correct = diagonal ? facts.slant.shade : facts.shakashaka.shade;
  for (const n of [null, -1, 1.5, diagonal ? 0 : 5, diagonal ? 3 : '4']) {
    expect(() => result({ status: 'unique', facts: { shade: [n, ...correct.slice(1)] } })).toThrow();
  }
  if (!diagonal) expect(() => result({ status: 'unique', facts: { shade: [1, 2, 1, 4, 3, 0] } })).toThrow();
});

it('validates vertex slots, including zero, the outer frame and an unmarked cell layer', () => {
  for (const program of [slant, angles]) {
    const sample = program.board!.sample!;
    const read = (vertexClues: unknown) => boardForRelation(program.constraints, { ...sample, vertexClues })?.sample;
    const slots = sample.vertexClues!;
    for (const invalid of [undefined, [], slots.slice(1), [...slots, null]]) expect(read(invalid)).toBeUndefined();
    for (const v of program === slant ? ['question', '1', 5, -1, false] : ['white', 1, 0, 'angle', 'acute '])
      expect(read([v, ...slots.slice(1)])).toBeUndefined();
    expect(boardForRelation(program.constraints, { ...sample, cells: [1, ...sample.cells.slice(1)] })?.sample).toBeUndefined();
  }
  const { store } = createProgramSession(slant, 'Zero', true);
  const state = store.getState();
  const cellId = vertexRows(state.grid, state)[0][0];
  expect(state.addSymbol({ ...vertex, cellId, symbolType: vertexSymbol('acute') })).toBe('');
  expect(state.addSymbol({ ...vertex, cellId, symbolType: vertexSymbol(0) })).toBeTruthy();
  expect(programRequest(slant, store.getState(), 'check').puzzle.vertexClues?.[0]).toBe(0);
  state.undo();
  expect(programRequest(slant, store.getState(), 'check').puzzle.vertexClues?.[0]).toBe(1);
});

it('preserves two straight neighbors, changes an angle in place, and removes incident strokes in one undo', () => {
  const { store } = createProgramSession(angles, 'Loop', true);
  const state = store.getState();
  const [top, middle, bottom] = vertexRows(state.grid, state);
  state.setActiveLayer('answer');
  const read = () => programRequest(angles, store.getState(), 'check');
  expect(state.addLine({ ...segment, from: top[0], to: middle[1] })).toBe('');
  expect(state.addLine({ ...segment, from: top[0], to: top[0] })).toBe('');
  const left = { ...segment, from: top[0], to: top[2] };
  const first = state.addLine(left);
  expect(first).toBeTruthy();
  expect(state.addLine({ ...segment, from: top[2], to: top[0] })).toBe(first);
  expect(state.addLine({ ...segment, from: top[2], to: top[4] })).toBeTruthy();
  expect(state.addLine({ ...segment, from: bottom[1], to: top[4] })).toBeTruthy();
  expect(read().state).toEqual({ vertexLine: [1, null, null, null, 1, null, null, null, 1, null] });
  state.setActiveLayer('problem');
  const before = read();
  const id = state.addSymbol({ ...vertex, cellId: top[2], symbolType: vertexSymbol('obtuse') });
  expect(id).toBeTruthy();
  expect(read().state).toEqual(before.state);
  state.removeSymbol(id);
  expect(read().state).toEqual({ vertexLine: [null, null, null, null, 1, null] });
  state.undo();
  expect(read().state).toEqual(before.state);
  state.undo();
  expect(read()).toEqual(before);
  state.redo();
  state.redo();
  expect(Object.values(store.getState().puzzle.answer.lines)).toHaveLength(1);
});

const original = JSON.stringify(opaque);

function imported(file: string, first: string) {
  const { store } = createProgramSession(angles, 'Opaque');
  expect(store.getState().importPuzzle(file)).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements(), answer = createEmptyElements();
  const board = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
  const clue = { ...vertex, cellId: first, id: 's', symbolType: vertexSymbol('acute') };
  problem.symbols = {
    s: clue,
    q: { ...clue, cellId: 'v/8', id: 'q', symbolType: vertexSymbol('question') },
    r: { ...clue, cellId: 'A', id: 'r', symbolType: vertexSymbol('right-angle') },
    p: { ...clue, cellId: 'β', id: 'p', symbolType: vertexSymbol('obtuse') },
  };
  const link = { ...segment, from: first, to: 'β', id: 'first' };
  answer.lines.first = link;
  return { board, problem, answer, topology: topology!, link, clue, read: () => programRequest(angles, board, 'check') };
}

it('uses the active position of the marked vertex, even when an edge and cell have that very key', () => {
  const { board, topology, read, link } = imported(original, 'a|b');
  expect(topology.vertices.has(link.from) && topology.cells.has(link.from) && topology.edges.has(link.from)).toBe(true);
  expect(read().state).toEqual({ vertexLine: [null, 1, null, null, null, null] });
  expect(read().puzzle.vertexClues).toEqual(['acute', null, 'right-angle', null, null, null, 'obtuse', null, 'question']);
  topology.vertices = new Map([...topology.vertices].reverse());
  const renamed = original.replaceAll('"a|b"', '" vertex-0-0 "');
  expect(imported(renamed, ' vertex-0-0 ').read()).toEqual(read());
  expect(() => imported(renamed, 'vertex-0-0').read()).toThrow();
  const moved = original.replaceAll('"a|b"', '"moving"').replaceAll('"A"', '"a|b"').replaceAll('"moving"', '"A"');
  const next = imported(moved, 'a|b');
  expect(next.read().state).toEqual({ vertexLine: [null, null, null, 1, null, null] });
  expect(next.read().puzzle.vertexClues?.slice(0, 3)).toEqual(['right-angle', null, 'acute']);
  const view = solverBoard(board, angles);
  const prepared = prepareRuleBoard(angles, view.grid, view.problem);
  expect(view.matches(next.board)).toBe(false);
  const restored = view.result(prepared.result({ status: 'multiple',
    facts: { vertexLine: [null, 1, 0, 0, null, null] } })).partialAnswer!;
  const [stroke] = Object.values(restored.lines);
  expect(stroke).toMatchObject({ from: 'a|b', to: 'β', fromType: 'vertex', toType: 'vertex' });
  expect(stroke.edgeId).toBeUndefined();
  for (const values of [[1, 0], [1, 0, 0, 0, 1, 2], [1, 0, 1, 1, null, 0]]) {
    expect(() => prepared.result({ status: 'unique', facts: { vertexLine: values } })).toThrow();
  }
});

it('refuses missing, repeated and unmarked endpoints and never falls back to a grid-like key', () => {
  const { topology, problem, answer, link, read, clue } = imported(original, 'a|b');
  for (const extra of [{ to: link.from }, { from: 'a|b ' }, { from: 'vertex-0-0' }, { to: 'c' },
    { toType: undefined }, { fromType: 'cell' as const }, { edgeId: 'a|b' }, { lineTarget: 'wall' as const },
    { directed: 'endpoint' as const }, { isFree: true }, { layer: 'problem' as const }, { id: 'wrong' }]) {
    answer.lines.first = { ...link, ...extra };
    expect(read).toThrow();
  }
  answer.lines.first = link;
  answer.lines.reverse = { ...link, from: link.to, to: link.from, id: 'reverse' };
  expect(read).toThrow();
  delete answer.lines.reverse;
  for (const extra of [{ pointType: undefined }, { pointType: 'cell' as const }, { rotation: 90 }, { id: 'other' },
    { cellId: 'vertex-0-0' }, { cellId: 'A' }, { symbolType: vertexSymbol('white') }]) {
    problem.symbols.s = { ...clue, ...extra };
    expect(read).toThrow();
  }
  problem.symbols.s = clue;
  const target = topology.vertices.get(link.from)!;
  topology.vertices.set('duplicate', { ...target, id: 'duplicate' });
  expect(read).toThrow();
  topology.vertices.delete('duplicate');
  expect(read).not.toThrow();
  topology.vertices.delete(target.id);
  expect(read).toThrow();
});

it('separates a diagonal in a cell from the same-key vertex clue', () => {
  const { board, problem, answer } = imported(original, 'a|b');
  answer.lines = {};
  problem.symbols = { given: { ...vertex, cellId: 'a|b', id: 'given', symbolType: vertexSymbol(1) } };
  answer.symbols = { slash: { ...tile, cellId: 'a|b', id: 'slash', symbolType: 'diagonal-slash' } };
  const read = () => programRequest(slant, board, 'check');
  expect(read().state).toEqual({ shade: [2, null, null, null] });
  expect(read().puzzle.vertexClues?.[0]).toBe(1);
  answer.symbols.slash.pointType = 'vertex';
  expect(read).toThrow();
});
