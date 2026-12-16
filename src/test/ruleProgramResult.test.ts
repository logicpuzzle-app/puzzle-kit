import { expect, it } from 'vitest';
import fixed from '../../e2e/fixtures/fixed-circles.json';
import mixed from '../../e2e/fixtures/shade-and-loop.json';
import star from '../../e2e/fixtures/star-counts.json';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { InvalidSolution } from '../rule-kit/programResult';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverBoard } from '../rule-kit/solverBoard';

function example(fixture: unknown) {
  const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
  const constraints = [...program.constraints].reverse();
  const state = createProgramSession(program, 'No genre lookup', true).store.getState();
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  return { result, view, constraints, state };
}

const shade = [1, 1, 1, 0, 0, 0, 0, 0, 0];

it('requires exactly the declared fields and a consistent no-solution reply', () => {
  const { result, constraints } = example(fixed);
  expect(nativeShape([...constraints, { type: 'output', layer: 'shade' }])).toBeNull();
  for (const data of [
    null, { status: 'none', facts: [] }, { status: 'none', facts: { shade } },
    { status: 'unique', facts: { shade, line: [1] } },
    { status: 'multiple', facts: { shade, value: [] } },
    { status: 'unique', facts: Object.create({ shade }) },
    { status: 'unique', facts: { shade: Array(9) } },
    { status: 'multiple', facts: { shade: [...shade.slice(0, -1), false] } },
  ]) expect(() => result(data)).toThrow(InvalidSolution);
  expect(result({ status: 'none', facts: {} })).toEqual({ success: false, status: 'unsolvable', solutionCount: 0 });
});

it('checks both fixed colors, including a zero on a given black circle, before restoring marks', () => {
  const { result, view, constraints, state } = example(fixed);
  const original = structuredClone(state.puzzle);
  for (const status of ['unique', 'multiple']) {
    for (const index of [0, 3]) {
      const values = shade.slice();
      values[index] = 1 - values[index];
      const facts = { shade: values.map((n, i) => status === 'multiple' && i === 1 ? null : n) };
      expect(() => result({ status, facts })).toThrow('Inconsistent fixed shading');
    }
  }
  const { answer } = view.result(result({ status: 'unique', facts: { shade } }));
  expect(Object.keys(answer!.surfaces)).toHaveLength(1);
  const solved = { ...state, puzzle: { ...state.puzzle, answer: answer! } };
  expect(programRequest(constraints, solved, 'judge').state).toEqual({ shade });
  expect(state.puzzle).toEqual(original);
});

it('restores the same cell output as a star or ink according to the operation', () => {
  for (const fixture of [fixed, star]) {
    const { view, result } = example(fixture);
    const facts = { shade: fixture === star ? [null, 1, ...Array(7).fill(null)] : shade };
    const data = fixture === star ? { status: 'multiple', facts } : { status: 'unique', facts };
    const value = view.result(result(data));
    const answer = value.partialAnswer ?? value.answer!;
    if (fixture === star) {
      expect(Object.values(answer.symbols)).toMatchObject([{ symbolType: 'star-filled', pointType: 'cell' }]);
      expect(answer.surfaces).toEqual({});
    } else {
      expect(Object.keys(answer.surfaces)).toHaveLength(1);
      expect(answer.symbols).toEqual({});
    }
  }
});

it('uses the declared action when a wall tool and a shade output allow different marks', () => {
  const { state } = example(fixed);
  const { grid } = solverBoard(state);
  const base: Constraint[] = [{ type: 'tool', tool: 'wall' }, { type: 'output', layer: 'shade' }];
  expect(nativeShape([...base, { type: 'action', action: 'number' }])).toBeNull();
  const solve = (action?: string) => {
    const cs: Constraint[] = action ? [...base, { type: 'action', action }] : base;
    const prepared = prepareRuleBoard(cs, grid, createEmptyElements());
    return prepared.result({ status: 'unique', facts: { shade } }).answer!;
  };
  expect(Object.values(solve('lamp').symbols)).toHaveLength(3);
  expect(Object.values(solve().symbols)).toHaveLength(3);
  expect(Object.values(solve('shade').surfaces)).toHaveLength(3);
});

it('refuses an incomplete mixed result and preserves both layers on a subsequent partial reply', () => {
  const { constraints, result, view, state } = example(mixed);
  const line = [1, ...Array(6).fill(null)];
  const shade = [...Array(5).fill(null), 1];
  for (const facts of [{ line }, { shade }, { line, shade: [1] }, { line, shade, border: [] }])
    expect(() => result({ status: 'multiple', facts })).toThrow(InvalidSolution);
  const facts = { shade, line };
  const reply = view.result(result({ status: 'multiple', facts }));
  expect(reply.status).toBe('multiple');
  expect(reply.answer).toBeUndefined();
  const source = { ...state, puzzle: { ...state.puzzle, answer: reply.partialAnswer! } };
  expect(programRequest(constraints, source, 'check').state).toEqual(facts);
});
