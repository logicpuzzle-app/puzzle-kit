import { beforeEach, expect, it, vi } from 'vitest';
import oneUp from '../../e2e/fixtures/one-up.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import counts from '../../e2e/fixtures/star-counts.json';
import { starBattle } from '../../e2e/fixtures/star-battle';
import { lattice } from '../constraints/helpers/lattice';
import { puzzleKitHost } from '../rule-kit/host';
import { checkProgram } from '../rule-kit/programCheck';
import { explainProgram, violationProfile } from '../rule-kit/programViolations';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { requestProgram } from '../rule-kit/worker';
import { createEmptyElements } from '../store/slices/elements/state';

vi.mock('../rule-kit/worker', () => ({ requestProgram: vi.fn() }));
const send = vi.mocked(requestProgram);
beforeEach(() => { send.mockReset(); });

const installed = (data: unknown) => readRuleRuntime(data, puzzleKitHost).programs[0];
const numbers = installed(oneUp);
const stars = installed(starBattle);
const digit = { layer: 'answer', position: 'center', color: '#1155aa', size: 'large', value: '1' } as const;
const mark = { symbolType: 'star-filled', layer: 'answer', pointType: 'cell',
  rotation: 0, color: '#000', size: 'large' } as const;
const report = (...violations: unknown[]) => ({ supported: true, complete: true, violations });
const problem = (rule: string, ...slots: number[]) => ({
  rule, stage: ['empty-cell', 'star-short'].includes(rule) ? 'complete' : 'immediate',
  places: slots.map(i => [rule.startsWith('star-') ? 'shade' : 'value', i]), text: 'untrusted worker message',
});
const repeat = problem('section-repeat', 0, 1);
const blank = problem('empty-cell', 2);
const fresh = () => new AbortController().signal;

function setup(program = numbers) {
  const { store } = createProgramSession(program, 'Example', true);
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!.rows.flat();
  state.setActiveLayer('answer');
  return {
    ids, store,
    fill: (...slots: number[]) => slots.forEach(i => state.addNumber({ ...digit, cellId: ids[i] })),
    star: (...slots: number[]) => slots.forEach(i => state.addSymbol({ ...mark, cellId: ids[i] })),
    cross: (...slots: number[]) => slots.forEach(i => state.addSymbol({ ...mark, symbolType: 'cross', cellId: ids[i] })),
    explain: (op: 'check' | 'judge' = 'judge') => explainProgram(program, store.getState(), op, fresh()),
  };
}

it('uses the actual constraint order, excluding partial profiles, branches and stale documents', () => {
  expect(violationProfile(installed(counts))).toBeUndefined();
  expect(violationProfile({ ...stars, constraints: [...stars.constraints].reverse() })).toBeUndefined();
  expect(violationProfile({ ...stars, branch: {} as NonNullable<typeof stars.branch> })).toBeUndefined();
  const constraints = [...stars.constraints].reverse();
  const profile = violationProfile({ ...stars, name: 'Unknown',
    constraints, doc: { ...stars.doc, solver: { ...stars.doc.solver!, constraints } } });
  expect(profile?.refs.get('star-touch')).toBe('/constraints/0');
  expect(profile?.refs.get('star-short')).toBe('/constraints/1');
  expect(violationProfile(numbers)?.refs.get('empty-cell')).toBe('/constraints/2');
});

it('keeps the verdict separate from details and preserves blanks through submission', async () => {
  const { fill, explain, store, ids } = setup();
  fill(0, 1);
  send.mockResolvedValueOnce({ solved: false }).mockResolvedValueOnce(report(blank, repeat));
  expect(await checkProgram(numbers, store.getState(), 'judge', fresh())).toBe(false);
  expect(await explain()).toEqual({ reason: 'section-repeat', ref: '/constraints/2', cells: ids.slice(0, 2) });
  expect(send.mock.calls.map(([query]) => query)).toMatchObject([
    { op: 'judge', state: { value: [1, 1, 0, 0, 0, 0] } },
    { op: 'violations', stage: 'all', state: { value: [1, 1, null, null, null, null] } },
  ]);
  expect(send.mock.calls[1][0]).not.toHaveProperty('rows');
  send.mockResolvedValueOnce(report(blank, blank, problem('empty-cell', 5)));
  expect((await explain())?.cells).toEqual([ids[2], ids[5]]);
});

it('rejects repeats across walls, wrong marks and completion-only errors during partial checks', async () => {
  const { fill, explain } = setup();
  fill(0, 1, 2);
  for (const item of [problem('section-repeat', 1, 2), problem('section-repeat', 0, 3),
    problem('section-range', 0), blank, problem('empty-cell', 3)]) {
    send.mockResolvedValueOnce(report(item));
    expect(await explain('check')).toBeUndefined();
  }
  send.mockResolvedValueOnce(report(repeat));
  expect((await explain('check'))?.reason).toBe('section-repeat');
  expect(send.mock.calls.at(-1)?.[0]).toMatchObject({ op: 'violations', stage: 'immediate' });
});

