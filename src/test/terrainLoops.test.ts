import { eraseMirrorDigit, mirrorClue, setMirror } from '../constraints/helpers/reflectClues';
import { inputDomain, nextDigit } from '../constraints/helpers/numberDomain';
import { board, open, rotateFixture, url } from './roomFixture';
import { solverSlots } from '../solver/gridSlots';
import { expect, it } from 'vitest';
import { fireBends } from '../constraints/validators/terrain';
import { terrainLoops } from '../constraints/schemas/terrainLoops';
import { terrainColors, terrainFill, colorForTerrain } from '../constraints/helpers/terrainClues';
import { solverKitResult, type KitResult, InvalidSolverOutput } from '../solver/sdkResult';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';

const base = { layer: 'problem' as const, color: '#000000', size: 'large' as const };
const number = (cellId: string, value: string, layer: 'answer' | 'problem' = 'problem') =>
  ({ ...base, position: 'center' as const, cellId, layer, value });
const wall = (edgeId: string) => ({
  edgeId, layer: 'problem' as const, lineTarget: 'wall' as const, style: 'solid' as const,
  thickness: 'normal' as const, color: '#000000',
});

const path = (from: string, to: string) => ({
  from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const, layer: 'answer' as const,
  color: '#008000', style: 'solid' as const, thickness: 'normal' as const,
});

const green = (x: number, y: number, item = 'line') => ({ x, y, item, color: 'green' });
const ring = [green(2,1), green(2,3), green(1,2), green(3,2)];
const sdk = (kind: string, data = ring): KitResult => ({
  kind, status: 'ok', solutions: '1', answerKind: 'full', engine: 'cspuz', elapsedMs: 1,
  raw: { board: { width: 2, height: 2, data } },
});

it('keeps each terrain brush scoped to its preset and rejects non-brush values', () => {
  for (const value of ['constructor', '__proto__', ' Water', 'blue', {}, 0, undefined])
    expect(terrainFill(value)).toBeUndefined();
  for (const { pid, tools } of terrainLoops) expect(colorForTerrain(pid)).toBe(terrainFill(tools[0]));
});

it.each(terrainLoops)('retains the terrain, walls and labels for $pid when reopening a file', ({ pid, checks }) => {
  const original = open(pid, true);
  const { session } = readPresetFile(JSON.parse(writePresetFile(original, 'play')));
  const s = session.store.getState();
  expect(s.puzzle).toEqual(original.store.getState().puzzle);
  expect(s.activeLayer).toBe('answer');
  expect(s.currentInputMode).toBe('line');
  expect(s.canUndo()).toBe(false);
  expect(url(session)).toBe(url(original));
  expect(s.checkAnswer()!.errors.some(e => checks.includes(e.failcode))).toBe(true);
});

it('keeps the same ice and wall IDs when the live graph rotates', () => {
  const { session, s, store } = board('barns');
  const mark = s.addSurface({ layer: 'problem', cellId: 'a|b', color: terrainColors.ice });
  const border = s.addLine(wall('border / 2'));
  const view = solverBoard(store.getState());
  expect(url(session)).toMatch(/barns\/2\/2\/g0g$/);
  const topology = rotateFixture(s.topology!);
  store.setState({ topology });
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/barns\/2\/2\/208$/);
  expect(store.getState().puzzle.problem.surfaces[mark].cellId).toBe('a|b');
  expect(store.getState().puzzle.problem.lines[border].edgeId).toBe('border / 2');
  const stale = structuredClone(topology);
  stale.edges.delete('border / 2');
  store.setState({ topology: stale });
  expect(() => url(session)).toThrow();
});

it.each([
  ['icewalk', terrainColors.ice], ['energywalk', terrainColors.energy], ['firewalk', terrainColors.fire],
  ['forestwalk', terrainColors.forest],
  ['morningwalk', terrainColors.tint], ['waterwalk', terrainColors.water],
])('allows a number and %s terrain at one actual cell', (pid, color) => {
  const { session, store, s } = board(pid);
  const id = s.addSurface({ color, layer: 'problem', cellId: 'a|b' });
  const n = s.addNumber(number('a|b', '?'));
  expect(url(session)).toMatch(/\/g\.i$/);
  const view = solverBoard(store.getState());
  s.undo();
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/gj$/);
  s.redo();
  expect(store.getState().puzzle.problem.surfaces[id].cellId).toBe('a|b');
  expect(store.getState().puzzle.problem.numbers[n].value).toBe('?');
  expect(url(session)).toMatch(/\/g\.i$/);
  const { problem, grid } = view;
  const [a] = Object.values(problem.surfaces);
  const [b] = Object.values(problem.numbers);
  const refuse = (input: typeof problem) => expect(() => solverKitUrl(pid, grid, input)).toThrow(UnsupportedSolverInput);
  refuse({ ...problem, surfaces: { ...problem.surfaces, again: { ...a, id: 'again' } } });
  refuse({ ...problem, numbers: { ...problem.numbers, again: { ...b, id: 'again' } } });
  for (const patch of [{ color: '#000000' }, { id: 'bad' }, { displayMode: 'dot' as const },
    { cellId: 'cell-99-99' }, { layer: 'answer' as const }]) {
    refuse({ ...problem, surfaces: { [a.id]: { ...a, ...patch } } });
  }
  refuse({ ...problem, numbers: { [b.id]: { ...b, value: '0' } } });
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/2i\.$/);
  expect(store.getState().puzzle.problem.surfaces[id].cellId).toBe('a|b');
});

