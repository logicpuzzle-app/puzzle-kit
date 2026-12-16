import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { gridSlots } from '../utils/gridReferences';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [unrelated] = readRuleRuntime(checker, puzzleKitHost).programs;
const rules = (operator = 'straight-segments', contacts = false): Constraint[] => [
  { type: 'rule', rule: { type: 'annotation', operator } },
  { type: 'action', action: 'cellLine' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'line' },
  { type: 'rule', rule: contacts ? { type: 'readClue', operator: 'loop-contacts' } : { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const sheet = { topo: 'square', m: 'shade,line', h: 2, w: 3, size: 2, params: [], clues: [[2, [1]]], items: [] };
function example(constraints = rules()) {
  const sample = ringSample(sheet, boardPlan(constraints)!);
  const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
  return createProgramSession(program, 'Unrelated title', true);
}

it('requires both actions and the matching reading, annotation and wire mode', () => {
  const cs = rules().reverse();
  const plan = boardPlan(cs)!;
  expect(plan).toMatchObject({ ring: 'runs', answer: 'path', path: 'line', cellOrder: 'cell', shade: true });
  expect(example(cs).controls.choices.map(c => c.action)).toEqual(['shade', 'shade', 'cellLine']);
  expect(boardPlan(rules('single-cycle', true))).toMatchObject({ ring: 'digits', cellOrder: 'cell' });
  expect(boardPlan(rules('wall-tour'))?.ring).toBe('runs');
  for (const entry of cs) expect(boardPlan(cs.filter(c => c !== entry))).toBeUndefined();
  for (const invalid of [rules('unknown'), rules('single-cycle'), rules('wall-tour', true),
    rules('straight-segments', true), [...cs, cs.at(-1)!], [...cs, { type: 'tool', tool: 'tapa:edge' } as const],
    cs.filter(c => c.type !== 'action' || c.action !== 'cellLine').filter(c => c.type !== 'output' || c.layer !== 'line'),
    cs.map(c => c.type === 'action' && c.action === 'cellLine' ? { ...c, action: 'cellLoop' } : c)]) {
    expect(boardPlan(invalid)).toBeUndefined();
  }
  expect(() => ringSample({ ...sheet, m: 'shade' }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, items: [{ k: 'edge', c: [0, 1], v: 1 }] }, plan)).toThrow();
  const request = programRequest(cs, example(cs).store.getState(), 'judge');
  expect(ringProblem(cs, request.puzzle)).toEqual(sheet);
});

it('projects each right and down neighbour in cell order on a non-square board with margins', () => {
  const grid = { ...example().store.getState().grid, marginTop: 2, marginLeft: 1, marginRight: 2 };
  const { cell } = gridSlots(grid);
  const problem = createEmptyElements();
  const view = prepareRuleBoard(rules(), grid, problem);
  const points = [[0, 0, 0, 1], [0, 0, 1, 0], [0, 1, 0, 2], [0, 1, 1, 1], [0, 2, 1, 2],
    [1, 0, 1, 1], [1, 1, 1, 2]];
  for (const [slot, [r, c, y, x]] of points.entries()) {
    const facts = { line: points.map((_, i) => i === slot ? 1 : null), shade: Array(6).fill(null) };
    const answer = view.result({ status: 'multiple', facts }).partialAnswer!;
    expect(Object.values(answer.lines)).toMatchObject([{ from: cell(r, c), to: cell(y, x), fromType: 'cell', toType: 'cell' }]);
    const state = { grid, currentSchemaId: null, useTopology: false, topology: null, puzzle: { problem, answer } };
    expect(programRequest(rules(), state, 'check').state).toEqual(facts);
    expect(programRequest(rules(), state, 'judge').state).toEqual({
      line: facts.line.map(v => v ?? 0), shade: Array(6).fill(0),
    });
  }
  const shade = Array(6).fill(0);
  for (const line of [Array(6).fill(1), Array(7).fill(2), Array(8).fill(0)]) {
    expect(() => view.result({ status: 'unique', facts: { shade, line } })).toThrow();
  }
});

it('uses current cell incidence even for colliding IDs, reverse strokes and IDs that resemble coordinates', () => {
  const { store } = example();
  function read(file: string, from: string, to: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const answer = createEmptyElements();
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem: createEmptyElements(), answer } };
    answer.lines.s = { id: 's', layer: 'answer', lineTarget: 'cell', fromType: 'cell', toType: 'cell', from, to,
      color: '#1155aa', thickness: 'normal', style: 'solid' };
    return programRequest(rules(), state, 'judge').state;
  }
  const source = JSON.stringify(opaque);
  const renamed = source.replaceAll('"A"', '"movable"');
  const moved = renamed.replaceAll('"movable"', '"other"').replaceAll('"cell-0-0"', '"movable"');
  expect(read(source, 'a|b', 'A')).toMatchObject({ line: [0, 1, 0, 0] });
  expect(read(renamed, 'movable', 'a|b')).toMatchObject({ line: [0, 1, 0, 0] });
  expect(read(moved, 'a|b', 'movable')).toMatchObject({ line: [1, 0, 0, 0] });
  expect(read(source, 'a', 'cell-0-0')).toMatchObject({ line: [0, 0, 1, 0] });
  expect(() => read(source, 'a|b', 'cell-0-1')).toThrow();
  expect(() => read(source, 'a|b', 'a')).toThrow();
});

it('keeps a measured segment when adding a number but removes a tour through a new white clue', () => {
  for (const [op, permits] of [['straight-segments', true], ['wall-tour', false], ['single-cycle', false]] as const) {
    const { store } = example(rules(op, op === 'single-cycle'));
    const state = store.getState();
    const [[a, b, numbered]] = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!.rows;
    const stroke = (from: string, to: string) => state.addLine({ layer: 'answer', lineTarget: 'cell', fromType: 'cell',
      toType: 'cell', from, to, color: '#1155aa', thickness: 'normal', style: 'solid' });
    const line = stroke(a, b);
    expect(line).toBeTruthy();
    expect(state.setRingClue(a, '0')).toBe(true);
    const lines = () => store.getState().puzzle.answer.lines;
    expect(!!lines()[line]).toBe(permits);
    state.undo();
    expect(lines()[line]).toBeDefined();
    state.redo();
    expect(!!lines()[line]).toBe(permits);
    expect(!!stroke(numbered, b)).toBe(permits);
    expect(!!state.addSurface({ cellId: numbered, layer: 'answer', color: '#000000' })).toBe(false);
  }
});
