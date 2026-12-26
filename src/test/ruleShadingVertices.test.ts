import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/vertex-counts.json';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { boardPlan } from '../rule-kit/boardPlan';
import { vertexRows } from '../rule-kit/vertexClues';
import { createEmptyElements } from '../store/slices/elements/state';
import { resolveVertexClue, resolveVertex } from '../utils/pointResolver';
import { readVertexSymbol, vertexSymbol, vertexClues } from '../utils/vertexClueSymbols';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const [rim] = readRuleRuntime(checker, puzzleKitHost).programs;
const { constraints } = program;
const example = () => createProgramSession(program, 'Renamed', true).store;

it('derives tools from the complete set, checks vertex clues and keeps zero counts', () => {
  for (const clue of vertexClues) expect(readVertexSymbol(vertexSymbol(clue))).toBe(clue);
  expect(boardPlan(constraints.filter(c => c.type !== 'rule'))).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'tool', tool: 'vertex-white' }])).toBeUndefined();
  expect(boardPlan(rim.constraints.filter(c => c.type !== 'rule' || c.rule.type !== 'outsideShadeCount'))).toBeUndefined();
  const counts = fixture.records[0].boardSample;
  expect(boardPlan([...constraints].reverse(), counts)?.sample).toEqual(counts);
  for (const clue of [-1, 5, '1', 'checker', 0.5]) {
    expect(boardPlan(constraints, { ...counts, vertexClues: [clue, ...counts.vertexClues.slice(1)] })?.sample).toBeUndefined();
  }
  const sample = checker.records[0].boardSample;
  for (const change of [
    { vertexClues: sample.vertexClues.slice(1) }, { vertexClues: ['checker', ...sample.vertexClues.slice(1)] },
    { outside: sample.outside.slice(1) }, { outside: [4, ...sample.outside.slice(1)] },
    { outside: sample.outside.map((v, i) => i === 3 ? 0 : v) },
  ]) expect(boardPlan(rim.constraints, { ...sample, ...change })?.sample).toBeUndefined();
  const state = createProgramSession(rim, 'Rim counts', true).store.getState();
  expect(programRequest(rim.constraints, state, 'check').puzzle).toEqual(sample);
});

it('edits top and left counts separately on a rectangular board and supports undo and redo', () => {
  const store = createProgramSession(rim, 'Rim counts').store;
  store.getState().newPuzzle({ rows: 2, cols: 4, gridType: 'square' });
  expect(store.getState().setOutsideClue('row', 1, '4')).toBe(false);
  store.getState().setActiveLayer('problem');
  const state = store.getState();
  const outside = () => programRequest(rim.constraints, store.getState(), 'check').puzzle.outside;
  expect(state.setOutsideClue('row', 1, '4')).toBe(true);
  expect(state.setOutsideClue('col', 2, '０')).toBe(true);
  expect(outside()).toEqual([null, null, 0, null, null, null, null, null, null, null, null, 4]);
  for (const text of ['3', '1,1', '2?', '-1']) expect(state.setOutsideClue('col', 2, text)).toBe(false);
  expect(state.setOutsideClue('col', 2, '')).toBe(true);
  expect(outside()?.[2]).toBeNull();
  state.undo();
  expect(outside()?.[2]).toBe(0);
  state.redo();
  expect(outside()?.[2]).toBeNull();
  state.setActiveLayer('answer');
  expect(state.setOutsideClue('col', 2, '1')).toBe(false);
});

it('snaps to the portion outside the frame only for a vertex clue, respecting mode and ties', () => {
  const { grid, topology, useTopology } = example().getState();
  const p = { x: grid.outerPadding - 3, y: grid.outerPadding - 2 };
  for (const ctx of [{ grid, topology, useTopology }, { grid, topology: null, useTopology: false }]) {
    expect(resolveVertex(p, ctx)).toBeNull();
    expect(resolveVertexClue(p, ctx)?.id).toBe(vertexRows(grid, ctx)[0][0]);
    expect(resolveVertexClue({ ...p, x: p.x - grid.cellSize }, ctx)).toBeNull();
  }
  expect(resolveVertexClue(p, { grid, topology: null, useTopology: true })).toBeNull();
  const ambiguous = { ...topology!, vertices: new Map(topology!.vertices) };
  const key = vertexRows(grid, { topology, useTopology })[0][0];
  ambiguous.vertices.set('copy', { ...ambiguous.vertices.get(key)!, id: 'copy' });
  expect(resolveVertexClue(p, { grid, topology: ambiguous, useTopology: true })).toBeNull();
});

it('picks a relocated clue vertex only by its current position, rejecting an invalid map before a hit', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology } = store.getState();
  const ctx = { grid, topology, useTopology: true };
  const v = topology!.vertices.get('a|b')!;
  const old = { ...v.position };
  expect(resolveVertexClue(old, ctx)?.id).toBe(v.id);
  const moved = { x: old.x - 2 * grid.cellSize, y: old.y };
  v.position = moved;
  expect(resolveVertexClue(old, ctx)).toBeNull();
  expect(resolveVertexClue(moved, ctx)?.id).toBe(v.id);
  topology!.vertices.set(v.id, { ...v, id: 'missing' });
  expect(resolveVertexClue(moved, ctx)).toBeNull();
});

it('uses the live vertex rather than a same-key cell or edge, and refuses duplicate or unknown marks', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const problem = createEmptyElements();
  const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
  const read = () => programRequest(constraints, state, 'check').puzzle.vertexClues;
  const mark = { id: 'given', cellId: 'a|b', pointType: 'vertex', layer: 'problem', size: 'large',
    symbolType: vertexSymbol(0), color: '#000', rotation: 0 } as const;
  problem.symbols.given = mark;
  expect(read()).toEqual([0, null, null, null, null, null, null, null, null]);
  for (const patch of [{ cellId: 'a|b ' }, { cellId: 'vertex-1-1' }, { pointType: 'cell' as const },
    { pointType: 'edge' as const }, { symbolType: vertexSymbol('black') }]) {
    problem.symbols.given = { ...mark, ...patch };
    expect(read).toThrow();
  }
  problem.symbols.given = mark;
  problem.symbols.other = { ...mark, id: 'other' };
  expect(read).toThrow();
});
