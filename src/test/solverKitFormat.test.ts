import { expect, it } from 'vitest';
import { lattice } from '../constraints/helpers/lattice';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverSlots } from '../solver/gridSlots';
import { sdkProviders, solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { gridSlots } from '../utils/gridReferences';
import { generatePuzzlinkUrl, parsePuzzlinkUrl } from '../utils/penpaCompat';
import { createEmptyElements } from '../store/slices/elements/state';
import { createPuzzleStore } from '../store/puzzleStore';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

function example(pid: string) {
  const { store } = createRuleSession(constraintCatalog.getSchema(pid)!, true);
  return solverBoard(store.getState());
}

it('encodes all 142 native example boards and the SDK aliases', () => {
  expect(sdkProviders.size).toBe(142);
  const aliases = new Map([['balloon', 'balloon/a'], ['bdwalk', 'bdwalk/m'], ['mashu', 'masyu'], ['lightup', 'akari'], ['hashikake', 'hashi'],
    ['hebiichigo', 'hebi'], ['narrowfence', 'narrow'], ['litherslink', 'lither'], ['canalview', 'canal'], ['minesweeper', 'mines']]);
  for (const pid of sdkProviders) {
    const { grid, problem } = example(pid);
    const frame = pid === 'slalom' ? 2 : 0;
    const kind = pid === 'slalom' ? 'slalom/d' : aliases.get(pid) ?? pid;
    const prefix = 'https://puzz.link/p?' + kind + '/' + (grid.cols + frame) + '/' + (grid.rows + frame) + '/';
    expect(solverKitUrl(pid, grid, problem), pid).toContain(prefix);
  }
});

it('preserves both editor and imported circle spellings through the SDK adapter', () => {
  const { grid, problem } = example('mashu');
  const original = solverKitUrl('mashu', grid, problem);
  const circles = Object.values(problem.symbols);
  expect(circles.some(s => s.symbolType === 'circle-empty')).toBe(true);
  for (const symbol of circles) if (symbol.symbolType === 'circle-empty') symbol.symbolType = 'circle';
  expect(solverKitUrl('mashu', grid, problem)).toBe(original);
  for (const symbol of circles) symbol.symbolType = symbol.symbolType === 'circle' ? 'circle-unshade' : 'circle-shade';
  expect(solverKitUrl('mashu', grid, problem)).toBe(original);
  circles[0].symbolType = 'square';
  expect(() => solverKitUrl('mashu', grid, problem)).toThrow(UnsupportedSolverInput);
});

it('preserves empty rows, reversed outside runs and unknown Tapa runs', () => {
  const grid = { ...example('nonogram').grid, rows: 3, cols: 4 };
  const problem = createEmptyElements();
  problem.rowClues = { a: { row: 1, values: [0] }, b: { row: 2, values: [2, 1] } };
  problem.colClues = { c: { col: 0, values: [1] } };
  expect(solverKitUrl('nonogram', grid, problem)).toMatch(/\/1q12$/);
  problem.rowClues.a.values = ['?'];
  expect(() => solverKitUrl('nonogram', grid, problem)).toThrow(UnsupportedSolverInput);
  const tapa = createEmptyElements();
  const { cell } = solverSlots(grid);
  tapa.tapaClues = { one: { cellId: cell(0, 0), values: [1, '?'] }, four: { cellId: cell(0, 1), values: [1, 1, 1, 1] } };
  expect(solverKitUrl('tapa', grid, tapa)).toMatch(/\/a69p$/);
});

it('keeps unnumbered rectangle clues and rejects Hitori zeroes that encode blanks', () => {
  const { grid, problem } = example('shikaku');
  const first = Object.values(problem.numbers)[0];
  first.value = '○';
  expect(solverKitUrl('shikaku', grid, problem)).toMatch(/\/\.g3g4j$/);
  first.value = '0';
  expect(() => solverKitUrl('hitori', grid, problem)).toThrow(UnsupportedSolverInput);
});

it('distinguishes inside Kakuro triangles from external sums and rejects overlaps', () => {
  const { grid, problem } = example('kakuro');
  expect(solverKitUrl('kakuro', grid, problem)).toMatch(/\/\.4-6--3l-7l$/);
  const sums = createEmptyElements();
  sums.rowClues = { r: { row: 0, values: [3] }, s: { row: 1, values: [7] } };
  sums.colClues = { a: { col: 0, values: [4] }, b: { col: 1, values: [6] } };
  expect(solverKitUrl('kakuro', { ...grid, rows: 2, cols: 2 }, sums)).toMatch(/\/n4637$/);
  expect(() => solverKitUrl('kakuro', grid, { ...problem, rowClues: sums.rowClues })).toThrow();
});

it('round trips the regular Sudoku sample with the same row-major givens and blanks', () => {
  const { grid, problem } = example('sudoku');
  const url = 'https://puzz.link/p?sudoku/9/9/g234567894g678912378g123456234g678915678g123489123g567345678g126789123g591234567g';
  expect(solverKitUrl('sudoku', grid, problem)).toBe(url);
  const restored = parsePuzzlinkUrl(url)!;
  const clues = Object.values(restored.state.problem.numbers);
  expect(clues).toHaveLength(72);
  const before = gridSlots(grid), after = gridSlots(restored.grid);
  for (let r = 0; r < 9; ++r) for (let c = 0; c < 9; ++c) {
    const given = Object.values(problem.numbers).find(n => n.cellId === before.cell(r, c));
    expect(given === undefined).toBe(r === c);
    expect(clues.find(n => n.cellId === after.cell(r, c))?.value).toBe(given?.value);
  }
  expect(solverKitUrl('sudoku', restored.grid, restored.state.problem)).toBe(url);
  expect(generatePuzzlinkUrl(restored.grid, restored.state, 'sudoku')).toBe(url);
});

it('refuses lost clues, unknown references, holes and non-standard sudoku blocks', () => {
  const { grid, problem } = example('sudoku');
  const given = Object.values(problem.numbers)[0];
  for (const cellId of [given.cellId, 'cell-99-8']) {
    const numbers = { ...problem.numbers, copy: { ...given, cellId, id: 'copy' } };
    expect(() => solverKitUrl('sudoku', grid, { ...problem, numbers })).toThrow();
  }
  expect(() => solverKitUrl('sudoku', { ...grid, blockRows: 1, blockCols: 9 }, problem)).toThrow();
  expect(() => solverKitUrl('sudoku', { ...grid, disabledCells: [given.cellId] }, problem)).toThrow();
  const numlin = example('numlin');
  const numbers = { ...numlin.problem.numbers };
  delete numbers[Object.keys(numbers)[0]];
  expect(() => solverKitUrl('numlin', numlin.grid, { ...numlin.problem, numbers })).toThrow();
});

const unique: KitResult = { status: 'ok', solutions: '1', answerKind: 'full', engine: 'kit',
  elapsedMs: 1, kind: 'slitherlink', raw: { rows: 2, cols: 2,
    hlines: [[0, 0], [1, 0], [0, 2], [1, 2]], vlines: [[0, 0], [0, 1], [2, 0], [2, 1]] } };

it('uses scoped slots for colliding cell, edge and vertex keys and preserves the source', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const numbers = Object.fromEntries(b.rows.flat().map((cellId, index) => {
    const id = 'n' + index;
    return [id, { ...state.puzzle.problem.numbers.n0, id, cellId, value: '2' }];
  }));
  store.setState({ puzzle: { ...state.puzzle, problem: { ...state.puzzle.problem, numbers } } });
  const view = solverBoard(store.getState());
  const url = solverKitUrl('slither', view.grid, view.problem);
  const read = parsePuzzlinkUrl(url)!;
  expect(Object.values(read.state.problem.numbers).map(n => n.value)).toEqual(['2', '2', '2', '2']);
  const { answer } = view.result(solverKitResult('slither', view.grid, view.problem, unique));
  expect(Object.values(answer!.lines)).toHaveLength(8);
  expect(Object.values(answer!.lines)).toContainEqual(expect.objectContaining({
    edgeId: 'a|b', from: 'a|b', to: 'c', fromType: 'vertex', toType: 'vertex',
  }));
  expect(store.getState().puzzle.problem.numbers.n0.cellId).toBe('a|b');
  expect(view.matches(store.getState())).toBe(true);
});

