import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/direction-letters.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { readCellHint } from '../constraints/helpers/cellHints';
import { inputDomain } from '../constraints/helpers/numberDomain';
import { arrowSymbol, cardinalArrows } from '../constraints/helpers/relationMarks';
import { boardForRelation } from '../rule-kit/boardPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const runtime = readRuleRuntime(fixture, puzzleKitHost);
const [arrows, makaro, bends, letters] = runtime.programs;
const symbol = { layer: 'problem', pointType: 'cell', color: '#000000', size: 'large', rotation: 0 } as const;
const answer = { ...symbol, layer: 'answer', symbolType: arrowSymbol } as const;
const number = { layer: 'problem', position: 'center', color: '#000000', size: 'large' } as const;
const solutions = {
  toichika: { value: [2, 0, 4, 0, 0, 2, 0, 4] },
  makaro: { value: [2, 0, 1, 1, 0, 2] },
  sashigane: { border: [0, 1, 1, 0, 0, 1, 0] },
  nikoji: { border: [1, 0, 1, 1, 1, 1, 0] },
};

it.each(runtime.programs)('projects both layers by role and saves explicit negatives for $doc.name', program => {
  const { constraints, board } = program;
  const session = createProgramSession(program, 'Example', true);
  const state = session.store.getState();
  const sample = board!.sample!;
  expect(boardForRelation([...constraints].reverse(), sample)?.sample).toEqual(sample);
  expect(boardForRelation(constraints, sample, 'hex')).toBeUndefined();
  expect(boardForRelation(constraints, { ...sample, shape: 'l-route' })?.sample).toBeUndefined();
  expect(programRequest(program, state, 'check').puzzle).toEqual(sample);
  const facts = solutions[program.doc.id as keyof typeof solutions];
  const view = solverBoard(state, program);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const solved = view.result(result({ status: 'unique', facts })).answer!;
  session.store.setState({ puzzle: { ...state.puzzle, answer: solved } });
  const check = programRequest(program, session.store.getState(), 'check');
  expect(check.state).toEqual(facts);
  const file = writeBoardFile(session, 'play', runtime);
  const copy = readBoardFile(JSON.parse(file), runtime, true).session;
  expect(programRequest(copy.program, copy.store.getState(), 'check')).toEqual(check);
  expect(programRequest(copy.program, copy.store.getState(), 'judge').state).toEqual(facts);
});

it('keeps each of four arrow directions distinct from a cross, a blank and a given', () => {
  const { store } = createProgramSession(arrows, 'Pair', true);
  const state = store.getState();
  const [given, cellId] = lattice({ ...state, referenceMode: 'topology' })!.rows[0];
  const check = () => programRequest(arrows, store.getState(), 'check').state.value!;
  expect(check()).toEqual([2, null, null, null, null, null, null, 4]);
  expect(state.addSymbol({ ...answer, cellId: given })).toBe('');
  expect(state.addSymbol({ ...answer, cellId, rotation: 45 })).toBe('');
  expect(state.addSymbol({ ...answer, cellId, symbolType: 'arrow_B-outline' })).toBe('');
  expect(state.addSymbol({ ...answer, cellId, directions: [true, false] })).toBe('');
  expect(state.addNumber({ ...number, layer: 'answer', cellId, value: '3' })).toBe('');
  for (const { value, rotation } of cardinalArrows) {
    expect(state.addSymbol({ ...answer, cellId, rotation })).toBeTruthy();
    expect(check()[1]).toBe(value);
  }
  state.undo();
  expect(check()[1]).toBe(3);
  state.redo();
  expect(state.addSymbol({ ...answer, cellId, symbolType: 'cross' })).toBeTruthy();
  expect(check()[1]).toBe(0);
  expect(state.addSymbol({ ...symbol, cellId, symbolType: 'text-clue:?' })).toBeTruthy();
  expect(programRequest(arrows, store.getState(), 'check').puzzle.cells[1]).toBe('question');
  expect(check()[1]).toBeNull();
  expect(state.addSymbol({ ...answer, cellId })).toBe('');
  state.undo();
  expect(check()[1]).toBe(0);
  const view = solverBoard(state, arrows);
  const { result } = prepareRuleBoard(arrows, view.grid, view.problem);
  for (const [slot, wrong] of [[0, 1], [1, 5], [1, -1], [1, 1.5]]) {
    const value = [...solutions.toichika.value];
    value[slot] = wrong;
    expect(() => result({ status: 'unique', facts: { value } })).toThrow();
  }
});

