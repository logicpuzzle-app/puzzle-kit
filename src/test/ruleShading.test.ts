import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/shading-set.json';
import neighbors from '../../e2e/fixtures/cell-visits.json';
import turns from '../../e2e/fixtures/vertex-turns.json';
import rectangles from '../../e2e/fixtures/rectangle-sides.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { roomPack } from '../../e2e/fixtures/room-relations';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { boardPlan } from '../rule-kit/boardPlan';
import { solverBoard } from '../rule-kit/solverBoard';
import { attachRuntime, filters, importRows } from '../rules/database';
import { createEmptyElements } from '../store/slices/elements/state';
import { lattice } from '../constraints/helpers/lattice';

const runtime = readRuleRuntime(fixture, puzzleKitHost);
const [installed] = runtime.programs;
const { constraints } = installed;
const [record] = fixture.records;
const sample = record.boardSample;
const example = () => createProgramSession(installed, 'Any label', true).store;
const cell = { layer: 'problem', position: 'center', size: 'large', color: '#000000' } as const;

it('binds by the complete set even when the label, key, order and imported preview change', () => {
  const file = { ...record, name: 'A copy', recordId: 'rule-9988',
    boardSample: { ...sample, cells: Array(9).fill(null) },
    solver: { ...record.solver, constraints: [...record.solver.constraints].reverse() } };
  const rows = importRows(file);
  expect(rows[0].board).toBeUndefined();
  const [row] = attachRuntime({ rows, source: 'file' }, runtime).rows;
  expect(row.binding).toBeNull();
  expect(row.board?.sample).toEqual(sample);
  expect(row.program).toBe(installed);
  expect(row.changes).toEqual([]);
  expect([filters.builtin(row), filters.manualFilter(row), filters.solver(row)]).toEqual([true, false, true]);

  const other = importRows(JSON.parse(JSON.stringify(record).replaceAll('"eight"', '"orthogonal"')));
  const [unbound] = attachRuntime({ source: 'file', rows: other }, runtime).rows;
  expect(unbound.program).toBeUndefined();
  expect(filters.builtin(unbound)).toBe(false);
  expect(() => readRuleRuntime({ ...fixture, records: [{ ...record,
    player: { layers: ['line'] } }] }, puzzleKitHost)).toThrow();
});

it('offers only representable inputs and validates the entire preview before loading any clues', () => {
  expect(boardPlan([...constraints, { type: 'tool', tool: 'arrow-number' }])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'output', layer: 'line' }])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'relation', operator: 'other' }])).toBeUndefined();
  for (const input of [{ ...sample, w: 4 }, { ...sample, outside: [] }, { h: 0, w: 2, cells: [] },
    ...[9, -1, '1', 'one-plus', 1.2].map(value => ({ h: 1, w: 1, cells: [value] }))]) {
    expect(boardPlan(constraints, input)?.sample).toBeUndefined();
  }
  const old = readRuleRuntime({ ...fixture, records: [{ ...record, boardSample: undefined }] }, puzzleKitHost);
  expect(() => createProgramSession(old.programs[0], 'Old pack', true)).toThrow();
  expect(createProgramSession(old.programs[0], 'Old pack').store.getState().grid).toMatchObject({ rows: 8, cols: 8 });
});

