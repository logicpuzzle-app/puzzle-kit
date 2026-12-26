import { expect, it } from 'vitest';
import {
  beads, boxes, caves, colors, corners, guides, islands, lamps, paths, shading, shapes,
  signs, sites, snakes, trees, turns,
} from '../../e2e/fixtures/shade-boards';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { readCellHint } from '../constraints/helpers/cellHints';
import { boardForRelation } from '../rule-kit/boardPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const fill = { layer: 'answer', color: '#000000', displayMode: 'fill' } as const;
const mark = { layer: 'problem', pointType: 'cell', color: '#000000', size: 'large', rotation: 0 } as const;
const digit = { layer: 'problem', position: 'center', color: '#000000', size: 'large' } as const;

function setup(file: ReturnType<typeof shading>, load = true) {
  const runtime = readRuleRuntime(file, puzzleKitHost);
  const [program] = runtime.programs;
  const session = createProgramSession(program, 'Shade', load);
  const { store } = session;
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!.rows.flat();
  const check = () => programRequest(program, store.getState(), 'check');
  function roundTrip() {
    const saved = writeBoardFile(session, 'play', runtime);
    const copy = readBoardFile(JSON.parse(saved), runtime, true).session;
    expect(programRequest(copy.program, copy.store.getState(), 'check')).toEqual(check());
  }
  const place = (slot: number, token: string) => {
    const hint = readCellHint(token, program.board!.symbolReading)!;
    return state.addSymbol({ ...mark, cellId: ids[slot], symbolType: hint.symbolType, rotation: hint.rotation });
  };
  if (load) expect(check().puzzle).toEqual(file.records[0].boardSample);
  return { session, runtime, state, store, ids, check, roundTrip, place, program };
}

it.each([
  [beads, [null, 0, 0, null], [1, 0, 0, 1]],
  [colors, [1, null, 0, null], [1, 1, 0, 0]],
  [sites, [1, null, null, 0], [1, 0, 0, 0]],
  [boxes, [null, null, null, null], [1, 0, 0, 1]],
  [trees, [0, null, null, null], [0, 1, 0, 0]],
  [guides, [0, 0, 0, null], [0, 0, 0, 1]],
  [paths, [0, 0, null, 0], [0, 0, 1, 0]],
  [turns, [0, 0, 0, null], [0, 0, 0, 1]],
  [lamps, [1, null, 0, null], [1, 0, 0, 0]],
  [corners, [null, null, null, null], [0, 1, 1, 0]],
] as const)('keeps the given cells separate from player answers for %s', (file, initial, solved) => {
  const { program, state, ids, check, roundTrip } = setup(file);
  const { constraints } = program;
  expect(boardForRelation([...constraints].reverse(), check().puzzle)?.sample).toEqual(check().puzzle);
  expect(boardForRelation([...constraints, { type: 'tool', tool: 'wall' }])).toBeUndefined();
  expect(boardForRelation(constraints.filter(c => c.type !== 'tool'))).toBeUndefined();
  expect(check().state.shade).toEqual(initial);
  const view = solverBoard(state, program);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const answer = view.result(result({ status: 'unique', facts: { shade: solved } })).answer!;
  const expected = ids.filter((_, i) => solved[i] === 1 && initial[i] === null);
  expect(new Set(Object.values(answer.surfaces).map(s => s.cellId))).toEqual(new Set(expected));
  state.setActiveLayer('answer');
  ids.forEach((cellId, index) => {
    const given = initial[index];
    if (given === null) {
      expect(state.addSurface({ ...fill, cellId, displayMode: solved[index] === 1 ? 'fill' : 'dot' })).toBeTruthy();
    } else {
      expect(state.addSurface({ ...fill, cellId })).toBe('');
      expect(state.addSurface({ ...fill, cellId, displayMode: 'dot' })).toBe('');
      const conflicting = solved.map((s, i) => i === index ? 1 - given : s);
      expect(() => result({ status: 'unique', facts: { shade: conflicting } })).toThrow();
      const invalid = createEmptyElements();
      invalid.surfaces.ink = { ...fill, cellId, id: 'ink' };
      expect(() => programRequest(program, { ...state, puzzle: { ...state.puzzle, answer: invalid } }, 'check')).toThrow();
    }
  });
  expect(check().state.shade).toEqual(solved);
  roundTrip();
});

