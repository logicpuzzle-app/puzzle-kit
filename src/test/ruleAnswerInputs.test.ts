import { expect, it } from 'vitest';
import fixed from '../../e2e/fixtures/fixed-circles.json';
import stars from '../../e2e/fixtures/star-counts.json';
import digits from '../../e2e/fixtures/room-values.json';
import mixed from '../../e2e/fixtures/shade-and-loop.json';
import path from '../../e2e/fixtures/cell-visits.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { createEmptyElements } from '../store/slices/elements/state';

function example(fixture: unknown) {
  const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
  const constraints = [...program.constraints].reverse();
  const board = boardPlan(constraints, program.board!.sample);
  const { store, controls } = createProgramSession({ ...program, constraints, board }, 'Same label', true);
  const state = store.getState();
  const grid = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const answer = createEmptyElements();
  const source = { ...state, puzzle: { ...state.puzzle, answer } };
  const send = (op: 'check' | 'judge') => programRequest(constraints, source, op).state;
  return { answer, send, choices: controls.choices.map(c => c.kind), grid, state };
}

it('keeps the palette paired with every declared output after reordering, including empty slots in both layers', () => {
  for (const [fixture, tools, layers] of [
    [fixed, ['shade', 'dot'], ['shade']],
    [stars, ['star', 'cross'], ['shade']],
    [digits, ['number'], ['value']],
    [mixed, ['shade', 'dot', 'line'], ['line', 'shade']],
    [path, ['line'], ['line']],
  ] as const) {
    const { send, choices } = example(fixture);
    expect(choices).toEqual(tools);
    const open = send('check') as Record<string, (number | null)[]>;
    expect(Object.keys(open).sort()).toEqual(layers);
    const submitted = Object.entries(open).map(([layer, slots]) => {
      expect(slots).toContain(null);
      return [layer, slots.map(n => n ?? 0)];
    });
    expect(send('judge')).toEqual(Object.fromEntries(submitted));
    expect(send('check')).toEqual(open);
  }
});

it('reads an explicit no-star or white dot as zero and rejects a foreign mark even on a shared output', () => {
  for (const fixture of [fixed, stars, mixed]) {
    const { answer, send, grid, state } = example(fixture);
    const cellId = grid.cell(0, 1)!.id;
    const dot = { cellId, id: 'dot', layer: 'answer', displayMode: 'dot', color: '#000' } as const;
    const cross = { cellId, id: 'no', layer: 'answer', pointType: 'cell', symbolType: 'cross',
      size: 'medium', color: '#000', rotation: 0 } as const;
    expect(send('check').shade![1]).toBeNull();
    if (fixture === stars) {
      expect(state.workspaceCellAnswers).toEqual(['star-filled', 'cross']);
      answer.symbols.no = cross;
    } else answer.surfaces.dot = dot;
    for (const op of ['check', 'judge'] as const) expect(send(op).shade![1]).toBe(0);
    answer.symbols.no = cross;
    answer.surfaces.dot = dot;
    for (const op of ['check', 'judge'] as const) expect(() => send(op)).toThrow('Unexpected marks');
  }
});

it('rejects problem marks stored in the answer before submitting a cell value', () => {
  for (const fixture of [digits, stars, mixed]) {
    const { answer, send, grid } = example(fixture);
    const entry = { id: 'mark', cellId: grid.cell(0, 1)!.id, layer: 'problem', color: '#000', size: 'large' } as const;
    if (fixture === digits) answer.numbers.mark = { ...entry, value: '2', position: 'center' };
    else if (fixture === stars) {
      answer.symbols.mark = { ...entry, symbolType: 'star-filled', pointType: 'cell', rotation: 0 };
    } else answer.surfaces.mark = entry;
    for (const op of ['check', 'judge'] as const) expect(() => send(op)).toThrow('Invalid answer cell');
  }
});