it('rejects the entire response when even a later place or rule is invalid', async () => {
  const { fill, explain } = setup();
  fill(0, 1);
  for (const bad of [null, { error: 'x', ...report(repeat) }, { ...report(repeat), complete: false },
    { ...report(repeat), supported: false }, {}, report(), report(repeat, null),
    report(repeat, { ...blank, stage: 'immediate' }), report(repeat, { ...blank, rule: 'constructor' }),
    report(repeat, problem('star-short')), report(repeat, problem('section-repeat', 0, 0)),
    ...[[['shade', 2]], [['value', 2, 0]], [['value', 6]], [['value', -1]], [['value', 0.5]],
      [['value', '2']], [['value', 0]], [], [2], null].map(places => report(repeat, { ...blank, places }))]) {
    send.mockResolvedValueOnce(bad);
    expect(await explain()).toBeUndefined();
  }
  send.mockRejectedValueOnce(Error('unavailable'));
  expect(await explain()).toBeUndefined();
});

it('annotates only an actual touching pair or the exact overfull group', async () => {
  const { ids, star, explain } = setup(stars);
  star(0, 6, 3);
  const pair = problem('star-touch', 0, 6);
  const row = problem('star-excess', 0, 3);
  send.mockResolvedValueOnce(report(problem('star-short'), pair, row));
  expect(await explain()).toEqual({ reason: 'star-touch', ref: '/constraints/4', cells: [ids[0], ids[6]] });
  send.mockResolvedValueOnce(report(row));
  expect(await explain('check')).toEqual({ reason: 'star-excess', ref: '/constraints/3', cells: [ids[0], ids[3]] });
  for (const bad of [problem('star-touch', 0, 3), problem('star-touch', 0, 1), problem('star-touch', 6, 6),
    problem('star-excess', 0, 6), problem('star-blocked', 0), problem('star-short', 0)]) {
    send.mockResolvedValueOnce(report(bad));
    expect(await explain()).toBeUndefined();
  }
});

it('distinguishes an empty board from explicit crosses and never invents star locations', async () => {
  const { ids, cross, explain } = setup(stars);
  send.mockResolvedValueOnce(report(problem('star-short')));
  expect(await explain()).toEqual({ reason: 'star-short', ref: '/constraints/3', cells: [] });
  cross(0, 1, 2, 3, 4);
  send.mockResolvedValueOnce(report(problem('star-blocked', 4, 3, 2, 1, 0)));
  expect((await explain('check'))?.cells).toEqual(ids.slice(0, 5).reverse());
  expect(send.mock.calls[1][0]).toMatchObject({ state: { shade: [...Array(5).fill(0), ...Array(20).fill(null)] } });
});

it('uses the current cell projection even when annotation, vertex and cell names collide or move', async () => {
  const { store } = setup();
  async function project(file: string, slots: number[], other: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    expect(topology!.vertices.has('a|b')).toBe(true);
    const answer = createEmptyElements();
    const board = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem: createEmptyElements(), answer } };
    const issue = () => explainProgram(numbers, board, 'check', fresh());
    answer.numbers.label = { ...digit, id: 'label', cellId: 'a|b' };
    answer.numbers['a|b'] = { ...digit, id: 'a|b', cellId: other };
    send.mockResolvedValueOnce(report(problem('section-repeat', ...slots)));
    expect((await issue())?.cells).toEqual(['a|b', other]);
    const count = send.mock.calls.length;
    for (const cellId of ['cell-92-99', 'a|b']) {
      answer.numbers['a|b'] = { ...digit, id: 'a|b', cellId };
      expect(await issue()).toBeUndefined();
    }
    expect(send).toHaveBeenCalledTimes(count);
  }
  const file = JSON.stringify(opaque);
  await project(file, [0, 1], 'cell-0-0');
  await project(file.replaceAll('"cell-0-0"', '" ８/λ "'), [0, 1], ' ８/λ ');
  await project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'), [2, 3], 'a');
});

it('ignores an uncooperative late worker and avoids requests on unsupported boards', async () => {
  const { store, fill } = setup();
  fill(0, 1);
  const controller = new AbortController();
  send.mockResolvedValueOnce(report(repeat));
  const pending = explainProgram(numbers, store.getState(), 'check', controller.signal);
  controller.abort();
  expect(await pending).toBeUndefined();
  expect(await explainProgram(numbers, store.getState(), 'judge', controller.signal)).toBeUndefined();
  expect(await setup(installed(counts)).explain()).toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
});
