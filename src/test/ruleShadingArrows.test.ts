import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/arrow-area.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { puzzleKitHost } from '../rule-kit/host';
import { shadingRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { shadingPlan } from '../rule-kit/shadingPlan';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import { lattice } from '../constraints/helpers/lattice';
import { areaArrowKey, readAreaArrow } from '../rule-kit/areaArrow';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const sample = fixture.records[0].boardSample;
const example = () => createProgramSession(program, 'A custom label', true).store;

it('compiles the tool with the room condition and validates the area field as a complete token', () => {
  expect(shadingPlan([...constraints].reverse(), sample)).toMatchObject({ areaArrow: true, sample });
  for (const key of ['region', 'clone-arrow']) {
    expect(shadingPlan(constraints.filter(c => c.type !== 'tool' || c.tool !== key))).toBeUndefined();
  }
  expect(shadingPlan([...constraints, { type: 'tool', tool: 'number' }])).toBeUndefined();
  expect(shadingPlan(constraints.map(c => c.type === 'rule'
    ? { ...c, rule: { type: 'region', check: 'uniform' } } : c))).toBeUndefined();
  for (const bad of [1, 'up', 'none', 'up:', 'left:-1', 'left:00', 'right: 1', 'down:4096',
    'diagonal:?', 'left:1:', '0:1', 'up:0.5', '?']) {
    expect(shadingPlan(constraints, { ...sample, cells: [bad, ...sample.cells.slice(1)] })?.sample).toBeUndefined();
  }
  for (const dir of ['none', 'up', 'right', 'down', 'left']) for (const size of ['0', '1', '4095', '?']) {
    const token = dir + ':' + size;
    expect(areaArrowKey(readAreaArrow(token)!)).toBe(token);
  }
});

it('round trips all directions and question marks using native save and a new board', () => {
  const data = { ...sample, cells: ['none:?', 'up:1', 'right:?', 'down:2', 'left:3', null, null, null, null] };
  const state = createProgramSession({ ...program, board: shadingPlan(constraints, data) }, 'Name', true).store.getState();
  expect(state.canUndo()).toBe(false);
  expect(shadingRequest(constraints, state, 'check').puzzle).toEqual(data);
  expect(Object.values(state.puzzle.problem.numbers).map(n => n.direction).sort()).toEqual([0, 1, 2, 3, 4]);
  const copy = example();
  expect(copy.getState().importPuzzle(state.exportPuzzle())).toBe(true);
  expect(shadingRequest(constraints, copy.getState(), 'judge').puzzle).toEqual(data);
});

it('locks clue cells and restores an obscured answer when a new clue is undone', () => {
  const store = example();
  const start = store.getState();
  const b = lattice({ ...start, referenceMode: start.useTopology ? 'topology' : 'grid' })!;
  const cellId = b.cell(0, 1)!.id;
  const mark = { layer: 'answer', cellId, color: '#000000' } as const;
  start.setActiveLayer('answer');
  expect(start.addSurface({ ...mark, cellId: b.cell(1, 1)!.id })).toBe('');
  expect(start.addSurface(mark)).toBeTruthy();
  start.setActiveLayer('problem');
  const view = solverBoard(store.getState());
  const read = () => shadingRequest(constraints, store.getState(), 'check');
  start.addNumber({ cellId, value: '?', direction: 0, position: 'center', color: '#000', layer: 'problem', size: 'large' });
  expect(view.matches(store.getState())).toBe(false);
  expect(read().puzzle.cells[1]).toBe('none:?');
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
  start.undo();
  expect(read().state.shade[1]).toBe(1);
  expect(read().puzzle).toEqual(sample);
  start.redo();
  expect(read().puzzle.cells[1]).toBe('none:?');
});

it('projects an arrow to the actual cell and rejects duplicate, missing or angled clues', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements();
  const source = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
  const read = () => shadingRequest(constraints, source, 'check').puzzle.cells;
  const mark = { id: 'clue', cellId: 'cell-0-0', direction: 3, value: '?', layer: 'problem',
    size: 'large', position: 'center', color: '#000' } as const;
  problem.numbers.clue = mark;
  expect(read()).toEqual([null, 'left:?', null, null]);
  problem.numbers.copy = { ...mark, id: 'other' };
  expect(read).toThrow();
  delete problem.numbers.copy;
  for (const change of [{ cellId: 'cell-1-1' }, { angle: 90 }, { direction: undefined },
    { position: 'corner' as const }, { value: '4096' }, { value: '-2' }]) {
    problem.numbers.clue = { ...mark, ...change };
    expect(read).toThrow();
  }
});