it.each([
  ['forestwalk', terrainColors.forest, 1, 'terrainForest'],
  ['morningwalk', terrainColors.tint, 2, 'terrainChange'],
  ['waterwalk', terrainColors.water, 3, 'terrainWater'],
] as const)('rejects the same %s ring when the problem terrain makes it invalid', (pid, color, count, code) => {
  const { store, s, check } = board(pid);
  const view = solverBoard(store.getState());
  const { answer } = view.result(solverKitResult(pid, view.grid, view.problem, sdk(pid)));
  expect(check({ ...store.getState().puzzle, answer: answer! }).complete).toBe(true);
  for (const cellId of ['a|b', 'cell-0-0', 'a'].slice(0, count))
    s.addSurface({ color, layer: 'problem', cellId });
  const { grid, problem } = solverBoard(store.getState());
  expect(view.matches(store.getState())).toBe(false);
  expect(() => solverKitResult(pid, grid, problem, sdk(pid))).toThrow(InvalidSolverOutput);
  expect(check({ ...store.getState().puzzle, answer: answer! }).errors.map(e => e.failcode)).toContain(code);
});

it('accepts only Firewalk bends reported at the actual fire cell with the right orientation', () => {
  const { store, s, check } = board('firewalk');
  s.addSurface({ layer: 'problem', cellId: 'a|b', color: terrainColors.fire });
  const view = solverBoard(store.getState());
  const read = (result: KitResult) => solverKitResult('firewalk', view.grid, view.problem, result);
  const dr = green(1,1,'firewalkCellDr');
  const { answer } = view.result(read(sdk('firewalk', [...ring,dr])));
  const puzzle = { ...store.getState().puzzle, answer: answer! };
  expect(check(puzzle).complete).toBe(true);
  const context = { puzzle, grid: s.grid, topology: s.topology, referenceMode: 'topology' as const };
  expect(fireBends(context)).toEqual(new Map([['a|b', 'dr']]));
  const moved = rotateFixture(s.topology!);
  expect(fireBends({ ...context, topology: moved })).toEqual(new Map([['a|b', 'ul']]));
  store.setState({ topology: moved });
  expect(view.matches(store.getState())).toBe(false);
  const next = solverBoard(store.getState());
  expect(() => solverKitResult('firewalk', next.grid, next.problem, sdk('firewalk', [...ring,dr])))
    .toThrow(InvalidSolverOutput);
  const bad = structuredClone(puzzle);
  Object.values(bad.answer.lines)[0].from = 'cell-99-99';
  expect(fireBends({ ...context, puzzle: bad })).toBeNull();
  for (const icons of [[], [dr, dr], [green(1,1,'firewalkCellUr')], [green(1,1,'firewalkCellUnknown')],
    [green(1,1,'firewalkCellUlDr')], [green(1,1,'other')], [green(3,1,'firewalkCellDl')]]) {
    expect(() => read(sdk('firewalk', [...ring, ...icons]))).toThrow(InvalidSolverOutput);
  }
});

it('does not infer a Firewalk answer from an unresolved SDK bend', () => {
  const { store, s } = board('firewalk');
  s.addSurface({ layer: 'problem', cellId: 'a|b', color: terrainColors.fire });
  const { grid, problem } = solverBoard(store.getState());
  const common = (data: typeof ring) => solverKitResult('firewalk', grid, problem,
    { ...sdk('firewalk', data), solutions: '2+', answerKind: 'common' });
  const unknown = green(1,1,'firewalkCellUnknown');
  expect(common([unknown])).toMatchObject({ status: 'multiple', success: false });
  expect(common([unknown]).partialAnswer).toBeUndefined();
  expect(Object.keys(common([unknown, ring[0]]).partialAnswer!.lines)).toHaveLength(1);
  expect(() => common([green(3,1,'firewalkCellUnknown')])).toThrow(InvalidSolverOutput);
  expect(() => common([green(1,1,'firewalkCellDr')])).toThrow(InvalidSolverOutput);
});

