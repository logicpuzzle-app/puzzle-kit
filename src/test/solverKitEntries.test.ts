import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { solverSlots } from '../solver/gridSlots';

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType: 'square' as const,
  rows: 2, cols: 2, marginTop: 1, marginLeft: 2 };
const slots = solverSlots(grid);
const text = (x: number, y: number, data?: string) =>
  ({ x, y, item: data === undefined ? 'dot' : { kind: 'text', data }, color: 'green' });
const result = (kind: string, data: ReturnType<typeof text>[], size = 2): KitResult =>
  ({ kind, engine: 'cspuz', status: 'ok', solutions: '1', answerKind: 'full', elapsedMs: 4,
    raw: { board: { height: size, width: size, data } } });
const hint = (id: string, cellId: string, value: string) => ({ id, cellId, value,
  position: 'center' as const, color: '#000000', size: 'large' as const, layer: 'problem' as const });

it('separates the four outside sides and the inner givens, accepting only playable SDK positions', () => {
  const p = createEmptyElements();
  p.colClues = { x: { col: 0, side: 'top', values: [2] }, y: { col: 0, side: 'bottom', values: [1] } };
  p.rowClues = { x: { row: 1, side: 'right', values: [2] }, y: { row: 1, side: 'left', values: [1] } };
  p.numbers.x = hint('x', slots.cell(0, 1), '2');
  const pid = 'skyscrapers';
  expect(solverKitUrl(pid, grid, p)).toMatch(/2g1h1g2g2h$/);
  const data = [text(3, 3, '1'), text(3, 5, '2'), text(5, 5, '1')];
  const solve = (r: KitResult) => solverKitResult(pid, grid, p, r);
  const answer = solve(result(pid, data, 4)).answer!;
  expect(Object.values(answer.numbers).map(n => [n.cellId, n.value])).toEqual([
    [slots.cell(0, 0), '1'], [slots.cell(1, 0), '2'], [slots.cell(1, 1), '1'],
  ]);
  expect(() => solve(result(pid, data))).toThrow(InvalidSolverOutput);
  for (const extra of [text(5, 3, '1'), data[0], text(4, 5, '1'), text(5, 3), text(5, 3, '3')]) {
    expect(() => solve(result(pid, [...data, extra], 4))).toThrow(InvalidSolverOutput);
  }
  expect(() => solve(result(pid, [...data, text(1, 1, '1')], 4))).toThrow();
  p.colClues.z = { ...p.colClues.y };
  expect(() => solverKitUrl(pid, grid, p)).toThrow(UnsupportedSolverInput);
});

it('reads Japanese Sums digits and blocks without filling missing cells or overwriting a printed number', () => {
  const p = createEmptyElements();
  const pid = 'japanesesums', kind = 'japanese_sums';
  p.numbers.n = hint('n', slots.cell(0, 0), '1');
  p.ruleParameters = { sumDigits: 2 };
  p.rowClues = { x: { row: 0, side: 'left', values: [], text: '3' } };
  const block = (x: number, y: number) => ({ ...text(x, y), item: 'block' });
  const data = [text(3, 1, '2'), block(1, 3), block(3, 3)];
  const solve = (r: KitResult) => solverKitResult(pid, grid, p, r);
  const answer = solve(result(kind, data)).answer!;
  expect(Object.values(answer.numbers)).toMatchObject([{ cellId: slots.cell(0, 1), value: '2' }]);
  expect(Object.values(answer.surfaces)).toHaveLength(2);
  const partial = solve({ ...result(kind, [data[1]]), answerKind: 'common', solutions: '2+' });
  expect(Object.values(partial.partialAnswer!.surfaces)).toHaveLength(1);
  expect(partial.partialAnswer!.numbers).toEqual({});
  for (const bad of [data.slice(1), [...data, data[0]], [...data, block(1, 1)], [...data, text(1, 1, '1')],
    [text(3, 1, '3'), ...data.slice(1)], [text(3, 1, '1'), ...data.slice(1)],
    [text(3, 1), ...data.slice(1)], [block(2, 1), ...data.slice(1)]])
    expect(() => solve(result(kind, bad))).toThrow(InvalidSolverOutput);
  expect(() => solve(result('doppelblock', data))).toThrow(InvalidSolverOutput);
  p.rowClues.y = { ...p.rowClues.x };
  expect(() => solverKitUrl(pid, grid, p)).toThrow(UnsupportedSolverInput);
});