it('restores the same filled circle and answer record together when a printed circle is removed', () => {
  const { ids: [cellId], state, store, check, roundTrip } = setup(beads);
  const [circle] = Object.values(state.puzzle.problem.symbols).filter(s => s.cellId === cellId);
  const answerId = state.addSurface({ ...fill, cellId });
  expect(answerId).toBeTruthy();
  state.removeSymbol(circle.id);
  expect(check().state.shade).toEqual([0, 0, 0, null]);
  expect(store.getState().puzzle.answer.surfaces[answerId]).toBeUndefined();
  state.undo();
  expect(store.getState().puzzle.problem.symbols[circle.id]).toEqual(circle);
  expect(store.getState().puzzle.answer.surfaces[answerId].cellId).toBe(cellId);
  expect(check().state.shade![0]).toBe(1);
  state.redo();
  expect(check().state.shade![0]).toBe(0);
  expect(state.addSurface({ ...fill, cellId })).toBe('');
  roundTrip();
});

it('distinguishes black circles, numbered black cells, excluded cells and shadeable numbers', () => {
  expect(setup(caves).check().state.shade).toEqual([null, 1, 1, null]);
  expect(setup(islands).check().state.shade).toEqual([0, 1, 0, 0]);
  expect(setup(signs).check().state.shade).toEqual([0, null, 0, 0]);
  const { check, state, ids, program, roundTrip } = setup(shapes);
  expect(check().state.shade).toEqual([null, null, null, null]);
  for (const cellId of ids) expect(state.addSurface({ ...fill, cellId })).toBeTruthy();
  expect(check().state.shade).toEqual([1, 1, 1, 1]);
  expect(state.addNumber({ ...digit, cellId: ids[0], value: '6' })).toBe('');
  expect(boardForRelation(program.constraints, { ...check().puzzle, cells: [6, null, null, null] })?.sample).toBeUndefined();
  roundTrip();
});

it('preserves an area when changing color, and a black clue when erasing the number', () => {
  const { check, state, ids: [cellId], program, roundTrip } = setup(colors);
  const n = Object.values(state.puzzle.problem.numbers).find(n => n.cellId === cellId)!;
  const white = { ...mark, cellId, symbolType: 'circle' };
  expect(state.addSymbol(white)).toBeTruthy();
  expect(check().puzzle.cells[0]).toBe(2);
  expect(check().state.shade![0]).toBe(0);
  state.undo();
  expect(check().puzzle.cells[0]).toBe('black:2');
  state.removeNumber(n.id);
  expect(check().puzzle.cells[0]).toBe('black');
  expect(state.addNumber({ ...digit, cellId, value: '3' })).toBeTruthy();
  expect(check().puzzle.cells[0]).toBe('black:3');
  expect(check().state.shade![0]).toBe(1);
  roundTrip();
  expect(state.addSymbol({ ...white, symbolType: 'line-d2' })).toBe('');
  for (const value of ['black:0', 'white:2', 'black:?', 'black:5', 'black:02', 'black:2:3'])
    expect(boardForRelation(program.constraints, { ...check().puzzle, cells: [value, null, null, null] })?.sample).toBeUndefined();
});

it('does not confuse outside zero, a question, an empty slot or a weighted sum', () => {
  const snake = setup(snakes);
  expect(snake.check().state.shade).toEqual([1, 1, null, 1]);
  expect(snake.state.setOutsideClue('row', 0, '?', 'right')).toBe(true);
  expect(snake.check().puzzle.outside![2]).toBe('question');
  expect(snake.state.setOutsideClue('row', 0, '3', 'right')).toBe(false);
  expect(snake.state.setOutsideClue('row', 0, '0', 'right')).toBe(true);
  expect(snake.check().puzzle.outside![2]).toBe(0);
  snake.state.undo();
  snake.roundTrip();
  const { state, check, roundTrip } = setup(boxes);
  expect(state.setOutsideClue('col', 0, '3', 'top')).toBe(true);
  expect(state.setOutsideClue('col', 0, '4', 'top')).toBe(false);
  expect(state.setOutsideClue('col', 0, '0', 'bottom')).toBe(false);
  expect(state.setOutsideClue('row', 1, '?')).toBe(false);
  expect(state.setOutsideClue('row', 0, '0')).toBe(true);
  expect(state.setOutsideClue('row', 1, '')).toBe(true);
  expect(check().puzzle.outside).toEqual([3, 2, null, null, null, null, 0, null]);
  roundTrip();
  const tent = setup(trees);
  expect(tent.state.setOutsideClue('row', 0, '?')).toBe(false);
  expect(tent.state.setOutsideClue('row', 0, '1', 'right')).toBe(false);
});