it('maps Geradeweg zero to an unknown, and keeps zero exact in Koburin', () => {
  for (const pid of ['geradeweg', 'koburin']) {
    const { session, store, s } = board(pid);
    const n = s.addNumber(number('a|b', '0'));
    const zero = url(session);
    expect(store.getState().puzzle.problem.numbers[n].value).toBe('0');
    s.removeNumber(n);
    s.addNumber(number('a|b', '?'));
    expect(url(session)).toMatch(/\/\.i$/);
    expect(zero === url(session)).toBe(pid === 'geradeweg');
  }
});

it('refuses conflicting or incomplete results even for a locally valid partial loop', () => {
  const { s, store, check } = board('icewalk');
  s.addNumber(number('a|b', '4'));
  const view = solverBoard(store.getState());
  const read = (result: KitResult) => view.result(solverKitResult('icewalk', view.grid, view.problem, result));
  const { answer } = read(sdk('icewalk'));
  expect(check({ ...store.getState().puzzle, answer: answer! }).complete).toBe(true);
  expect(Object.values(answer!.lines)).toContainEqual(expect.objectContaining(path('a|b', 'cell-0-0')));
  expect(read({ ...sdk('icewalk', [ring[0]]), solutions: '2+', answerKind: 'common' }).status).toBe('multiple');
  for (const bad of [sdk('energywalk'), sdk('icewalk', ring.slice(1)), sdk('icewalk', [...ring,ring[0]]),
    sdk('icewalk', [...ring,green(1,1,'dot')]), sdk('icewalk', [green(2,1,'cross'), ...ring.slice(1)]),
    sdk('icewalk', [...ring,green(4,1)])]) {
    expect(() => read(bad)).toThrow(InvalidSolverOutput);
  }
  s.removeNumber(Object.keys(store.getState().puzzle.problem.numbers)[0]);
  expect(view.matches(store.getState())).toBe(false);
});

it('does not accept marks at a printed wall, omitted cell, clue or unreported playable cell', () => {
  for (const pid of ['barns', 'ringring', 'koburin']) {
    const { store, s } = board(pid);
    if (pid === 'barns') s.addLine(wall('border / 1'));
    else if (pid === 'ringring') s.addSurface({ layer: 'problem', cellId: 'a|b', color: '#000000' });
    else s.addNumber(number('a|b', '0'));
    const view = solverBoard(store.getState());
    const result = sdk(pid, pid === 'koburin' ? [green(1,1,'dot')] : ring);
    expect(() => solverKitResult(pid, view.grid, view.problem, { ...result, solutions: '2+', answerKind: 'common' })).toThrow(InvalidSolverOutput);
  }
  const { store } = board('koburin');
  const { grid, problem } = solverBoard(store.getState());
  const given = [...ring, ...[1,3].flatMap(x => [1,3].map(y => green(x, y, 'dot')))];
  expect(solverKitResult('koburin', grid, problem, sdk('koburin', given)).status).toBe('solved');
  expect(() => solverKitResult('koburin', grid, problem, sdk('koburin', given.slice(0,-1)))).toThrow(InvalidSolverOutput);
});

