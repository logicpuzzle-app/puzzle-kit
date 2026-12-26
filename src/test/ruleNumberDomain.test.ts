import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/shading-set.json';
import { inDomain, inputDomain, nextDigit, numberDomain } from '../constraints/helpers/numberDomain';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { digitLimits } from '../rule-kit/answerPlan';
import { gridDigitMax, type NumberSpec } from '../constraints/helpers/numberSpec';
import { outsideLimit } from '../constraints/helpers/perimeter';
import { boardPlan } from '../rule-kit/boardPlan';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const example = () => createProgramSession(program, 'Any name', true).store;

it('uses the active tool for the smallest and largest allowed values, including zero', () => {
  for (const [tool, min, max] of [
    ['number', 1, 9], ['number-zero', 0, 9], ['side-count', 0, 4], ['neighbor-count', 0, 8],
  ] as const) {
    const cs = constraints.map(c => c.type === 'tool' && c.tool === 'neighbor-count' ? { ...c, tool } : c);
    const spec = boardPlan(cs)!.numeric!;
    const domain = numberDomain(spec, 9);
    const sample = (value: number) => ({ h: 3, w: 3, cells: [value, ...Array(8).fill(null)] });
    for (const n of [min - 1, min, max, max + 1]) {
      const accepted = n >= min && n <= max;
      expect(inDomain(domain, String(n))).toBe(accepted);
      expect(!!boardPlan(cs, sample(n))?.sample).toBe(accepted);
    }
    expect(inDomain(domain, '?')).toBe(true);
    for (const bad of ['1+', '01', ' 1', '1e0', '1.0', '-0', '']) expect(inDomain(domain, bad)).toBe(false);
  }
});

it('recalculates board-sized limits after resize and only accepts the installed marks', () => {
  const state = example().getState();
  const board = { ...state, workspaceNumbers: { problem: { min: 1, marks: ['1+'] } } };
  const domain = inputDomain(board, 'problem')!;
  expect(domain.max).toBe(9);
  expect(inputDomain({ ...board, grid: { ...state.grid, rows: 4 } }, 'problem')!.max).toBe(12);
  expect(inputDomain(board, 'answer')).toBeUndefined();
  expect(inputDomain({ ...board, currentSchemaId: 'paint' }, 'problem')).toBeUndefined();
  expect(inDomain(domain, '1+')).toBe(true);
  expect(inDomain(domain, '?')).toBe(false);
  const larger = { ...domain, max: 12 };
  expect(nextDigit(larger, '1+', '2')).toBe('2');
  expect(nextDigit(larger, '1', '0')).toBe('10');
  expect(nextDigit(larger, '1', '2')).toBe('12');
  expect(nextDigit(larger, '1', '3')).toBe('3');
  expect(nextDigit(larger, undefined, '0')).toBeUndefined();
  expect(nextDigit({ ...domain, min: 0 }, '0', '7')).toBe('7');
});

it('distinguishes a printed maximum from the number of playable answer cells', () => {
  const sample = { h: 1, w: 5, borders: [0, 0, 0, 0], cells: [null, 'unused', null, null, null] };
  const spec: NumberSpec = { min: 1, marks: [], max: 11, limit: 'activeCells' };
  expect(gridDigitMax(spec, sample.h, sample.w)).toBe(11);
  expect(digitLimits(spec, sample)).toEqual([4, 0, 4, 4, 4]);
  expect(digitLimits({ ...spec, limit: 'roomSize' }, sample)).toEqual([5, 0, 5, 5, 5]);
  expect(digitLimits({ ...spec, limit: 'activeRoomSize' }, sample)).toEqual([1, 0, 3, 3, 3]);
  expect(digitLimits({ ...spec, limit: 'districtRank' }, sample)).toEqual([2, 0, 2, 2, 2]);
  expect(() => digitLimits(spec, { ...sample, cells: [] })).toThrow();
});

it('reads the axis length independently of the number of perimeter clues', () => {
  expect(outsideLimit('paired-rows', 9, 5)).toBe(4);
  expect(outsideLimit('position-sum', 5, 9)).toBe(15);
  expect(outsideLimit('position-sum', 4, 8)).toBe(10);
  expect(outsideLimit('position-sum', 92_681, 1)).toBe(4_294_930_221);
  expect(outsideLimit('position-sum', 92_682, 1)).toBeLessThan(0);
  expect(outsideLimit('sandwich', 9, 5)).toBe(18);
  expect(outsideLimit('sandwich', 5, 9)).toBe(4);
  expect(outsideLimit('path-length', 5, 9)).toBe(45);
  expect(outsideLimit('heights', 5, 9)).toBe(5);
  expect(outsideLimit('sandwich', 1, 1)).toBe(0);
  expect(outsideLimit('sandwich', -1, 1)).toBeLessThan(0);
});

it('ignores invalid input without altering history and rejects out-of-range imported marks at the worker boundary', () => {
  const store = example();
  const state = store.getState();
  const [given] = Object.values(state.puzzle.problem.numbers);
  state.updateNumber(given.id, '9');
  expect(state.addNumber({ ...given, value: '9' })).toBe('');
  expect(state.canUndo()).toBe(false);
  expect(programRequest(constraints, store.getState(), 'check').puzzle.cells[4]).toBe(8);
  const file = JSON.parse(state.exportPuzzle());
  file.state.problem.numbers[given.id].value = '9';
  expect(state.importPuzzle(JSON.stringify(file))).toBe(true);
  expect(() => programRequest(constraints, store.getState(), 'check')).toThrow();
  expect(() => programRequest(constraints, store.getState(), 'judge')).toThrow();
});