it('isolates examples and drafts and rejects extra, overlapping or out-of-range marks', () => {
  const store = example();
  const start = store.getState();
  expect(start.canUndo()).toBe(false);
  expect(programRequest(constraints, start, 'check').puzzle).toEqual(sample);
  const [clue] = Object.values(start.puzzle.problem.numbers);
  const verify = () => programRequest(constraints, store.getState(), 'judge');
  for (const value of ['9', '-2', '1+', '02', '8 ']) {
    store.getState().updateNumber(clue.id, value);
    expect(verify().puzzle.cells[4]).toBe(8);
    // Malformed imports must still fail at the worker boundary even if the
    // editor prevents those values from being typed.
    const problem = { ...start.puzzle.problem, numbers: { [clue.id]: { ...clue, value } } };
    expect(() => programRequest(constraints, { ...start, puzzle: { ...start.puzzle, problem } }, 'judge')).toThrow();
  }
  store.getState().updateNumber(clue.id, '?');
  expect(verify().puzzle.cells[4]).toBe('question');
  store.getState().updateNumber(clue.id, '0');
  expect(verify().puzzle.cells[4]).toBe(0);
  const view = solverBoard(start);
  const original = Object.values(view.problem.numbers)[0];
  const duplicate = { ...view.problem, numbers: { ...view.problem.numbers, copy: { ...original, id: 'copy' } } };
  expect(() => prepareRuleBoard(constraints, view.grid, duplicate)).toThrow();
  const extra = { ...cell, layer: 'answer' as const, cellId: clue.cellId, value: '8' };
  expect(store.getState().addNumber(extra)).toBe('');
  const answer = { ...start.puzzle.answer, numbers: { invalid: { ...extra, id: 'invalid' } } };
  expect(() => programRequest(constraints, { ...start, puzzle: { ...start.puzzle, answer } }, 'judge')).toThrow();
  expect(programRequest(constraints, example().getState(), 'judge').puzzle).toEqual(sample);
});

it.each([0, 8, 'question', 'one-plus', 'gray'])('protects %s in a white-clue set and rejects contradictory results', value => {
  const cs = [...constraints, { type: 'tool', tool: 'one-plus' } as const, { type: 'tool', tool: 'gray' } as const].reverse();
  const board = boardPlan(cs, { h: 1, w: 2, cells: [null, value] });
  const store = createProgramSession({ ...installed, constraints: cs, board }, 'Changed name', true).store;
  const state = store.getState();
  const [clue] = [...Object.values(state.puzzle.problem.numbers), ...Object.values(state.puzzle.problem.surfaces)];
  const mark = { layer: 'answer', color: '#000', cellId: clue.cellId } as const;
  expect(state.addSurface(mark)).toBe('');
  expect(state.addSurface({ ...mark, displayMode: 'dot' })).toBe('');
  expect(state.canUndo()).toBe(false);
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(cs, view.grid, view.problem);
  expect(result({ status: 'unique', facts: { shade: [1, 0] } }).status).toBe('solved');
  expect(() => result({ status: 'unique', facts: { shade: [1, 1] } })).toThrow('Shaded white clue');
  expect(() => result({ status: 'multiple', facts: { shade: [null, 1] } })).toThrow('Shaded white clue');
  // Already contradictory player data must still reach the checker unchanged.
  const answer = { ...state.puzzle.answer, surfaces: { old: { id: 'old', ...mark } } };
  const imported = { ...state, puzzle: { ...state.puzzle, answer } };
  expect(programRequest(cs, imported, 'check').state.shade).toEqual([null, 1]);
  expect(programRequest(cs, imported, 'judge').state.shade).toEqual([0, 1]);
});

it('restores the covered answer including its original identity in one undo', () => {
  const store = example();
  const state = store.getState();
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
  const cellId = board!.cell(0, 0)!.id;
  const mark = { cellId, layer: 'answer', color: '#000' } as const;
  const id = state.addSurface(mark);
  expect(id).not.toBe('');
  const next = state.addNumber({ ...cell, cellId, value: '?' });
  expect(next).not.toBe('');
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(state.addSurface(mark)).toBe('');
  state.undo();
  expect(store.getState().puzzle.answer.surfaces).toEqual({ [id]: { ...mark, id } });
  expect(store.getState().puzzle.problem.numbers[next]).toBeUndefined();
  state.redo();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(store.getState().puzzle.problem.numbers[next]).toMatchObject({ id: next, cellId, value: '?' });
});

it('allows a number to be shaded with the same tools when whiteClues is absent', () => {
  const cs = constraints.filter(c => c.type !== 'rule' || c.rule.type !== 'whiteClues');
  const board = boardPlan(cs, sample);
  const store = createProgramSession({ ...installed, constraints: cs, board }, 'Same tools', true).store;
  const state = store.getState();
  const [{ cellId }] = Object.values(state.puzzle.problem.numbers);
  expect(state.addSurface({ cellId, layer: 'answer', color: '#000' })).not.toBe('');
  expect(programRequest(cs, store.getState(), 'check').state.shade![4]).toBe(1);
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(cs, view.grid, view.problem);
  expect(Object.values(result({ status: 'unique', facts: { shade: Array(9).fill(1) } }).answer!.surfaces)).toHaveLength(9);
});