it('keeps confirmed blanks distinct from unknowns and never guesses missing digits', () => {
  const pid = 'sukoro', p = createEmptyElements();
  const solve = (r: KitResult) => solverKitResult(pid, grid, p, r);
  const digit = text(3, 3, '1'), blank = text(1, 3);
  const full = result(pid, [digit, blank]);
  expect(() => solve(full)).toThrow(InvalidSolverOutput);
  const common = { ...full, answerKind: 'common' as const, solutions: '2+' as const };
  const out = solve(common);
  expect(out.status).toBe('multiple');
  expect(Object.values(out.partialAnswer!.surfaces)).toMatchObject([{ displayMode: 'dot', cellId: slots.cell(1, 0) }]);
  expect(Object.values(out.partialAnswer!.numbers)).toMatchObject([{ value: '1', cellId: slots.cell(1, 1) }]);
  expect(solve({ ...common, answerKind: 'example' }).partialAnswer).toBeUndefined();
  p.numbers.a = hint('a', slots.cell(0, 0), '2');
  for (const extra of [blank, digit, text(1, 3, '1'), text(1, 1), text(1, 1, '1'), text(3, 1, '5'),
    { ...blank, item: 'cross' }]) {
    expect(() => solve({ ...result(pid, [digit, blank, extra]), solutions: '2+', answerKind: 'common' }))
      .toThrow(InvalidSolverOutput);
  }
});

it('does not treat unmarked Bosanowa cells or crossed Putteria cells as answer targets', () => {
  for (const pid of ['bosanowa', 'putteria']) {
    const problem = createEmptyElements();
    problem.symbols.s = { ...hint('s', slots.cell(0, 0), ''), symbolType: pid === 'putteria' ? 'cross' : 'circle',
      pointType: 'cell', rotation: 0 };
    const data = [text(pid === 'putteria' ? 1 : 3, 1, '1')];
    expect(() => solverKitResult(pid, grid, problem, { ...result(pid, data), solutions: '2+', answerKind: 'common' }))
      .toThrow(InvalidSolverOutput);
  }
});

it('formats required labels only on an explicit and complete SDK occupancy mask', () => {
  const problem = createEmptyElements();
  const required = (column: number) => ({ id: 'q' + column, cellId: slots.cell(0, column),
    layer: 'problem' as const, color: '#000000', pointType: 'cell' as const,
    symbolType: 'text-clue:?', size: 'large' as const, rotation: 0 });
  problem.symbols = { q0: required(0), q1: required(1) };
  const pid = 'sukoro';
  const labels = [1, 3].map(x => ({ ...text(x, 1, '?'), color: 'black' }));
  const data = [...labels, text(1, 3), text(3, 3, '1')];
  const solve = (r: KitResult) => solverKitResult(pid, grid, problem, r);
  const unique = result(pid, data);
  const numbers = (a: typeof problem) => new Map(Object.values(a.numbers).map(n => [n.cellId, n.value]));
  expect(numbers(solve(unique).answer!)).toEqual(new Map([[slots.cell(0, 0), '1'],
    [slots.cell(0, 1), '2'], [slots.cell(1, 1), '1']]));
  const common = solve({ ...unique, solutions: '2+', answerKind: 'common' });
  expect(numbers(common.partialAnswer!)).toEqual(new Map([[slots.cell(1, 1), '1']]));
  for (const altered of [data.slice(1), data.slice(0, -1), [...data, labels[0]], [...data, text(1, 1, '1')],
    [...data, { ...text(1, 3, '?'), color: 'black' }]]) {
    expect(() => solve(result(pid, altered))).toThrow(InvalidSolverOutput);
  }
});

