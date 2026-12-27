import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPackBoards, checkPackReport } from './packs.mjs';

test('pack evidence requires the installed manifest and a complete, distinct series', () => {
  const hash = 'a'.repeat(64);
  const series = { id: 'sample', examples: 2, responses: 11, requests: hash, results: hash, data: hash };
  const report = {
    family: 'engine', selection: 'sample', status: 'complete', manifest: hash, wasm: hash,
    programs: 1, passed: { programs: 1, examples: 2, responses: 11 },
    cli: null, comparedWithCli: false, series: [series], failed: [],
  };
  const check = updates => checkPackReport({ ...report, ...updates }, 'engine', 'sample', hash);
  assert.deepEqual(check({}).get('sample'), series);
  for (const fields of [{ manifest: 'b'.repeat(64) }, { status: 'partial' }, { failed: ['sample'] },
    { family: 'tapa' }, { selection: 'branches' }, { comparedWithCli: true }, { series: [] }])
    assert.throws(() => check(fields));
  assert.throws(() => check({ programs: 2, passed: { programs: 2, examples: 4, responses: 22 },
    series: [series, series] }), /Duplicate/);
});

test('reject a swapped problem, stale region settings, branch or repeated answer', () => {
  const grid = { rows: 2, cols: 2, gridType: 'square' };
  const spec = { ...grid, number: 2, branch: 'variant' };
  const file = value => ({
    format: 'puzzle-kit/rule-board', mode: value ? 'play' : 'edit', constraints: [{ type: 'sample' }],
    branch: { condition: 'variant', number: 2 },
    board: { grid, topologySettings: {}, constraintSettings: {}, state: { problem: { clue: 'a' }, answer: { value } } },
  });
  const examples = { input: file(''), answer: file('correct'), changed: file('wrong') };
  checkPackBoards(examples, spec);
  const changed = file('wrong');
  assert.throws(() => checkPackBoards({ ...examples, changed: file('correct') }, spec));
  for (const update of [
    { state: { ...changed.board.state, problem: { clue: 'b' } } },
    { topologySettings: { useTopology: true } }, { grid: { ...grid, rows: 3 } },
  ]) assert.throws(() => checkPackBoards({ ...examples, changed: { ...changed, board: { ...changed.board, ...update } } }, spec));
  assert.throws(() => checkPackBoards(examples, { ...spec, number: 4 }));
});
