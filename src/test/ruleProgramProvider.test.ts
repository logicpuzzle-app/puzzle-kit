import { expect, it, vi } from 'vitest';
import geometry from '../../e2e/fixtures/diagonal-vertices.json';
import { bindProgramCheck, type ProgramChecker, type ProgramVerdict } from '../lib/rule-kit';
import { assessProgram } from '../rule-kit/diagnostics/assess';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { requestProgram } from '../rule-kit/worker';

vi.mock('../rule-kit/worker', () => ({ requestProgram: vi.fn() }));

function setup() {
  const runtime = readRuleRuntime(structuredClone(geometry), puzzleKitHost);
  const program = runtime.programs[0];
  const session = createProgramSession(program, 'Test', true);
  const board = session.store.getState();
  const controller = new AbortController();
  const run = (op: 'check' | 'judge' = 'check') => assessProgram(program, board, op, controller.signal);
  const send = vi.mocked(requestProgram).mockReset();
  return { runtime, program, board, controller, run, send };
}

it('binds one installed object, with no implicit lookup by name, document key or constraints', async () => {
  const { runtime, program, board, controller, run, send } = setup();
  const another = setup();
  const snapshot = JSON.stringify(program);
  const check = vi.fn<ProgramChecker>(({ board: view, op, program: entry, signal }) => {
    expect(view.puzzle).toBe(board.puzzle);
    expect(view.grid).toBe(board.grid);
    expect(view.topology).toBe(board.topology);
    expect(view.useTopology).toBe(board.useTopology);
    expect(view).not.toHaveProperty('importPuzzle');
    expect(entry).toBe(program);
    expect(signal).toBe(controller.signal);
    return op === 'check' ? 'clear' : 'incorrect';
  });
  expect(() => bindProgramCheck(another.runtime, program, check)).toThrow();
  expect(() => bindProgramCheck(runtime, { ...program }, check)).toThrow();
  const release = bindProgramCheck(runtime, program, check);
  expect(() => bindProgramCheck(runtime, program, check)).toThrow();
  expect(JSON.stringify(program)).toBe(snapshot);
  expect(await run()).toEqual({ partial: 'clear' });
  expect(await run('judge')).toEqual({ ok: false });
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValue({ ok: true });
  expect(await another.run()).toEqual({ ok: true });
  expect(send).toHaveBeenCalledOnce();
  expect(check).toHaveBeenCalledTimes(2);
  release();
  const close = bindProgramCheck(runtime, program, () => 'violation');
  release();
  expect(await run()).toEqual({ partial: 'violation' });
  close();
  expect(await run()).toEqual({ ok: true });
  expect(send).toHaveBeenCalledTimes(2);
});

it('resolves the current incidence on demand and expires the request after checking', async () => {
  const { program, runtime, board, run, send } = setup();
  let read!: Parameters<ProgramChecker>[0]['references'];
  const release = bindProgramCheck(runtime, program, request => {
    read = request.references;
    const refs = read();
    expect(refs?.referenceMode).toBe(board.useTopology ? 'topology' : 'grid');
    const { lattice } = refs!;
    expect(lattice.h).toBe(board.grid.rows);
    expect(lattice.w).toBe(board.grid.cols);
    const first = lattice.cell(0, 0)!;
    expect(lattice.rows[0][0]).toBe(first.id);
    expect(lattice.cells.get(first.id)).toBe(first);
    expect(refs!.vertexRows()).toHaveLength(lattice.h + 1);
    const rooms = refs!.roomEdges()!;
    expect(rooms.resolveLines([])).toEqual([]);
    expect(refs!.linkEdges()).toEqual(rooms.edges);
    expect([...rooms.edges.values()].some(edge => edge.cells.includes(first.id))).toBe(true);
    return 'clear';
  });
  expect(await run()).toEqual({ partial: 'clear' });
  expect(read).toThrow('Stale program check');
  release();
  expect(send).not.toHaveBeenCalled();
});

it.each(['abort', 'constraints', 'document', 'removed', 'release', 'replace'] as const)(
  'ignores late replies after %s without invoking the installed worker', async invalidation => {
    const { runtime, program, controller, run, send } = setup();
    let finish!: (verdict: ProgramVerdict) => void;
    const release = bindProgramCheck(runtime, program, () => new Promise(resolve => { finish = resolve; }));
    const result = run();
    if (invalidation === 'document') program.doc.key = 'another';
    if (invalidation === 'removed') runtime.programs.splice(runtime.programs.indexOf(program), 1);
    if (invalidation === 'abort') controller.abort();
    if (invalidation === 'constraints') program.constraints = [...program.constraints].reverse();
    if (invalidation === 'release') release();
    if (invalidation === 'replace') {
      release();
      bindProgramCheck(runtime, program, () => 'clear');
    }
    finish('possible');
    await expect(result).rejects.toThrow('Stale program check');
    expect(send).not.toHaveBeenCalled();
  },
);

it('does not accept an answer for the wrong operation or silently retry a rejected check', async () => {
  const { program, runtime, board, run, send, controller } = setup();
  let value: unknown = 'correct';
  const checker = vi.fn<ProgramChecker>(() => value as ProgramVerdict);
  const release = bindProgramCheck(runtime, program, checker);
  await expect(run()).rejects.toThrow('Invalid program verdict');
  for (value of ['clear', 'possible', undefined, true, { solved: true }, new Error()]) {
    await expect(run('judge')).rejects.toThrow('Invalid program verdict');
  }
  value = 'correct';
  expect(await run('judge')).toEqual({ ok: true });
  value = 'possible';
  expect(await run()).toEqual({ ok: true });
  value = 'impossible';
  expect(await run()).toEqual({ ok: false });
  release();
  const failed = vi.fn<ProgramChecker>(() => { throw Error('Unavailable version'); });
  bindProgramCheck(runtime, program, failed);
  await expect(run()).rejects.toThrow('Unavailable version');
  await expect(assessProgram(program, { ...board, currentSchemaId: 'other' }, 'check', controller.signal))
    .rejects.toThrow('Inactive program check');
  controller.abort();
  await expect(run()).rejects.toThrow('Inactive program check');
  expect(failed).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalled();
});
