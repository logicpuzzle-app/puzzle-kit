import { expect, it } from 'vitest';
import { hexRooms, hexSolution } from '../../e2e/fixtures/room-relations';
import { faceMesh, faceTargets } from '../constraints/helpers/faceMesh';
import { hexRoomTargets } from '../constraints/helpers/hexRoomBorders';
import { lattice } from '../constraints/helpers/lattice';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { branchProgram, programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const data = hexRooms();
const sample = data.records[0].variantSamples[0].sample;
const runtime = readRuleRuntime(data, puzzleKitHost);
const [base] = runtime.programs;
const branch = branchProgram(base, runtime.variantTrees[0].nodes[0], 2)!;
const open = () => {
  const session = createProgramSession(branch, 'Shape', true);
  const { store } = session;
  const board = () => lattice({ ...store.getState(), referenceMode: 'topology' })!;
  const request = () => programRequest(branch, store.getState(), 'check');
  const sides = () => hexRoomTargets(board(), store.getState().puzzle.problem.lines)!;
  return { session, store, state: store.getState(), board, request, sides };
};

it('only accepts this mesh with the installed condition and its complete data', () => {
  expect(branch?.board).toMatchObject({ hexRooms: true, bounds: { squareSides: [5] }, sample });
  expect(base.board?.hexRooms).toBeUndefined();
  expect(() => programInput({ ...branch, board: base.board })).toThrow();
  expect(() => programInput({ ...branch, branch: undefined })).toThrow();
  expect(() => faceMesh('hex-runs', 5, 5)).toThrow();
  expect(() => faceMesh('hex-rooms', 7, 7)).toThrow();
  for (const edit of [
    { w: 4 }, { borders: sample.borders.slice(0, 40) }, { borders: sample.borders.with(0, 2) },
    { cells: sample.cells.with(0, 'unused') }, { cells: sample.cells.with(2, 1) },
  ]) {
    const invalid = hexRooms();
    Object.assign(invalid.records[0].variantSamples[0].sample, edit);
    expect(readRuleRuntime(invalid, puzzleKitHost).programs[0].branchExamples).toBeUndefined();
  }
});

it('maps exactly the 42 shared sides between the 19 playable cells and keeps all three directions editable', () => {
  const { state, request, board, sides } = open();
  const cells = faceTargets('hex-rooms', board())!;
  expect(cells).toHaveLength(19);
  // Independent check using only geometric incidence, not the step table.
  const ordered = cells.flatMap((a, i) => cells.slice(i + 1).flatMap(b => {
    const distance = Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]);
    return distance < 1.01 ? [[a.cellId, b.cellId]] : [];
  }));
  expect(ordered).toHaveLength(42);
  const original = sides();
  expect(original.map(({ from, to }) => [from, to])).toEqual(ordered);
  for (const edge of original) {
    for (const key of [edge.from, edge.to]) {
      const face = cells.find(c => c.cellId === key)!;
      for (const [x, y] of edge.points)
        expect(face.points.some(([u, v]) => Math.hypot(x - u, y - v) < 1e-8)).toBe(true);
    }
  }
  expect(request().puzzle).toEqual({ ...sample, variants: ['hex'] });
  for (const [i, edge] of original.entries()) {
    if (edge.lineId !== undefined) state.removeLine(edge.lineId);
    else expect(state.addLine(edge.placement)).toBeTruthy();
    expect(request().puzzle.borders).toEqual(sample.borders.with(i, 1 - sample.borders[i]));
    state.undo();
    expect(request().puzzle.borders).toEqual(sample.borders);
  }
});

it('keeps hidden corners blank and discards stale solution views after edits', () => {
  const { session, state, board, request, sides, store } = open();
  const view = solverBoard(state);
  const prepared = prepareRuleBoard(branch, view.grid, view.problem);
  const solve = (shade: number[]) => view.result(prepared.result({ status: 'unique', facts: { shade } })).answer!;
  const answer = solve(hexSolution);
  expect(Object.values(answer.surfaces)).toHaveLength(16);
  expect(() => solve(hexSolution.with(0, 1))).toThrow();
  const corner = board().cell(0, 0)!.id;
  const mark = Object.values(answer.surfaces)[0];
  expect(state.addSurface({ ...mark, cellId: corner })).toBe('');
  const bad = { ...answer, surfaces: { [mark.id]: { ...mark, cellId: corner } } };
  expect(() => programRequest(branch, { ...state, puzzle: { ...state.puzzle, answer: bad } }, 'judge')).toThrow();
  expect(request().state.shade).toEqual(Array.from({ length: 25 }, (_, i) =>
    [0, 1, 5, 19, 23, 24].includes(i) ? 0 : null));
  state.removeLine(sides().find(s => s.lineId !== undefined)!.lineId!);
  expect(view.matches(store.getState())).toBe(false);
  state.undo();
  store.setState({ puzzle: { ...store.getState().puzzle, answer } });
  const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
  const restored = readBoardFile(saved, runtime, false).session;
  const checked = programRequest(restored.program, restored.store.getState(), 'judge');
  expect(checked.state.shade).toEqual(hexSolution);
  expect(checked.puzzle).toEqual(request().puzzle);
  expect(() => readBoardFile({ ...saved, branch: null }, runtime, false)).toThrow();
});