it('uses the current board and kind when a cell, vertex and edge share a key', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  expect(useTopology && topology?.vertices.has('a|b') && topology.edges.has('a|b')).toBe(true);
  const problem = createEmptyElements(), answer = createEmptyElements();
  problem.numbers.clue = { ...cell, id: 'clue', cellId: 'cell-0-0', value: '2' };
  answer.surfaces.black = { id: 'black', cellId: 'a|b', color: '#000', layer: 'answer' };
  answer.surfaces.white = { id: 'white', cellId: 'A', color: '#000', layer: 'answer', displayMode: 'dot' };
  const state = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
  const partial = programRequest(constraints, state, 'check');
  expect(partial.puzzle.cells).toEqual([null, 2, null, null]);
  expect(partial.state.shade).toEqual([1, null, 0, null]);
  expect(programRequest(constraints, state, 'judge').state.shade).toEqual([1, 0, 0, 0]);
  const moved = { ...topology!, cells: new Map(topology!.cells) };
  // Reflect the logical row order, retaining every incidence and identity.
  for (const [id, item] of moved.cells) {
    const [r, c] = item.index!;
    if (r === null || c === null) throw Error('Expected a rectangular cell index');
    moved.cells.set(id, { ...item, index: [1 - r, c], row: 1 - r });
  }
  expect(() => programRequest(constraints, { ...state, topology: moved }, 'check')).toThrow();
  const ys = [...moved.vertices.values()].map(v => v.position.y);
  const reflect = (point: { x: number; y: number }) =>
    ({ x: point.x, y: Math.min(...ys) + Math.max(...ys) - point.y });
  for (const [id, item] of moved.cells) {
    moved.cells.set(id, { ...item, center: reflect(item.center), baseCenter: item.baseCenter && reflect(item.baseCenter) });
  }
  moved.vertices = new Map(topology!.vertices);
  for (const [id, v] of moved.vertices) {
    moved.vertices.set(id, { ...v, position: reflect(v.position), basePosition: v.basePosition && reflect(v.basePosition) });
  }
  const atVertex = (source: typeof state) => {
    const marks = createEmptyElements();
    marks.symbols.mark = { id: 'mark', pointType: 'vertex', symbolType: 'vertex-count-2',
      cellId: 'a|b', layer: 'problem', color: '#000', size: 'large', rotation: 0 };
    return programRequest([
      { type: 'tool', tool: 'vertex-side-count' }, { type: 'rule', rule: { type: 'vertexCount' } },
      { type: 'output', layer: 'shade' }, { type: 'action', action: 'shade' },
    ], { ...source, puzzle: { ...source.puzzle, problem: marks } }, 'check').puzzle.vertexClues;
  };
  expect(atVertex(state)).toEqual([2, null, null, null, null, null, null, null, null]);
  expect(atVertex({ ...state, topology: moved })).toEqual([null, null, null, null, null, null, 2, null, null]);
  const cellLoop = readRuleRuntime(neighbors, puzzleKitHost).programs[0].constraints;
  const cellPath = (source: typeof state) => {
    const marks = createEmptyElements();
    marks.lines.segment = { id: 'segment', layer: 'answer', lineTarget: 'cell', edgeId: 'border / 1',
      from: 'a|b', fromType: 'cell', to: 'cell-0-0', toType: 'cell', style: 'solid', thickness: 'normal', color: '#1155aa' };
    return programRequest(cellLoop, { ...source, puzzle: { ...source.puzzle, answer: marks } }, 'judge').state;
  };
  expect(cellPath(state)).toEqual({ line: [1, 0, 0, 0] });
  expect(cellPath({ ...state, topology: moved })).toEqual({ line: [0, 1, 0, 0] });
  const rectangle = readRuleRuntime(rectangles, puzzleKitHost).programs[0].constraints;
  const divider = (source: typeof state) => {
    const marks = createEmptyElements();
    marks.lines.stroke = { id: 'stroke', layer: 'answer', lineTarget: 'edge', edgeId: 'border / 1',
      from: 'c', fromType: 'vertex', to: 'a', toType: 'vertex', style: 'solid', thickness: 'normal', color: '#1155aa' };
    return programRequest(rectangle, { ...source, puzzle: { ...source.puzzle, answer: marks } }, 'judge').state;
  };
  expect(divider(state)).toEqual({ border: [1, 0, 0, 0] });
  expect(divider({ ...state, topology: moved })).toEqual({ border: [0, 1, 0, 0] });
  const rooms = readRuleRuntime(roomPack(), puzzleKitHost).programs[0];
  const marks = createEmptyElements();
  const edge = { id: 'same', layer: 'problem', lineTarget: 'edge', edgeId: 'border / 1',
    from: 'c', fromType: 'vertex', to: 'a', toType: 'vertex', style: 'solid', thickness: 'normal', color: '#000' } as const;
  marks.lines.same = edge;
  const inspect = (source: typeof state) => programRequest(rooms, { ...source, puzzle: { problem: marks, answer } }, 'check');
  expect(inspect(state).puzzle.borders).toEqual([1, 0, 0, 0]);
  expect(inspect(state).state.shade).toEqual([1, null, 0, null]);
  expect(inspect({ ...state, topology: moved }).puzzle.borders).toEqual([0, 1, 0, 0]);
  expect(inspect({ ...state, topology: moved }).state.shade).toEqual([0, null, 1, null]);
  for (const bad of [{ edgeId: 'edge-0-1' }, { from: 'vertex-0-1' }, { to: 'a|b' }, { fromType: 'cell' as const }]) {
    marks.lines.same = { ...edge, ...bad };
    expect(() => inspect(state)).toThrow();
  }
  const loop = readRuleRuntime(turns, puzzleKitHost).programs[0].constraints;
  const turnLine = (source: typeof state) => {
    const marks = createEmptyElements();
    marks.lines.top = { id: 'top', layer: 'answer', lineTarget: 'edge', edgeId: 'a|b',
      from: 'a|b', fromType: 'vertex', to: 'c', toType: 'vertex', style: 'solid', thickness: 'normal', color: '#1155aa' };
    return programRequest(loop, { ...source, puzzle: { ...source.puzzle, answer: marks } }, 'judge').state;
  };
  expect(turnLine(state)).toEqual({ vertexLine: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  expect(turnLine({ ...state, topology: moved })).toEqual({ vertexLine: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] });
  const current = programRequest(constraints, { ...state, topology: moved }, 'check');
  expect(current.state.shade).toEqual([0, null, 1, null]);
  expect(current.puzzle.cells).toEqual([null, null, null, 2]);
  for (const cellId of ['cell-1-1', ' a|b', 'a|b ', 'A']) {
    answer.surfaces.black.cellId = cellId;
    expect(() => programRequest(constraints, state, 'check')).toThrow();
  }
  answer.surfaces.black.cellId = 'a';
  expect(programRequest(constraints, state, 'check').state.shade).toEqual([null, null, 0, 1]);
  expect(() => programRequest(constraints, { ...state, topology: null }, 'check')).toThrow();
});

