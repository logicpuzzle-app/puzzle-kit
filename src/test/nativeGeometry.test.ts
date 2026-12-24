import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { runDataDrivenValidation } from '../constraints/validators/core';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { getCellIndexMap } from '../utils/gridUtils';

const grid = { ...createPuzzleStore().useStore.getState().grid, rows: 2, cols: 2 };
const shade = [{ type: 'output' as const, layer: 'shade' as const }];

it('keeps solution slots on playable cells with unequal margins', () => {
  const margins = { ...grid, marginTop: 2, marginLeft: 1 };
  const { request, result } = prepareRuleBoard(shade, margins, createEmptyElements());
  expect(request.puzzle).toEqual({ h: 2, w: 2, cells: [null, null, null, null] });
  const solution = result({ status: 'unique', facts: { shade: [0, 1, 0, 0] } });
  const [surface] = Object.values(solution.answer!.surfaces);
  expect(getCellIndexMap(margins).get(surface.cellId)).toMatchObject({ row: 0, col: 1 });
  expect(solution.status).toBe('solved');
  expect(result({ status: 'multiple', facts: { shade: [1, null, null, 0] } }).partialAnswer).toBeDefined();
  expect(result({ status: 'none', facts: {} }).status).toBe('unsolvable');
});

it('rejects an unsupported channel, a stale hint and malformed results', () => {
  expect(nativeShape([{ type: 'output', layer: 'cellArc' }])).toBeNull();
  expect(nativeShape([...shade, { type: 'tool', tool: 'unregistered' }])).toBeNull();
  const layer = createEmptyElements();
  const { result } = prepareRuleBoard(shade, grid, layer);
  for (const values of [[1], [1, 1, 1, null], [1, 1, 1, -1], [1, 1, 1, 2]]) {
    expect(() => result({ status: 'unique', facts: { shade: values } })).toThrow();
  }
  layer.numbers.old = { id: 'old', cellId: 'missing', layer: 'problem', color: '#000',
    size: 'large', value: '1', position: 'center' };
  expect(() => prepareRuleBoard([...shade, { type: 'tool', tool: 'number' }], grid, layer)).toThrow();
});

// Opt in after syncing a local engine. The public checkout includes no generated puzzle pack.
const backend = process.env.RULE_KIT_TEST_ENGINE;
it.runIf(!!backend)('validates each registered sample after a round trip through the local solver', () => {
  const manifest = JSON.parse(readFileSync('public/rule-engine/manifest.json', 'utf-8'));
  const runtime = readRuleRuntime(manifest, puzzleKitHost);
  const tested = new Set<string>();
  for (const program of runtime.programs) {
    const schema = runtime.adapters.resolve(program.constraints, puzzleKitHost, program.doc)?.schema;
    if (!schema) continue;
    const state = createRuleSession(schema, true).store.getState();
    const view = solverBoard(state);
    const { request, result } = prepareRuleBoard(program.constraints, view.grid, view.problem);
    const res = spawnSync(backend!, ['request'], {
      input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 10000,
    });
    expect(res.status, schema.pid + ' ' + (res.error?.message ?? res.stderr)).toBe(0);
    const solution = view.result(result(JSON.parse(res.stdout.trim())));
    expect(solution.status, schema.pid).toBe('solved');
    const checked = runDataDrivenValidation({ problem: state.puzzle.problem, answer: solution.answer! },
      state.grid, schema, {}, state.topology, state.useTopology ? 'topology' : 'grid');
    expect(checked, schema.pid).toMatchObject({ complete: true, undecided: false, errors: [] });
    tested.add(schema.pid);
  }
  expect(tested.size).toBeGreaterThanOrEqual(24);
}, 120000);
