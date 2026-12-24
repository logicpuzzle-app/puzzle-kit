import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { whiteSymbols } from '../../e2e/fixtures/white-symbols';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { boardPlan, fixedShade } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const engine = process.env.RULE_KIT_TEST_ENGINE;

for (const tool of ['circle', 'star'] as const) {
  const pack = whiteSymbols(tool);
  const runtime = readRuleRuntime(pack, puzzleKitHost);
  const [program] = runtime.programs;
  const [record] = pack.records;
  const { boardSample, solver } = record;
  const symbolType = tool === 'star' ? 'star-filled' : 'circle';
  const other = tool === 'star' ? 'circle' : 'star';

  it('requires a matching shading relation before fixing a ' + tool + ' on white', () => {
    const load = (entry: unknown) => readRuleRuntime({ ...pack, records: [entry] }, puzzleKitHost).programs[0].board;
    expect(program.board).toMatchObject({ fixed: [tool], answer: 'shade', region: false, sample: boardSample });
    expect(nativeShape(program.constraints)?.tools).toEqual(new Set([tool]));
    expect(fixedShade(tool, program.board)).toBe(0);
    expect(fixedShade(other, program.board)).toBeUndefined();
    expect(fixedShade(tool)).toBeUndefined();
    expect(() => load({ ...record, editor: { tools: [other], profile: {} } })).toThrow('constraints.interface');
    const constraints = [solver.constraints[0], solver.constraints[1], whiteSymbols(other).records[0].solver.constraints[2]];
    expect(load({ ...record, solver: { ...solver, constraints } })).toBeUndefined();
    for (const invalid of [other, 'black', 'white', 'gray', 'unused', 'sea', '?', 0, 1]) {
      const cells = [invalid, ...boardSample.cells.slice(1)];
      expect(load({ ...record, boardSample: { ...boardSample, cells } })).toBeUndefined();
    }
    const generic = program.constraints.filter(c => c.type !== 'relation');
    expect(boardPlan(generic)).toBeUndefined();
    if (tool === 'star') expect(nativeShape(generic)).toBeNull();
  });

  it('checks, solves and reopens shading without turning the fixed ' + tool + ' into a player mark', () => {
    const session = createProgramSession(program, tool, true);
    const { store } = session;
    const state = store.getState();
    const givens = Object.values(state.puzzle.problem.symbols);
    expect(givens.map(s => s.symbolType)).toEqual(boardSample.cells.filter(Boolean).map(() => symbolType));
    for (const { cellId } of givens) {
      expect(state.addSurface({ cellId, layer: 'answer', color: '#000000' })).toBe('');
    }
    const view = solverBoard(state, program);
    const prepared = prepareRuleBoard(program, view.grid, view.problem);
    const check = programRequest(program, state, 'check');
    expect(check.puzzle).toEqual(boardSample);
    expect(check.state.shade).toEqual(boardSample.cells.map(cell => cell ? 0 : null));
    const shade = [Number(tool === 'circle'), 0, 0, 0, 1, 0, 0, 0, 0];
    const result = { status: 'unique', facts: { shade } };
    const conflict = boardSample.cells.map((cell, i) => cell ? 1 : shade[i]);
    expect(() => prepared.result({ ...result, facts: { shade: conflict } })).toThrow();
    const answer = view.result(prepared.result(result)).answer!;
    expect(Object.keys(answer.surfaces)).toHaveLength(shade.filter(Boolean).length);
    expect(answer.symbols).toEqual({});
    store.setState({ puzzle: { ...state.puzzle, answer } });
    const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
    const { session: opened } = readBoardFile(saved, runtime, false);
    const submit = programRequest(opened.program, opened.store.getState(), 'judge');
    expect(submit.state.shade).toEqual(shade);
    expect(submit.puzzle).toEqual(check.puzzle);
    if (engine) {
      const reply = spawnSync(engine, ['request'], {
        input: [prepared.request, check, submit].map(r => JSON.stringify(r)).join('\n') + '\n',
        encoding: 'utf8', timeout: 10_000,
      });
      expect(reply.status).toBe(0);
      expect(reply.stdout.trim().split('\n').map(row => JSON.parse(row))).toMatchObject([result, { ok: true }, { solved: true }]);
    }
  });

  it('resolves a ' + tool + ' through the current cell even when a vertex has the same key', () => {
    const { store } = createProgramSession(program, tool, true);
    const file = JSON.stringify(opaque);
    const renamed = file.replaceAll('"a|b"', '"42"');
    const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
    function read(source: string, cellId: string) {
      expect(store.getState().importPuzzle(source)).toBe(true);
      const problem = createEmptyElements(), answer = createEmptyElements();
      const mark = { id: 'independent', cellId, pointType: 'cell', layer: 'problem', symbolType,
        rotation: 0, color: '#000000', size: 'large' } as const;
      problem.symbols[mark.id] = mark;
      const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer } };
      const request = () => programRequest(program, state, 'check');
      const initial = request();
      problem.symbols.copy = { ...mark, id: 'copy' };
      expect(request).toThrow();
      delete problem.symbols.copy;
      for (const patch of [{ pointType: 'vertex' }, { layer: 'answer' }, { rotation: 90 },
        { symbolType: 'circle-filled' }, { symbolType: tool === 'star' ? 'circle' : 'star-filled' }] as const) {
        problem.symbols[mark.id] = { ...mark, ...patch };
        expect(request).toThrow();
      }
      problem.symbols[mark.id] = mark;
      answer.surfaces.extra = { id: 'extra', cellId, layer: 'answer', color: '#000000' };
      expect(request).toThrow();
      return initial.puzzle.cells;
    }
    expect(read(file, 'a|b')).toEqual([tool, null, null, null]);
    expect(read(renamed, '42')).toEqual([tool, null, null, null]);
    expect(read(moved, '42')).toEqual([null, tool, null, null]);
    expect(() => read(renamed, 'a|b')).toThrow();
    expect(() => read(file, 'missing')).toThrow();
  });
}
