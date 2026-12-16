import { expect, it } from 'vitest';
import example from '../../e2e/fixtures/rectangle-sides.json';
import neighbors from '../../e2e/fixtures/cell-visits.json';
import islands from '../../e2e/fixtures/loop-areas.json';
import shadeAndLoop from '../../e2e/fixtures/shade-and-loop.json';
import turns from '../../e2e/fixtures/vertex-turns.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { boardPlan } from '../rule-kit/boardPlan';
import { elementConstraints } from '../rule-kit/catalog';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import type { LineElement } from '../types';
import { gridSlots } from '../utils/gridReferences';

const [program] = readRuleRuntime(example, puzzleKitHost).programs;
const { constraints } = program;
const sample = example.records[0].boardSample;
const make = () => createProgramSession(program, 'Unrelated name', true);
const stroke: LineElement = {
  id: 'answer', layer: 'answer', from: 'a', to: 'c', fromType: 'vertex', toType: 'vertex',
  edgeId: 'border / 1', lineTarget: 'edge', style: 'solid', thickness: 'normal', color: '#1155aa',
};

function sharedKeys() {
  const { store } = make();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements(), answer = createEmptyElements();
  return { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
}

it('picks borders by the rectangle measure and input tools, independent of constraint order', () => {
  const plan = boardPlan([...constraints].reverse(), sample);
  expect(plan).toMatchObject({ answer: 'path', path: 'border', numeric: { min: 0, max: 4 }, sample });
  for (const n of [0, 4, 'question']) {
    expect(boardPlan(constraints, { ...sample, cells: [n, null, null, null] })?.sample).toBeDefined();
  }
  for (const n of [5, -1, 2.5, 'circle']) {
    expect(boardPlan(constraints, { ...sample, cells: [n, null, null, null] })?.sample).toBeUndefined();
  }
  expect(boardPlan(constraints.map(c => c.type === 'output' ? { ...c, layer: 'vertexLine' } : c))).toBeUndefined();
  expect(boardPlan(constraints.map(c => c.type === 'rule' ? { ...c, rule: { type: 'rectangleClue', measure: 'area' } } : c))).toBeUndefined();
  const area = constraints.filter(c => c.type === 'action' || c.type === 'output');
  expect(boardPlan([...area, { type: 'tool', tool: 'number' },
    { type: 'rule', rule: { type: 'rectangleClue', measure: 'area' } }])).toMatchObject({ path: 'border', number: 'number' });
  const { store, controls } = make();
  expect(controls.choices.map(choice => choice.kind)).toEqual(['edge']);
  const { savedNormalToolSettings, workspaceBorders } = store.getState();
  expect(savedNormalToolSettings.answer.tool).toBe('edge-normal');
  expect(savedNormalToolSettings.problem.tool).toBe('number-normal');
  expect(workspaceBorders?.answer).toBe('interior');
  expect(workspaceBorders?.problem).toBeFalsy();
});

it('uses actual incidences for opposite directions, long dividers and colliding point IDs', () => {
  const state = sharedKeys();
  const line = { ...stroke };
  state.puzzle.answer.lines.answer = line;
  const check = () => programRequest(constraints, state, 'check').state;
  expect(state.topology?.cells.has('a') && state.topology.vertices.has('a')).toBe(true);
  expect(check()).toEqual({ border: [1, null, null, null] });
  expect(programRequest(constraints, state, 'judge').state).toEqual({ border: [1, 0, 0, 0] });
  Object.assign(line, { from: 'c', to: 'a' });
  expect(check()).toEqual({ border: [1, null, null, null] });
  Object.assign(line, { to: 'v/6', edgeId: undefined });
  expect(check()).toEqual({ border: [1, 1, null, null] });
  state.puzzle.answer.lines.other = { ...stroke, id: 'other' };
  expect(check).toThrow();
  delete state.puzzle.answer.lines.other;
  Object.assign(line, { from: 'b|c', to: 'vertex-99-99' });
  expect(check()).toEqual({ border: [null, null, 1, 1] });
});

it('rejects the outer frame, missing or inconsistent references and non-answer marks', () => {
  const state = sharedKeys();
  const check = () => programRequest(constraints, state, 'judge');
  for (const change of [
    { edgeId: 'a|b', from: 'a|b', to: 'c' }, { edgeId: 'border / 7' }, { edgeId: 'absent' },
    { from: 'a ' }, { to: 'c ' }, { from: undefined }, { toType: 'cell' }, { fromType: undefined },
    { lineTarget: 'cell' }, { directed: 'endpoint' }, { isFree: true }, { boundaryClue: 'tile-seam' },
    { from: 'c', edgeId: undefined }, { layer: 'problem' },
  ] satisfies Partial<LineElement>[]) {
    state.puzzle.answer.lines.answer = { ...stroke, ...change };
    expect(check, JSON.stringify(change)).toThrow();
  }
  state.puzzle.answer.lines.answer = { ...stroke };
  expect(() => programRequest(constraints, { ...state, topology: null }, 'check')).toThrow();
  state.puzzle.answer.surfaces.fill = { layer: 'answer', color: '#000', cellId: 'a', id: 'fill' };
  expect(check).toThrow();
});

it('maps the same solver slots back to the active board, preserving clue and answer separation', () => {
  for (const state of [sharedKeys(), make().store.getState()]) {
    const view = solverBoard(state);
    const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
    for (const border of [[1, 1, 0, 0], [0, 1, 1, 0]]) {
      const answer = view.result(result({ status: 'unique', facts: { border } })).answer!;
      expect(Object.values(answer.lines)).toHaveLength(2);
      expect(programRequest(constraints, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state)
        .toEqual({ border });
    }
  }
});

const [loop] = readRuleRuntime(turns, puzzleKitHost).programs;

it('takes vertex count clues only for vertex loops and keeps the frame in the answer layer', () => {
  for (const type of ['sideCount', 'turnCount']) {
    const cs = loop.constraints.map(c => c.type === 'rule' ? { ...c, rule: { type } } : c).reverse();
    expect(boardPlan(cs)).toMatchObject({ path: 'vertexLine', numeric: { min: 0, max: 4 } });
    expect(boardPlan(cs.map(c => c.type === 'action' ? { ...c, action: 'cellLoop' } : c))).toBeUndefined();
    expect(boardPlan(cs.map(c => c.type === 'output' ? { ...c, layer: 'border' } : c))).toBeUndefined();
    expect(boardPlan(cs.map(c => c.type === 'tool' ? { ...c, tool: 'number' } : c))).toBeUndefined();
  }
  const { store, controls } = createProgramSession(loop, 'Copy', true);
  expect(controls.choices.map(c => c.label)).toEqual(['ruleDb.layer.vertexLine']);
  expect(store.getState().workspaceBorders).toEqual({ problem: undefined, answer: 'all' });
});

it('uses the ordered vertex slots on both the example and a board with renamed and colliding keys', () => {
  const vertexLine = [1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 1];
  for (const state of [sharedKeys(), createProgramSession(loop, 'Copy', true).store.getState()]) {
    const view = solverBoard(state);
    const { result } = prepareRuleBoard(loop.constraints, view.grid, view.problem);
    const answer = view.result(result({ status: 'unique', facts: { vertexLine } })).answer!;
    expect(Object.values(answer.lines)).toHaveLength(8);
    const source = { ...state, puzzle: { ...state.puzzle, answer } };
    expect(programRequest(loop.constraints, source, 'judge').state).toEqual({ vertexLine });
    expect(programRequest(loop.constraints, source, 'check').state).toEqual({ vertexLine: vertexLine.map(n => n || null) });
    expect(() => programRequest(constraints, source, 'judge')).toThrow();
  }
  const state = sharedKeys();
  const edge: LineElement = { ...stroke, from: 'a|b', to: 'c', edgeId: 'a|b' };
  state.puzzle.answer.lines.answer = edge;
  const check = () => programRequest(loop.constraints, state, 'judge').state;
  expect(check()).toEqual({ vertexLine: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  for (const change of [{ edgeId: 'border / 1' }, { fromType: 'cell' }, { from: 'a|b ' }, { to: 'A' }] satisfies Partial<LineElement>[]) {
    state.puzzle.answer.lines.answer = { ...edge, ...change };
    expect(check).toThrow();
  }
});

const [visits] = readRuleRuntime(neighbors, puzzleKitHost).programs;
const [areas] = readRuleRuntime(islands, puzzleKitHost).programs;

it('matches the counted neighborhood and clue domain to the cell loop, independent of order', () => {
  const cs = visits.constraints;
  const example = neighbors.records[0].boardSample;
  const plan = boardPlan([...cs].reverse(), example);
  expect(plan).toMatchObject({ path: 'line', numeric: { min: 0, max: 8 }, fixed: ['unused'], sample: example });
  const sides = cs.map(c => c.type === 'rule' && c.rule.type === 'visitCount'
    ? { ...c, rule: { ...c.rule, neighbors: 'orthogonal' } } : c);
  expect(boardPlan(sides)).toBeUndefined();
  expect(boardPlan(sides.map(c => c.type === 'tool' && c.tool === 'neighbor-count'
    ? { ...c, tool: 'side-count' } : c))?.numeric).toMatchObject({ min: 0, max: 4 });
  expect(boardPlan(cs.map(c => c.type === 'output' ? { ...c, layer: 'vertexLine' } : c))).toBeUndefined();
  expect(boardPlan(cs.filter(c => c.type !== 'rule' || c.rule.type !== 'visit'))).toBeUndefined();
  expect(boardPlan(cs.filter(c => c.type !== 'tool' || c.tool !== 'unused'), example)?.sample).toBeUndefined();
  for (const [program, sample] of [[visits, example], [areas, islands.records[0].boardSample]] as const) {
    const { controls, store } = createProgramSession(program, 'Renamed', true);
    expect(controls.choices.map(c => c.kind)).toEqual(['line']);
    const state = store.getState();
    const request = programRequest(program.constraints, state, 'check');
    expect(request.puzzle.cells).toEqual(sample.cells);
    expect(request.state).toEqual({ line: Array(7).fill(null) });
    const symbol = Object.values(state.puzzle.problem.symbols)[0];
    expect(symbol).toMatchObject({ pointType: 'cell', symbolType: 'line-d2' });
    const { grid, problem } = solverBoard(state);
    const result = prepareRuleBoard(program.constraints, grid, problem).result;
    const line = [1, 0, 1, 0, 1, 1, 0];
    const answer = solverBoard(state).result(result({ status: 'unique', facts: { line } })).answer!;
    expect(programRequest(program.constraints, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state).toEqual({ line });
    symbol.pointType = 'vertex';
    expect(() => programRequest(program.constraints, state, 'check')).toThrow();
  }
});

it('checks a cell path with a colliding vertex key and rejects bad incidence, direction or weight', () => {
  const state = sharedKeys();
  const path: LineElement = { ...stroke, from: 'a|b', to: 'cell-0-0', fromType: 'cell', toType: 'cell', lineTarget: 'cell' };
  const { lines } = state.puzzle.answer;
  lines.answer = path;
  const submit = () => programRequest(visits.constraints, state, 'judge').state;
  expect(submit()).toEqual({ line: [1, 0, 0, 0] });
  for (const change of [
    { lineTarget: 'edge' }, { fromType: 'vertex' }, { toType: undefined }, { to: 'cell-0-1', edgeId: undefined },
    { edgeId: 'a|b' }, { from: 'A', edgeId: undefined }, { from: 'a|b ', edgeId: undefined },
    { style: 'double' }, { isFree: true }, { layer: 'problem' }, { directed: 'endpoint' },
  ] satisfies Partial<LineElement>[]) {
    lines.answer = { ...path, ...change };
    expect(submit, JSON.stringify(change)).toThrow();
  }
  lines.answer = path;
  lines.reverse = { ...path, id: 'reverse', from: path.to, to: path.from };
  expect(submit).toThrow();
});

const [combined] = readRuleRuntime(shadeAndLoop, puzzleKitHost).programs;

it('composes a cell loop and shading by layer, actions and visit conditions', () => {
  const cs = combined.constraints;
  const sample = shadeAndLoop.records[0].boardSample;
  expect(boardPlan([...cs].reverse(), sample)).toMatchObject({
    answer: 'path', path: 'line', shade: true, numeric: { min: 0, max: 4 }, fixed: ['unused'], sample,
  });
  const { controls } = createProgramSession(combined, 'Copy', true);
  expect(controls.choices.map(c => [c.action, c.kind])).toEqual([['shade', 'shade'], ['shade', 'dot'], ['cellLoop', 'line']]);
  for (const layer of ['shade', 'line']) {
    expect(boardPlan(cs.filter(c => c.type !== 'output' || c.layer !== layer))).toBeUndefined();
  }
  for (const action of ['shade', 'cellLoop']) {
    expect(boardPlan(cs.filter(c => c.type !== 'action' || c.action !== action))).toBeUndefined();
  }
  expect(boardPlan(cs.map(c => c.type === 'rule' && c.rule.type === 'visit' ?
    { ...c, rule: { ...c.rule, cells: 'avoidClues' } } : c))).toBeUndefined();
  expect(boardPlan(cs.map(c => c.type === 'tool' && c.tool === 'side-count' ?
    { ...c, tool: 'neighbor-count' } : c))).toBeUndefined();
  expect(boardPlan([...cs, { type: 'rule', rule: { type: 'turnCount' } }])).toBeUndefined();
});

it('projects both answer layers on one board without losing a white mark or a colliding ID', () => {
  const state = sharedKeys();
  const { answer } = state.puzzle;
  const submit = (op: 'check' | 'judge') => programRequest(combined.constraints, state, op).state;
  answer.lines.segment = { ...stroke, id: 'segment', from: 'a|b', to: 'cell-0-0', fromType: 'cell', toType: 'cell', lineTarget: 'cell' };
  answer.surfaces.black = { layer: 'answer', color: '#000', cellId: 'a', id: 'black' };
  answer.surfaces.dot = { layer: 'answer', color: '#cfcfcf', cellId: 'A', id: 'dot', displayMode: 'dot' };
  expect(submit('check')).toEqual({ line: [1, null, null, null], shade: [null, null, 0, 1] });
  expect(submit('judge')).toEqual({ line: [1, 0, 0, 0], shade: [0, 0, 0, 1] });
  answer.lines.segment.fromType = 'vertex';
  expect(() => submit('judge')).toThrow();
  answer.lines.segment.fromType = 'cell';
  answer.surfaces.black.cellId = 'cell-0-1';
  expect(() => submit('judge')).toThrow();
});

// A non-square board separates the two external orders. Check the physical
// endpoints as well as the round trip so two inverse mistakes cannot cancel.
it('restores the last vertical slot of each layer on a board with asymmetric margins', () => {
  const grid = { ...make().store.getState().grid, rows: 2, cols: 3, marginTop: 2, marginLeft: 1, marginBottom: 1 };
  const { cell, edge, vertex } = gridSlots(grid);
  const problem = createEmptyElements();
  for (const [cs, layer, size, from, to, edgeId] of [
    [visits.constraints, 'line', 7, cell(0, 2), cell(1, 2), edge('h', 3, 3)],
    [constraints, 'border', 7, vertex(3, 3), vertex(3, 4), edge('h', 3, 3)],
    [loop.constraints, 'vertexLine', 17, vertex(3, 4), vertex(4, 4), edge('v', 3, 4)],
  ] as const) {
    const view = prepareRuleBoard(cs, grid, problem);
    const values = [...Array(size - 1).fill(null), 1];
    const facts = { [layer]: values };
    const answer = view.result({ status: 'multiple', facts }).partialAnswer!;
    const kind = layer === 'line' ? 'cell' : 'vertex';
    expect(Object.values(answer.lines)).toMatchObject([{ from, to, fromType: kind, toType: kind, edgeId }]);
    const state = { grid, currentSchemaId: null, useTopology: false, topology: null, puzzle: { problem, answer } };
    expect(programRequest(cs, state, 'check').state).toEqual(facts);
    expect(programRequest(cs, state, 'judge').state).toEqual({ [layer]: values.map(n => n ?? 0) });
    expect(() => view.result({ status: 'unique', facts })).toThrow();
    expect(() => view.result({ status: 'multiple', facts: { [layer]: values.slice(1) } })).toThrow();
  }
});

it('draws all segments of a double bridge from a single fact and no segment for a given divider', () => {
  const grid = { ...make().store.getState().grid, rows: 2, cols: 3 };
  const { cell, vertex, edge } = gridSlots(grid);
  const islands = createEmptyElements();
  for (const [id, col] of [['start', 0], ['end', 2]] as const) {
    islands.numbers[id] = { id, cellId: cell(0, col), value: '2', position: 'center', layer: 'problem',
      color: '#000000', size: 'large' };
  }
  const bridge = prepareRuleBoard([
    { type: 'tool', tool: 'bridge-count' }, { type: 'output', layer: 'line' },
  ], grid, islands);
  const result = bridge.result({ status: 'unique', facts: { line: [2] } });
  expect(Object.values(result.answer!.lines)).toMatchObject([
    { from: cell(0, 0), to: cell(0, 1), edgeId: edge('v', 0, 1), style: 'double', lineTarget: 'cell' },
    { from: cell(0, 1), to: cell(0, 2), edgeId: edge('v', 0, 2), style: 'double', lineTarget: 'cell' },
  ]);
  expect(() => bridge.result({ status: 'unique', facts: { line: [2, 2] } })).toThrow();

  const rooms = createEmptyElements();
  rooms.lines.given = { ...stroke, id: 'given', layer: 'problem', edgeId: edge('v', 0, 1),
    from: vertex(0, 1), to: vertex(1, 1) };
  const partition = prepareRuleBoard([
    { type: 'tool', tool: 'region' }, { type: 'output', layer: 'border' },
  ], grid, rooms);
  expect(partition.request.puzzle.borders).toEqual([1, 0, 0, 0, 0, 0, 0]);
  const solved = partition.result({ status: 'unique', facts: { border: [1, 1, 0, 0, 0, 0, 0] } });
  expect(Object.values(solved.answer!.lines)).toMatchObject([{ edgeId: edge('v', 0, 2), lineTarget: 'edge' }]);
});

it('binds each documented action to the same controls, endpoint kind and solver layer after reordering', () => {
  for (const [entry, action, layer, point, edges] of [
    [program, 'rectangles', 'border', 'vertex', 'interior'],
    [loop, 'vertexLoop', 'vertexLine', 'vertex', 'all'],
    [visits, 'cellLoop', 'line', 'cell', undefined],
    [combined, 'cellLoop', 'line', 'cell', undefined],
  ] as const) {
    const generated = elementConstraints(entry.doc.elements);
    const shuffled = [
      ...generated.filter(c => c.type === 'output').reverse(),
      ...generated.filter(c => c.type !== 'output'),
    ];
    const board = boardPlan(shuffled, entry.board!.sample);
    expect(board).toMatchObject({ path: layer, answer: 'path' });
    const { controls, store } = createProgramSession({ ...entry, constraints: shuffled, board }, 'Same name', true);
    expect(controls.choices.find(choice => choice.action === action)).toMatchObject({
      kind: point === 'cell' ? 'line' : 'edge', settings: { lineGridPoints: [point] },
    });
    const state = store.getState();
    expect(state.workspaceBorders?.answer).toBe(edges);
    const view = solverBoard(state);
    const { request, result } = prepareRuleBoard(shuffled, view.grid, view.problem);
    const check = programRequest(shuffled, state, 'check');
    expect(check.puzzle).toEqual(request.puzzle);
    const blank = check.state as Record<string, unknown[]>;
    expect(blank[layer].every(n => n === null)).toBe(true);
    const facts = { ...blank, [layer]: blank[layer].map((_, i) => i === 0 ? 1 : null) };
    const answer = view.result(result({ status: 'multiple', facts })).partialAnswer!;
    expect(Object.values(answer.lines)).toMatchObject([{ fromType: point, toType: point }]);
    expect(programRequest(shuffled, { ...state, puzzle: { ...state.puzzle, answer } }, 'check').state).toEqual(facts);
  }
});

it('does not substitute a different operation that writes to the same layer', () => {
  const substitute = (action: string) => combined.constraints.map(c =>
    c.type === 'action' && c.action === 'cellLoop' ? { ...c, action } : c);
  for (const alias of ['cellLine', 'shade', 'vertexLoop', 'unknown', 'toString']) {
    expect(boardPlan(substitute(alias)), alias).toBeUndefined();
  }
  const duplicate = combined.constraints.map(c =>
    c.type === 'output' ? { ...c, layer: 'line' as const } : c);
  expect(boardPlan(duplicate)).toBeUndefined();
  expect(boardPlan(combined.constraints.map(c => c.type === 'action' && c.action === 'shade'
    ? { ...c, action: 'lamp' } : c))).toBeUndefined();
  expect(() => elementConstraints([{ group: 'actions', value: 'unknown' }])).toThrow();
});