it('uses exact cell references on a renamed, reordered or moved mesh and rejects stale or ambiguous borders', () => {
  const { session, state, sides, request, board, store } = open();
  const first = sides()[3];
  const collision = [...state.topology!.vertices.keys()][0];
  const name = 'cell-17-21';
  const saved = state.exportPuzzle().replaceAll(JSON.stringify(first.from), JSON.stringify(collision))
    .replaceAll(JSON.stringify(first.to), JSON.stringify(name));
  expect(state.importPuzzle(saved)).toBe(true);
  expect(sides()[3]).toMatchObject({ from: collision, to: name, lineId: first.lineId });
  expect(request().puzzle.borders).toEqual(sample.borders);
  expect(JSON.parse(writeBoardFile(session, 'edit', runtime)).branch).toEqual({ condition: 'hex', number: 2 });
  const b = board();
  const other = b.cell(1, 2)!.id;
  const swap = new Map([[other, collision], [collision, other]]);
  const cells = new Map([...b.cells.values()].reverse().map(cell => {
    const id = swap.get(cell.id) ?? cell.id;
    return [id, { ...cell, id }] as const;
  }));
  const moved = { ...b, cells, cell: (row: number, col: number) => {
    const cell = b.cell(row, col);
    return cell && cells.get(swap.get(cell.id) ?? cell.id);
  } };
  expect(hexRoomTargets(moved, {})![3].from).toBe(other);
  expect(hexRoomTargets({ ...b, cell: () => b.cell(0, 2) }, {})).toBeUndefined();
  cells.delete(other);
  expect(hexRoomTargets(moved, {})).toBeUndefined();
  const live = store.getState();
  const problem = live.puzzle.problem;
  const line = problem.lines[first.lineId!];
  for (const change of [
    { from: first.from }, { to: 'cell-0-0' }, { from: b.cell(0, 0)!.id }, { fromType: 'vertex' },
    { to: b.cell(4, 0)!.id }, { fromType: undefined }, { toType: undefined }, { edgeId: name },
    { lineTarget: 'wall' }, { directed: 'endpoint' }, { isFree: true },
  ]) {
    const lines = { [line.id]: { ...line, ...change } } as typeof problem.lines;
    expect(hexRoomTargets(b, lines)).toBeUndefined();
    expect(() => programRequest(branch, { ...live, puzzle: { ...live.puzzle, problem: { ...problem, lines } } }, 'check')).toThrow();
  }
  expect(hexRoomTargets(b, { ...problem.lines, duplicate: { ...line, id: 'duplicate', from: name, to: collision } })).toBeUndefined();
});

it('rejects both missing endpoint kinds before a legacy conversion can supply them', () => {
  const { session, state } = open();
  const { puzzle } = state;
  const { problem } = puzzle;
  const [one] = Object.values(problem.lines);
  const lines = { ...problem.lines, [one.id]: { ...one, fromType: undefined, toType: undefined } };
  const untyped = { ...state, puzzle: { ...puzzle, problem: { ...problem, lines } } };
  expect(() => solverBoard(untyped)).toThrow();
  for (const op of ['check', 'judge'] as const) expect(() => programRequest(branch, untyped, op)).toThrow();
  const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
  const divider = saved.board.state.problem.lines[one.id];
  delete divider.fromType;
  delete divider.toType;
  expect(() => readBoardFile(saved, runtime, false)).toThrow();
  expect(state.puzzle.problem.lines).toEqual(problem.lines);
});

it('does not use a blank square board as a hexagonal workspace or vice versa', () => {
  const { store } = createProgramSession(branch, 'Empty');
  const withoutMesh = { ...store.getState(), workspaceHexRooms: undefined };
  expect(() => programRequest(branch, withoutMesh, 'check')).toThrow();
  expect(() => programRequest(base, store.getState(), 'check')).toThrow();
  expect(programRequest(branch, store.getState(), 'check').puzzle.borders).toEqual(Array(42).fill(0));
});