const backend = process.env.RULE_KIT_TEST_ENGINE;
function run(request: object) {
  const res = spawnSync(backend!, ['request'], { input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 10000 });
  expect(res.status, res.error?.message ?? res.stderr).toBe(0);
  return JSON.parse(res.stdout.trim());
}

it.runIf(!!backend)('checks installed examples, solves them, submits the restored marks and detects a changed answer', () => {
  const pack = readRuleRuntime(JSON.parse(readFileSync('public/rule-engine/manifest.json', 'utf8')), puzzleKitHost);
  let count = 0, rooms = 0, fixed = 0, vertices = 0, stars = 0, boundaries = 0, arrows = 0, digits = 0, paths = 0, shadedPaths = 0;
  for (const program of pack.programs) {
    if (!program.board || pack.adapters.resolve(program.constraints, puzzleKitHost, program.doc)) continue;
    const { constraints: cs, name } = program;
    const state = createProgramSession(program, name, true).store.getState();
    const view = solverBoard(state, program);
    const { request, result } = prepareRuleBoard(program, view.grid, view.problem);
    expect(request.puzzle, name).toEqual(program.board.sample);
    const initial = programRequest(program, state, 'check');
    expect(run(initial), name).toMatchObject({ ok: true });
    const solution = view.result(result(run(request)));
    expect(solution.status, name).toBe('solved');
    const answer = solution.answer!;
    const answered = { ...state, puzzle: { ...state.puzzle, answer } };
    expect(run(programRequest(program, answered, 'judge')), name).toMatchObject({ solved: true });
    const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
    const ids = board!.rows.flat();
    const clues: string[] = [];
    const plan = program.board;
    if (plan.relation && plan.answer === 'path') {
      const { h, w, vertexClues } = request.puzzle;
      const marked = vertexClues?.filter(c => c !== null).length ?? 0;
      const slots = plan.joinMarks ? marked * (marked - 1) / 2 :
        plan.path === 'vertexLine' ? (h + 1) * w + (w + 1) * h : h * (w - 1) + w * (h - 1);
      const given = plan.path === 'border' && plan.region ? request.puzzle.borders : undefined;
      expect(initial.state, name).toEqual({ [plan.path]: Array.from({ length: slots }, (_, i) => given?.[i] ? 1 : null) });
    } else if (plan.relation) {
      const fields: Partial<Record<'shade' | 'value', (number | null)[]>> = initial.state;
      const layer = plan.answer === 'number' || plan.answer === 'arrows' ? fields.value : fields.shade;
      if (!layer) throw Error('Missing relation answer layer for ' + name);
      expect(layer, name).toHaveLength(ids.length);
      if (plan.answer === 'number') {
        expect(layer, name).toEqual(request.puzzle.cells.map(c => {
          if (plan.symbolReading === 'wall-arrows' && typeof c === 'string') return 0;
          if (c === null) return plan.digits.sites === 'circles' || plan.digits.sites === 'stones' ? 0 : null;
          if (typeof c === 'number') return plan.digits.blank === 23 && c >= 23 ? c + 1 : c;
          if (['unused', 'wall', 'cross', 'no-number'].includes(c)) return 0;
          if (c === 'question' && plan.numeric?.clueFrame === 'black') return 0;
          if (c.startsWith('gray:')) return Number(c.slice(5));
          if (['question', 'stone', 'circle', 'some-number', 'gray'].includes(c) ||
              /^(?:room|product):[1-9]\d*$/.test(c)) return null;
          throw Error('Unrecognized sample hint in ' + name);
        }));
      } else if (plan.answer === 'tiles') {
        expect(layer, name).toEqual(request.puzzle.cells.map(c => c === null ? null : 0));
      } else if (plan.answer === 'arrows') {
        expect(layer, name).toEqual(request.puzzle.cells.map(c =>
          c === null || c === 'question' ? null : ['up', 'right', 'down', 'left'].indexOf(String(c)) + 1));
      }
      ids.forEach((id, slot) => {
        if (layer[slot] !== null) clues.push(id);
      });
    }
    // An imported mark on a locked clue is rejected before the provider
    // sees it. Also submit a genuine wrong answer on an editable cell.
    const cellId = ids.find(id => !clues.includes(id))!;
    expect(cellId, name).toBeDefined();
    if (clues.length) {
      const overlap = structuredClone(answer);
      if (program.board.answer === 'number') {
        overlap.numbers.added = { id: 'added', layer: 'answer', color: '#1155aa', cellId: clues[0],
          position: 'center', value: '1', size: 'large' };
      } else if (plan.answer === 'tiles' || plan.answer === 'arrows') {
        overlap.symbols.added = { id: 'added', layer: 'answer', color: '#1155aa', cellId: clues[0],
          symbolType: plan.answer === 'arrows' ? 'arrow_B' : 'triangle-nw', pointType: 'cell', rotation: 0, size: 'large' };
      } else overlap.surfaces.added = { id: 'added', layer: 'answer', color: '#000', cellId: clues[0] };
      const invalid = { ...state, puzzle: { ...state.puzzle, answer: overlap } };
      expect(() => programRequest(program, invalid, 'judge'), name).toThrow();
    }
    const changedAnswer = structuredClone(answer);
    if (program.board.answer === 'path') {
      const [line] = Object.values(answer.lines);
      expect(line, name).toBeDefined();
      delete changedAnswer.lines[line.id];
      paths++;
      if (program.board.shade) {
        const [black] = Object.values(answer.surfaces);
        expect(black, name).toBeDefined();
        const unshaded = structuredClone(answer);
        delete unshaded.surfaces[black.id];
        const erased = { ...state, puzzle: { ...state.puzzle, answer: unshaded } };
        expect(run(programRequest(cs, erased, 'check')), name).toMatchObject({ ok: true });
        expect(run(programRequest(cs, erased, 'judge')), name).toMatchObject({ solved: false });
        expect(run(programRequest([...cs].reverse(), answered, 'judge')), name).toMatchObject({ solved: true });
        shadedPaths++;
      }
    } else if (program.board.answer === 'number') {
      const placed = Object.values(answer.numbers).find(n => !clues.includes(n.cellId));
      if (placed) delete changedAnswer.numbers[placed.id];
      else {
        // In sparse examples the givens can supply every required number.
        // Prove that a genuine entry on a blank changes the verdict.
        expect(program.board.digits.blank, name).toBeDefined();
        expect(run(programRequest(program, state, 'judge')), name).toMatchObject({ solved: true });
        changedAnswer.numbers.added = { id: 'added', layer: 'answer', color: '#1155aa', cellId,
          position: 'center', value: String(program.board.digits.min), size: 'large' };
      }
      digits++;
    } else if (plan.answer === 'tiles' || plan.answer === 'arrows') {
      const placed = Object.values(answer.symbols).find(s =>
        !clues.includes(s.cellId) && s.symbolType !== 'cross' && s.symbolType !== 'triangle-white');
      if (!placed) throw Error('Missing editable answer symbol for ' + name);
      delete changedAnswer.symbols[placed.id];
    } else if (program.board.answer === 'star') {
      const mark = Object.values(answer.symbols).find(s => s.cellId === cellId);
      if (mark) delete changedAnswer.symbols[mark.id];
      else changedAnswer.symbols.added = { id: 'added', cellId, layer: 'answer', pointType: 'cell',
        symbolType: 'star-filled', rotation: 0, size: 'large', color: '#000' };
      stars++;
    } else {
      const mark = Object.values(answer.surfaces).find(s => s.cellId === cellId);
      if (mark) delete changedAnswer.surfaces[mark.id];
      else changedAnswer.surfaces.added = { id: 'added', layer: 'answer', color: '#000', cellId };
    }
    const changed = { ...state, puzzle: { ...state.puzzle, answer: changedAnswer } };
    expect(run(programRequest(program, changed, 'judge')), name).toMatchObject({ solved: false });
    count++;
    if (program.board.region) rooms++;
    if (program.board.typedEdges) boundaries++;
    if (program.board.areaArrow) arrows++;
    if (program.board.fixed.length) fixed++;
    if (program.board.vertices.length) vertices++;
  }
  expect(rooms).toBeGreaterThanOrEqual(15);
  expect(fixed).toBeGreaterThanOrEqual(3);
  expect(vertices).toBeGreaterThanOrEqual(3);
  expect(stars).toBeGreaterThanOrEqual(1);
  expect(boundaries).toBeGreaterThanOrEqual(1);
  expect(arrows).toBeGreaterThanOrEqual(1);
  expect(digits).toBeGreaterThanOrEqual(18);
  expect(paths).toBeGreaterThanOrEqual(7);
  expect(shadedPaths).toBeGreaterThanOrEqual(3);
  expect(count).toBeGreaterThanOrEqual(47);
}, 120000);