it('separates SDK letter ordinals, known blanks and unreported cells on a four-sided board', () => {
  const pid = 'easyasabc', p = createEmptyElements();
  p.ruleParameters = { abcSize: 1 };
  p.colClues = { side: { col: 0, side: 'bottom', values: [], text: 'A' } };
  p.rowClues = { side: { row: 1, side: 'right', values: [], text: 'A' } };
  p.numbers.x = hint('x', slots.cell(0, 0), 'A');
  expect(solverKitUrl(pid, grid, p)).toMatch(/easyasabc\/2\/2\/1\/h1j11i$/);
  const cells = [text(5, 3), text(3, 5), text(5, 5, 'A')];
  const solve = (r: KitResult) => solverKitResult(pid, grid, p, r);
  const a = solve(result(pid, cells, 4)).answer!;
  expect(Object.values(a.numbers)).toMatchObject([{ cellId: slots.cell(1, 1), value: 'A' }]);
  expect(Object.values(a.surfaces)).toMatchObject([
    { cellId: slots.cell(0,1), displayMode: 'dot' }, { cellId: slots.cell(1,0), displayMode: 'dot' },
  ]);
  const subset = result(pid, cells.slice(0, 1), 4);
  expect(() => solve(subset)).toThrow(InvalidSolverOutput);
  const shared = solve({ ...subset, solutions: '2+', answerKind: 'common' }).partialAnswer!;
  expect(Object.values(shared.surfaces)).toHaveLength(1);
  expect(shared.numbers).toEqual({});
  for (const other of ['B','1','AA','a','']) {
    expect(() => solve(result(pid, cells.with(2, text(5, 5, other)), 4))).toThrow(InvalidSolverOutput);
  }
  expect(() => solve(result(pid, cells.with(0, { ...text(5, 3), item: 'block' }), 4))).toThrow(InvalidSolverOutput);
  expect(() => solve(result(pid, cells.with(1, text(1, 5)), 4))).toThrow(InvalidSolverOutput);
  p.rowClues.side.text = 'B';
  expect(() => solverKitUrl(pid, grid, p)).toThrow(UnsupportedSolverInput);
});

it('requires an explicit digit or black block on every unprinted Doppelblock cell', () => {
  const pid = 'doppelblock', p = createEmptyElements(), b = { ...grid, rows: 3, cols: 3 };
  p.colClues = { x: { col: 0, values: [1] } };
  p.rowClues = { y: { row: 0, values: [0] } };
  expect(solverKitUrl(pid, b, p)).toMatch(/doppelblock\/3\/3\/1h0h$/);
  const data = Array.from([0,0,1, 1,0,0, 0,1,0], (value, slot) => {
    const x = 3 + 2 * (slot % 3), y = 3 + 2 * Math.floor(slot / 3);
    return value ? text(x, y, '1') : { ...text(x, y), item: 'block' };
  });
  const solve = (r: KitResult) => solverKitResult(pid, b, p, r);
  const valid = solve(result(pid, data, 4)).answer!;
  expect(Object.values(valid.surfaces)).toHaveLength(6);
  expect(Object.values(valid.numbers)).toHaveLength(3);
  const first = Object.values(valid.surfaces)[0];
  expect(first.cellId).toBe(solverSlots(b).cell(0, 0));
  expect(first.displayMode).not.toBe('dot');
  for (const extra of [text(3, 3), text(3, 3, '2'), text(1, 3, '1'), data[1]]) {
    expect(() => solve(result(pid, data.with(0, extra), 4))).toThrow(InvalidSolverOutput);
  }
  p.rowClues.y.side = 'right';
  expect(() => solverKitUrl(pid, b, p)).toThrow(UnsupportedSolverInput);
  expect(() => solverKitUrl(pid, grid, createEmptyElements())).toThrow(UnsupportedSolverInput);
});