it('recalculates digit bounds when a black cell or an arrow splits a white room', () => {
  const { store } = createProgramSession(makaro, 'White', true);
  const state = store.getState();
  const cells = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const max = () => cells.map(id => inputDomain(store.getState(), 'answer', id)?.max);
  expect(max()).toEqual([0, 0, 0, 2, 0, 2]);
  const digit = { ...number, cellId: cells[3], layer: 'answer' as const, value: '1' };
  expect(state.addNumber({ ...digit, cellId: cells[1] })).toBe('');
  expect(state.addNumber({ ...digit, cellId: cells[4] })).toBe('');
  expect(state.addNumber(digit)).toBeTruthy();
  expect(state.addSymbol({ ...symbol, cellId: cells[3], symbolType: arrowSymbol })).toBeTruthy();
  expect(Object.values(store.getState().puzzle.answer.numbers)).toHaveLength(0);
  expect(max()[3]).toBe(0);
  state.undo();
  expect(programRequest(makaro, store.getState(), 'check').state.value).toEqual([2, 0, 1, 1, 0, null]);
  const sample = { h: 2, w: 3, borders: Array(7).fill(0), cells: [3, 'left', null, null, 'wall', null] };
  expect(boardForRelation(makaro.constraints, sample)?.sample).toBeUndefined();
});

it('reports the first excessive Makaro clue or answer without changing the board', () => {
  for (const layer of ['problem', 'answer'] as const) {
    const session = createProgramSession(makaro, 'White', true);
    const { store } = session;
    const initial = store.getState();
    const b = lattice({ ...initial, referenceMode: 'topology' })!;
    const given = layer === 'problem';
    if (!given) expect(initial.addNumber({ ...number, layer, cellId: b.cell(1, 2)!.id, value: '2' })).toBeTruthy();
    const before = programRequest(makaro, store.getState(), 'check');
    const cellId = given ? b.cell(1, 0)!.id : b.cell(0, 2)!.id;
    expect(initial.addSymbol({ ...symbol, cellId, symbolType: arrowSymbol })).toBeTruthy();
    const original = store.getState().puzzle;
    const problem = expect.objectContaining({
      name: 'RoomDigitOverflow', layer,
      values: { row: given ? 1 : 2, col: given ? 1 : 3, value: 2, max: 1 },
    });
    for (const op of ['check', 'judge'] as const)
      expect(() => programRequest(makaro, store.getState(), op)).toThrow(problem);
    expect(() => writeBoardFile(session, 'edit', runtime)).toThrow(problem);
    expect(store.getState().puzzle).toBe(original);
    initial.undo();
    expect(programRequest(makaro, store.getState(), 'check')).toEqual(before);
    const restored = readBoardFile(JSON.parse(writeBoardFile(session, 'play', runtime)), runtime, false);
    expect(programRequest(makaro, restored.session.store.getState(), 'check')).toEqual(before);
    initial.redo();
    expect(() => programRequest(makaro, store.getState(), 'check')).toThrow(problem);
  }
});