it('preserves input order in the grid bridge without accepting unrelated frame or symbol records', () => {
  const { s, store, check } = board('barns');
  const { grid, problem } = solverBoard(store.getState());
  const frame = solverSlots(grid).edge('h',0,0);
  expect(() => solverKitUrl('barns', grid, { ...problem, lines: { bad: { ...wall(frame), id: 'bad' } } })).toThrow();
  s.setActiveLayer('answer');
  const ids = ['a|b', 'cell-0-0', 'a', 'A'];
  const records = ids.map((id, i) => s.addLine(path(id,ids[(i+1)%4])));
  const puzzle = store.getState().puzzle;
  expect(check().complete).toBe(true);
  s.undo();
  expect(check().complete).toBe(false);
  s.redo();
  expect(store.getState().puzzle).toEqual(puzzle);
  for (const patch of [{ from: 'cell-1-1' }, { fromType: 'vertex' as const }, { lineTarget: 'wall' as const },
    { layer: 'problem' as const }, { id: 'a|b' }, { edgeId: 'a|b' }]) {
    const bad = structuredClone(puzzle);
    Object.assign(bad.answer.lines[records[0]], patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});
it('keeps reflector numbers with their actual cell and rejects ambiguous slots after edits', () => {
  const { s, store, session } = board('reflect');
  const id = s.addNumber(number('a|b', 'bend-rd/3'));
  expect(id).toBeTruthy();
  expect(url(session)).toMatch(/reflect\/2\/2\/43c$/);
  const original = solverBoard(store.getState());
  const { problem, grid } = original;
  const hint = problem.numbers[id];
  expect(solverKitResult('reflect', grid, problem, sdk('reflect')).status).toBe('solved');
  for (const value of ['bend-dl', 'bend-lu', 'bend-ur/3', 'bend-rd/1', 'junction']) {
    const wrong = { ...problem, numbers: { [id]: { ...hint, value } } };
    expect(() => solverKitResult('reflect', grid, wrong, sdk('reflect'))).toThrow(InvalidSolverOutput);
  }
  const reject = (numbers: typeof problem.numbers) =>
    expect(() => solverKitUrl('reflect', grid, { ...problem, numbers })).toThrow(UnsupportedSolverInput);
  reject({ [id]: hint, copy: { ...hint, id: 'copy' } });
  for (const patch of [{ cellId: 'cell-9999-9999' }, { direction: 1 as const }, { id: 'missing' }])
    reject({ [id]: { ...hint, ...patch } });
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(original.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/reflect\/2\/2\/c43$/);
  expect(store.getState().puzzle.problem.numbers[id].cellId).toBe('a|b');
  s.updateNumber(id, 'bend-lu/3');
  const moved = solverBoard(store.getState());
  expect(solverKitResult('reflect', moved.grid, moved.problem, sdk('reflect')).status).toBe('solved');
  s.undo();
  expect(url(session)).toMatch(/reflect\/2\/2\/c43$/);
});

it('keeps the reflector direction, length and passage within the current clue domain', () => {
  const { s, store, session } = board('reflect');
  for (const value of ['bend-rl', 'bend-ur/', 'bend-rd/0', 'bend-ur/03', 'bend-lu/1/2', 'junction/3', '3', 'bend-rd/4']) {
    expect(s.addNumber(number('a|b', value))).toBe('');
  }
  expect(s.addNumber(number('border / 1', 'junction'))).toBe('');
  expect(s.addNumber(number('a|b', 'junction', 'answer'))).toBe('');
  expect(s.addNumber(number('a|b', 'bend-rd'))).toBeTruthy();
  expect(url(session)).toMatch(/reflect\/2\/2\/40c$/);
  const domain = inputDomain(store.getState(), 'problem', 'a|b', 'center')!;
  expect(domain.max).toBe(3);
  expect(nextDigit(domain, 'junction', '2')).toBeUndefined();
  expect(nextDigit(domain, undefined, '2')).toBeUndefined();
  expect(nextDigit({ ...domain, max: 17 }, 'bend-rd/1', '7')).toBe('bend-rd/17');
  expect(setMirror('bend-rd/17', 'bend-ur')).toBe('bend-ur/17');
  expect(setMirror('bend-rd/17', 'junction')).toBe('junction');
  expect(eraseMirrorDigit('bend-ur/17')).toBe('bend-ur/1');
  expect(eraseMirrorDigit('bend-lu/7')).toBe('bend-lu');
  expect(eraseMirrorDigit('bend-lu')).toBe('');
  expect(mirrorClue('junction/0')).toBeUndefined();
  expect(url(open('reflect', true))).toMatch(/reflect\/5\/5\/4336c155a37l17a26a$/);
});

it('preserves edge notes on a mirror puzzle and exchanges them with strokes in one edit', () => {
  const { session, s, store, check } = board('reflect');
  s.setActiveLayer('answer');
  const note = { ...base, pointType: 'edge' as const, layer: 'answer' as const, rotation: 0,
    symbolType: 'cross' as const, cellId: 'border / 1' };
  expect(s.addSymbol({ ...note, cellId: 'a|b' })).toBe('');
  const id = s.addSymbol(note);
  expect(id).toBeTruthy();
  const saved = store.getState().puzzle;
  expect(check().errors.some(e => e.failcode === 'unavailable')).toBe(false);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(loaded.store.getState().puzzle).toEqual(saved);
  const line = s.addLine(path('a|b','cell-0-0'));
  expect(line).toBeTruthy();
  const withLine = store.getState().puzzle;
  expect(withLine.answer.symbols).toEqual({});
  expect(withLine.answer.lines[line].edgeId).toBe(note.cellId);
  s.undo();
  expect(store.getState().puzzle).toEqual(saved);
  s.redo();
  expect(store.getState().puzzle).toEqual(withLine);
  expect(s.addSymbol(note)).toBeTruthy();
  expect(store.getState().puzzle.answer.lines).toEqual({});
  for (const patch of [{ cellId: 'a|b' }, { cellId: 'border / 999' }, { pointType: 'cell' as const }]) {
    const invalid = { ...saved.answer, symbols: { [id]: { ...saved.answer.symbols[id], ...patch } } };
    expect(check({ ...saved, answer: invalid }).errors.some(e => e.failcode === 'unavailable')).toBe(true);
  }
  expect(check({ ...saved, answer: { ...saved.answer, lines: withLine.answer.lines } })
    .errors.some(e => e.failcode === 'unavailable')).toBe(true);
});