it('accepts Roma arrows only on blank cells or questions, never on printed arrows or goals', () => {
  const pid = 'roma', p = createEmptyElements();
  p.numbers.goal = hint('goal', slots.cell(0, 0), '●');
  p.numbers.print = hint('print', slots.cell(1, 0), '→');
  p.numbers.ask = hint('ask', slots.cell(0, 1), '?');
  const data = ['arrowLeft', 'arrowUp'].map((item, i) => ({ x: 3, y: 1 + i * 2, item, color: 'green' }));
  const solve = (r: KitResult) => solverKitResult(pid, grid, p, r);
  expect(solverKitUrl(pid, grid, p)).toMatch(/roma\/2\/2\/005a4a$/);
  const saved = solve(result(pid, data));
  expect(Object.values(saved.answer!.numbers).map(n => [n.cellId, n.value])).toEqual([
    [slots.cell(0, 1), '←'], [slots.cell(1, 1), '↑']]);
  const common = (items: typeof data): KitResult => ({ ...result(pid, items), solutions: '2+', answerKind: 'common' });
  const part = solve(common(data.slice(0, 1)));
  expect(part.status).toBe('multiple');
  expect(Object.values(part.partialAnswer!.numbers)).toHaveLength(1);
  expect(() => solve(result(pid, data.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => solve(result('sukoro', data))).toThrow(InvalidSolverOutput);
  for (const change of [{ item: 'arrow' }, { item: 'dot' }, { item: '1' }, { x: 1 }, { x: 1, y: 3 }, { x: 2 }, { y: 0 }]) {
    expect(() => solve(common([{ ...data[0], ...change }]))).toThrow(InvalidSolverOutput);
  }
  expect(() => solve(common([data[0], data[0]]))).toThrow(InvalidSolverOutput);
  p.numbers.ask.value = '←';
  expect(() => solve(result(pid, data))).toThrow(InvalidSolverOutput);
});

it('requires Tontonbeya shapes at distinct empty centers, never over a printed sign', () => {
  const pid = 'tontonbeya', p = createEmptyElements();
  p.numbers.x = hint('x', slots.cell(0, 0), '△');
  for (const col of [0, 1]) {
    const id = 'line-' + col;
    p.lines[id] = { id, layer: 'problem', color: '#000000', style: 'solid', thickness: 'thick',
      edgeId: slots.edge('h', 1, col), lineTarget: 'wall' };
  }
  const data = [[3,1], [1,3], [3,3]].map(([x,y], i) => ({ x, y, item: i === 1 ? 'triangle' : 'square', color: 'green' }));
  const solve = (r: KitResult) => solverKitResult(pid, grid, p, r);
  expect(solverKitUrl(pid, grid, p)).toMatch(/tontonbeya\/2\/2\/0o2c$/);
  const saved = solve(result(pid, data));
  expect(Object.values(saved.answer!.numbers).map(n => [n.cellId, n.value])).toEqual([
    [slots.cell(0, 1), '□'], [slots.cell(1, 0), '△'], [slots.cell(1, 1), '□']]);
  const common = (items: typeof data): KitResult => ({ ...result(pid, items), solutions: '2+', answerKind: 'common' });
  const part = solve(common(data.slice(0, 1)));
  expect(part.status).toBe('multiple');
  expect(Object.values(part.partialAnswer!.numbers)).toHaveLength(1);
  expect(() => solve(result(pid, data.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => solve(result('sukoro', data))).toThrow(InvalidSolverOutput);
  for (const change of [{ item: 'diamond' }, { item: 'dot' }, { item: '1' }, { x: 1 }, { x: 2 }, { y: 0 }]) {
    expect(() => solve(common([{ ...data[0], ...change }]))).toThrow(InvalidSolverOutput);
  }
  expect(() => solve(common([data[0], data[0]]))).toThrow(InvalidSolverOutput);
  p.numbers.x.value = '?';
  expect(() => solve(result(pid, data))).toThrow(InvalidSolverOutput);
  expect(() => solverKitUrl(pid, grid, p)).toThrow(UnsupportedSolverInput);
});

it('uses the rectangular span for each Japanese Sums side including double-digit sums and givens', () => {
  const rect = { ...grid, cols: 3 };
  const ids = solverSlots(rect);
  const p = createEmptyElements();
  p.ruleParameters = { sumDigits: 9 };
  for (const [i, n] of [9, 0, 8, 0, 8, 9].entries()) {
    const id = 'given-' + i;
    if (n) p.numbers[id] = hint(id, ids.cell(Math.floor(i / 3), i % 3), String(n));
  }
  p.colClues = { x: { col: 0, values: [], text: '9' }, y: { col: 1, values: [], text: '8' },
    z: { col: 2, values: [], text: '17' } };
  p.rowClues = { x: { row: 0, values: [], text: '9,?' }, y: { row: 1, values: [], text: '17' } };
  expect(solverKitUrl('japanesesums', rect, p)).toMatch(/japanesesums\/3\/2\/9\/98-11\.9-11g9g8g89$/);
  const data = [text(3, 1), text(1, 3)].map(n => ({ ...n, item: 'block' }));
  const solved = solverKitResult('japanesesums', rect, p, { ...result('japanese_sums', data),
    raw: { board: { width: 3, height: 2, data } } });
  expect(Object.values(solved.answer!.surfaces).map(v => v.cellId)).toEqual([ids.cell(0, 1), ids.cell(1, 0)]);
  expect(solved.answer!.numbers).toEqual({});
});