it('does not expose guesses or a contradictory full answer', () => {
  const { grid, problem } = example('numlin');
  const data = { width: 3, height: 3, links: [2, 10, 8, 2, 10, 8, 2, 10, 8] };
  const response: KitResult = { ...unique, kind: 'numlin', engine: 'numlin', raw: { answer: data } };
  const solve = (result: KitResult) => solverKitResult('numlin', grid, problem, result);
  expect(solve(response).answer).toBeDefined();
  for (const solutions of ['2+', '?'] as const) {
    const partial = solve({ ...response, solutions, answerKind: 'example' });
    expect(partial.status).toBe(solutions === '2+' ? 'multiple' : 'timeout');
    expect(partial.answer).toBeUndefined();
    expect(partial.partialAnswer).toBeUndefined();
  }
  data.links[0] = 0;
  expect(() => solve(response)).toThrow(InvalidSolverOutput);
  data.links.fill(0);
  expect(() => solve(response)).toThrow(InvalidSolverOutput);
});

it('sends only standard Sudoku blocks to solver-kit, by resolved membership', () => {
  const base = example('sudoku').grid;
  for (const size of [4, 6, 9, 16, 25]) {
    const grid = { ...base, rows: size, cols: size, blockRows: undefined, blockCols: undefined };
    const problem = createEmptyElements();
    const url = solverKitUrl('sudoku', grid, problem);
    const slots = gridSlots(grid);
    const h = size === 6 ? 2 : Math.sqrt(size), w = size / h;
    const roomMap: Record<string, number> = {};
    for (let r = size - 1; r >= 0; --r) for (let c = size - 1; c >= 0; --c) {
      roomMap[slots.cell(r, c)] = 55 - (Math.floor(r / h) * h + Math.floor(c / w)) * 9;
    }
    expect(solverKitUrl('sudoku', grid, { ...problem, roomMap })).toBe(url);
    delete roomMap[slots.cell(0, 0)];
    expect(() => solverKitUrl('sudoku', grid, { ...problem, roomMap })).toThrow(UnsupportedSolverInput);
  }
  const problem = createEmptyElements();
  for (const [rows, cols, blockRows, blockCols] of [[6,6,3,2], [8,8,2,4], [4,6,2,2]]) {
    expect(() => solverKitUrl('sudoku', { ...base, rows, cols, blockRows, blockCols }, problem)).toThrow(UnsupportedSolverInput);
  }
});