it('requires the printed group size, preserves it in history and rejects a forged count', () => {
  const { program, state, check, roundTrip } = setup(sites);
  expect(state.setRuleCount('clusterSize', 3)).toBe(true);
  expect(check().puzzle.clusterSize).toBe(3);
  state.undo();
  expect(check().puzzle.clusterSize).toBe(1);
  state.redo();
  roundTrip();
  const { clusterSize: omitted, ...sample } = check().puzzle;
  expect(omitted).toBe(3);
  for (const p of [sample, { ...sample, clusterSize: 0 }, { ...sample, clusterSize: 2.5 }])
    expect(boardForRelation(program.constraints, p)?.sample).toBeUndefined();
  expect(setup(sites, false).check().puzzle.clusterSize).toBeGreaterThan(0);
});

it('moves the star without losing either arrow and reverses the whole edit', () => {
  const { place, state, check, roundTrip, program } = setup(guides);
  expect(place(0, 'down')).toBeTruthy();
  expect(check().puzzle.cells).toEqual(['star:down', 'left', 'up', null]);
  expect(place(1, 'star')).toBeTruthy();
  expect(check().puzzle.cells).toEqual(['down', 'star:left', 'up', null]);
  state.undo();
  expect(check().puzzle.cells[0]).toBe('star:down');
  state.redo();
  expect(place(1, 'left')).toBeTruthy();
  expect(check().puzzle.cells[1]).toBe('star');
  expect(place(1, 'question')).toBeTruthy();
  expect(check().puzzle.cells[1]).toBe('star:question');
  roundTrip();
  for (const cells of [['star', 'star:down', null, null], ['left', 'up', null, null], ['star:west', null, null, null]])
    expect(boardForRelation(program.constraints, { ...check().puzzle, cells })?.sample).toBeUndefined();
});

it('keeps the remaining maze endpoint when moving one of a shared pair', () => {
  const { place, state, check, roundTrip, program } = setup(paths);
  expect(place(2, 'start-finish')).toBeTruthy();
  expect(check().puzzle.cells).toEqual([null, 'circle', 'start-finish', null]);
  expect(place(0, 'start')).toBeTruthy();
  expect(check().puzzle.cells).toEqual(['start', 'circle', 'goal', null]);
  state.undo();
  expect(check().puzzle.cells).toEqual([null, 'circle', 'start-finish', null]);
  state.undo();
  expect(check().puzzle.cells).toEqual(['start', 'circle', null, 'goal']);
  roundTrip();
  for (const cells of [['start', 'start-finish', null, null], ['goal', 'goal', 'start', null]])
    expect(boardForRelation(program.constraints, { ...check().puzzle, cells })?.sample).toBeUndefined();
});

it('uses exact cell references, including a moved clue, a colliding vertex and a stale grid-like reference', () => {
  const project = (file: string) => {
    const { store, program } = setup(caves);
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, useTopology, topology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const read = () => programRequest(program, { grid, useTopology, topology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check').state.shade;
    expect(topology?.cells.has('a') && topology.vertices.has('a')).toBe(true);
    const target = { ...mark, cellId: 'a|b', id: 'ring', symbolType: 'circle' };
    for (const more of [{ pointType: 'vertex' as const, cellId: 'a' }, { cellId: 'cell-0-1' }, { rotation: 90 },
      { directionAngles: [0] }, { cellId: 'a|b ' }]) {
      problem.symbols.ring = { ...target, ...more };
      expect(read).toThrow();
    }
    // The coordinate-looking key actually belongs to the second cell here.
    problem.symbols.ring = { ...target, cellId: 'cell-0-0' };
    expect(read()).toEqual([null, 1, null, null]);
    problem.symbols.ring = target;
    problem.symbols.extra = { ...target, id: 'extra' };
    expect(read).toThrow();
    delete problem.symbols.extra;
    return read();
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toEqual([1, null, null, null]);
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'))).toEqual([null, null, 1, null]);
});
