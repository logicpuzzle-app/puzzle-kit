import { expect, it, vi } from 'vitest';
import geometry from '../../e2e/fixtures/diagonal-vertices.json';
import { bindPresetCheck, type PresetChecker, type PresetCheckRequest } from '../lib/rule-kit';
import { assessPreset } from '../rule-kit/diagnostics/assess';
import { puzzleKitHost } from '../rule-kit/host';
import { hasPresetCheck } from '../rule-kit/programProvider';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createRuleSession } from '../rule-kit/session';

function setup() {
  const runtime = readRuleRuntime(structuredClone(geometry), puzzleKitHost);
  const schema = structuredClone(puzzleKitHost.catalog.getSchema('slither')!);
  const session = createRuleSession(schema, true);
  const board = session.store.getState();
  const controller = new AbortController();
  const run = (op: 'check' | 'judge' = 'check') => assessPreset(runtime, schema, board, op, controller.signal);
  return { runtime, schema, board, controller, run };
}

it('scopes a preset checker to this runtime and schema object and exposes no store actions', async () => {
  const { runtime, schema, board, run } = setup();
  const other = setup();
  const check = vi.fn<PresetChecker>(request => {
    expect(request.schema).toBe(schema);
    expect(request.board.puzzle).toBe(board.puzzle);
    expect(request.board).not.toHaveProperty('setGrid');
    expect(Object.isFrozen(request.board)).toBe(true);
    expect(Object.isFrozen(request)).toBe(true);
    expect(request.references()?.referenceMode).toBe('grid');
    return request.op === 'judge' ? 'incorrect' : 'clear';
  });
  const close = bindPresetCheck(runtime, schema, check);
  expect(hasPresetCheck(runtime, schema)).toBe(true);
  expect(hasPresetCheck(runtime, other.schema)).toBe(false);
  expect(hasPresetCheck(other.runtime, schema)).toBe(false);
  expect(() => bindPresetCheck(runtime, schema, check)).toThrow();
  await expect(run()).resolves.toBe('clear');
  await expect(run('judge')).resolves.toBe('incorrect');
  close();
  await expect(run()).rejects.toThrow();
  expect(check).toHaveBeenCalledTimes(2);
});

it('rejects a different schema, a custom validation profile, and a solver preview', async () => {
  const { runtime, schema, board, controller } = setup();
  const check = vi.fn<PresetChecker>(() => 'clear');
  const close = bindPresetCheck(runtime, schema, check);
  for (const patch of [{ currentSchemaId: 'sudoku' }, { validationOverrides: { extra: true } },
    { isSolving: true }, { isSolverMode: true }]) {
    await expect(assessPreset(runtime, schema, { ...board, ...patch }, 'check', controller.signal)).rejects.toThrow();
  }
  expect(check).not.toHaveBeenCalled();
  close();
});

it('expires a reference query and a pending verdict on abort, release or constraint change', async () => {
  for (const why of ['abort', 'release', 'mutation']) {
    const { runtime, schema, controller, run } = setup();
    let query!: PresetCheckRequest['references'];
    let reply!: (v: 'clear') => void;
    const close = bindPresetCheck(runtime, schema, ({ references }) => {
      query = references;
      return new Promise(resolve => { reply = resolve; });
    });
    const task = run();
    expect(query()).toBeTruthy();
    if (why === 'abort') controller.abort();
    if (why === 'release') close();
    if (why === 'mutation') schema.validation = [];
    expect(query).toThrow();
    reply('clear');
    await expect(task).rejects.toThrow();
    close();
  }
});

it('never accepts a submission verdict for a partial check or revives an old binding', async () => {
  const { runtime, schema, run } = setup();
  const first = bindPresetCheck(runtime, schema, () => 'clear');
  first();
  const close = bindPresetCheck(runtime, schema, () => 'correct');
  first();
  await expect(run()).rejects.toThrow();
  await expect(run('judge')).resolves.toBe('correct');
  close();
});