it('takes the displayed room digit location from the current board, including colliding IDs', () => {
  const inspect = (file: string, cellId: string, row?: number) => {
    const { store } = createProgramSession(makaro, 'Rooms');
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, useTopology, topology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    expect(topology?.cells.has('a') && topology.vertices.has('a')).toBe(true);
    problem.numbers.n = { ...number, cellId, id: 'n', value: '4' };
    problem.symbols.s = { ...symbol, symbolType: 'square-filled', cellId: 'a', id: 's' };
    const read = () => programRequest(makaro, { grid, useTopology, topology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check');
    if (row === undefined) {
      expect(read).toThrow();
      expect(read).not.toThrow(expect.objectContaining({ name: 'RoomDigitOverflow' }));
    } else {
      expect(read).toThrow(expect.objectContaining({
        name: 'RoomDigitOverflow', layer: 'problem', values: { row, col: 1, value: 4, max: 3 },
      }));
    }
  };
  const file = JSON.stringify(opaque);
  inspect(file, 'a|b', 1);
  inspect(file.replaceAll('"a|b"', '"retired"'), 'retired', 1);
  inspect(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'), 'a|b', 2);
  inspect(file, 'cell-92-99');
});

it('persists the L-Route setting, blocks numeric clues and accepts a plain question mark', () => {
  const base = bends.board!.sample!;
  const sample = { ...base, shape: 'l-route', cells: ['question', ...base.cells.slice(1)] };
  const board = boardForRelation(bends.constraints, sample)!;
  expect(board.sample).toEqual(sample);
  const session = createProgramSession({ ...bends, board }, 'Route', true);
  const state = session.store.getState();
  const cellId = lattice({ ...state, referenceMode: 'topology' })!.rows[0][0];
  const entry = { ...number, cellId, value: '3' };
  expect(state.addNumber(entry)).toBe('');
  const copy = readBoardFile(JSON.parse(writeBoardFile(session, 'edit', runtime)), runtime, false).session;
  expect(programRequest(copy.program, copy.store.getState(), 'check').puzzle).toEqual(sample);
  expect(state.setRuleShape('sashigane')).toBe(true);
  expect(state.addNumber(entry)).toBeTruthy();
  expect(state.setRuleShape('l-route')).toBe(false);
  expect(programRequest(bends, session.store.getState(), 'check').puzzle.cells[0]).toBe(3);
  state.undo();
  state.undo();
  expect(programRequest(bends, session.store.getState(), 'check').puzzle).toEqual(sample);
  for (const shape of ['l', null, true, 'L-Route']) expect(boardForRelation(bends.constraints, { ...sample, shape })?.sample).toBeUndefined();
});

it('round-trips all 52 letters, exclusions and exact case without accepting lookalikes', () => {
  const { store } = createProgramSession(letters, 'Letters', true);
  const state = store.getState();
  const cellId = lattice({ ...state, referenceMode: 'topology' })!.rows[0][0];
  for (const token of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', 'unused']) {
    const hint = readCellHint(token, 'region-letters')!;
    expect(state.addSymbol({ ...symbol, cellId, symbolType: hint.symbolType })).toBeTruthy();
    expect(programRequest(letters, store.getState(), 'check').puzzle.cells[0]).toBe(token);
  }
  for (const token of ['aa', 'Ａ', '1', '?', ' A', 'glyph:A', 'arrow:black:up']) {
    expect(readCellHint(token, 'region-letters')).toBeUndefined();
    expect(state.addSymbol({ ...symbol, cellId, symbolType: 'text-clue:' + token })).toBe('');
  }
});

it('uses the active cell, independently of a colliding vertex or stale-looking cell key', () => {
  const project = (file: string) => {
    const { store } = createProgramSession(letters, 'Labels');
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, useTopology, topology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const read = () => programRequest(letters, { grid, useTopology, topology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check').puzzle.cells;
    expect(topology?.cells.has('a') && topology.vertices.has('a')).toBe(true);
    const mark = { ...symbol, cellId: 'a|b', id: 'A', symbolType: 'text-clue:z' };
    for (const more of [{ pointType: 'vertex' as const }, { cellId: 'cell-92-99' }, { rotation: 90 }]) {
      problem.symbols.A = { ...mark, ...more };
      expect(read).toThrow();
    }
    problem.symbols.A = mark;
    problem.symbols.B = { ...mark, id: 'B' };
    expect(read).toThrow();
    delete problem.symbols.B;
    return read();
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toEqual(['z', null, null, null]);
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'))).toEqual([null, null, 'z', null]);
});
