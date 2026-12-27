import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { resolveSymbolTarget } from '../hooks/tool-handlers/toolHandlerUtils';
import { singleTarget } from '../utils/topology/hit';

const mark = (cellId: string, symbolType = 'joint-dot') => ({
  layer: 'problem', cellId, pointType: 'vertex', symbolType, objectKey: 'vertex-clue',
  rotation: 0, size: 'large', color: '#000000',
} as const);
const line = (from: string, to: string) => ({
  layer: 'answer', from, to, fromType: 'vertex', toType: 'vertex', lineTarget: 'edge',
  style: 'solid', thickness: 'normal', color: '#000000',
} as const);

function marked() {
  const source = board('kouchoku');
  const { s } = source;
  const first = s.addSymbol(mark('a|b', 'joint-A'));
  s.addSymbol(mark('A', 'joint-B'));
  s.addSymbol(mark('β'));
  s.addSymbol(mark('v/8'));
  s.setActiveLayer('answer');
  return { ...source, first };
}

it('uses the current intersection lattice and refuses an empty automatic request', () => {
  expect(url(open('kouchoku', true))).toMatch(/kouchoku\/4\/4\/a2b1\.8\.1b2a$/);
  expect(() => url(board('kouchoku').session)).toThrow(/dot or a letter/);
  const { s, store, session, first } = marked();
  expect(s.topology!.cells.has('a|b') && s.topology!.edges.has('a|b')).toBe(true);
  expect(url(session)).toMatch(/kouchoku\/2\/2\/a0b2\.0\.$/);
  const pending = solverBoard(store.getState());
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(pending.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\.0\.2b0a$/);
  expect(store.getState().puzzle.problem.symbols[first].cellId).toBe('a|b');
});

it('replaces a letter in place and removes just its incident segments in one undo step', () => {
  const { s, store, first, check } = marked();
  const id = s.addLine(line('a|b', 'β'));
  expect(id).toBeTruthy();
  expect(s.addLine(line('β', 'a|b'))).toBe(id);
  s.addLine(line('a|b', 'v/8'));
  s.addLine(line('A', 'β'));
  s.addLine(line('A', 'v/8'));
  expect(check().complete).toBe(true);
  const saved = store.getState().puzzle;
  const pending = solverBoard(store.getState());
  s.setActiveLayer('problem');
  expect(s.addSymbol(mark('a|b', 'joint-B'))).toBe(first);
  expect(pending.matches(store.getState())).toBe(false);
  expect(check().errors.map(e => e.failcode)).toContain('straightLetters');
  const edited = store.getState().puzzle;
  expect(edited.answer.lines).toEqual(saved.answer.lines);
  s.removeSymbol(first);
  const after = store.getState().puzzle;
  expect(Object.values(after.answer.lines).map(a => a.from)).toEqual(['A', 'A']);
  s.undo();
  expect(store.getState().puzzle).toEqual(edited);
  s.undo();
  expect(store.getState().puzzle).toEqual(saved);
  s.redo();
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
});

it('rejects unmarked, stale, repeated, mixed-kind and free-position endpoints', () => {
  const { s, store, check, first } = marked();
  const valid = line('a|b', 'β');
  for (const patch of [{ from: 'a|b ' }, { to: 'vertex-0-0' }, { to: 'a|b' }, { to: 'c' },
    { fromType: 'cell' as const }, { edgeId: 'a|b' }, { fromX: 0 }, { arrowDirection: 'forward' as const },
    { isFree: true }, { strokeId: 'stroke' }]) {
    const invalid = { ...valid, ...patch };
    expect(s.addLine(invalid)).toBe('');
    const puzzle = structuredClone(store.getState().puzzle);
    puzzle.answer.lines.l = { ...invalid, id: 'l' };
    expect(check(puzzle).complete).toBe(false);
  }
  expect(s.addSymbol(mark('vertex-0-0'))).toBe('');
  expect(s.addSymbol({ ...mark('a|b'), pointType: 'cell' })).toBe('');
  expect(s.addSymbol(mark('a|b', 'vertex-question'))).toBe('');
  for (const src of [valid, line('a|b', 'v/8'), line('A', 'β'), line('A', 'v/8')]) s.addLine(src);
  const puzzle = structuredClone(store.getState().puzzle);
  expect(check(puzzle).complete).toBe(true);
  puzzle.answer.lines.extra = { ...line('β', 'a|b'), id: 'extra' };
  expect(check(puzzle).complete).toBe(false);
  delete puzzle.answer.lines.extra;
  puzzle.problem.symbols[first].cellId = 'a|b ';
  expect(check(puzzle).complete).toBe(false);
});

const segment = (x: number, y: number, destX: number, destY: number) =>
  ({ x, y, color: 'green', item: { kind: 'lineTo' as const, destX, destY } });
const cross = [segment(1,1,1,5), segment(1,1,5,5), segment(5,1,1,5), segment(5,1,5,5)];
const sdk = (data = cross, width = 3): KitResult => ({
  kind: 'kouchoku', status: 'ok', solutions: '1', answerKind: 'full', engine: 'cspuz', elapsedMs: 1,
  raw: { board: { width, height: 3, data } },
});

it('maps lineTo to two current vertex IDs, verifies full loops and keeps common facts partial', () => {
  const { store, check } = marked();
  const view = solverBoard(store.getState());
  const read = (r: KitResult) => view.result(solverKitResult('kouchoku', view.grid, view.problem, r));
  const answer = read(sdk()).answer!;
  expect(check({ ...store.getState().puzzle, answer }).complete).toBe(true);
  expect(Object.values(answer.lines).map(l => [l.from, l.to, l.edgeId])).toEqual([
    ['a|b', 'β', undefined], ['a|b', 'v/8', undefined], ['A', 'β', undefined], ['A', 'v/8', undefined],
  ]);
  const partial: KitResult = { ...sdk(cross.slice(0, 1)), answerKind: 'common', solutions: '2+' };
  expect(Object.values(read(partial).partialAnswer!.lines)).toHaveLength(1);
  for (const bad of [sdk(cross.slice(1)), sdk(cross, 2), { ...sdk(), kind: 'slither' },
    ...[segment(1,1,3,3), segment(1,1,5,1.5), segment(0,0,1,1), segment(7,1,1,1),
      segment(1,1,1,1), segment(1,5,1,1)].map(extra => ({ ...sdk([...cross,extra]), answerKind: 'common' as const, solutions: '2+' as const })),
  ]) expect(() => read(bad)).toThrow(InvalidSolverOutput);
});

it('accepts a tap just outside a frame vertex without expanding the playable area', () => {
  const { s, store } = marked();
  const at = s.topology!.vertices.get('a|b')!.position;
  for (const shape of ['joint-Z', 'joint-dot']) {
    const target = (dy: number) => resolveSymbolTarget({ x: at.x, y: at.y - dy }, ['vertex'], shape,
      store.getState().puzzle.problem.symbols, s, {})?.target;
    expect(target(.5)).toMatchObject({ type: 'vertex', id: 'a|b' });
    expect(target(s.grid.cellSize / 2)).toBeUndefined();
  }
});

it('accepts a release on the circumference and refuses overlapping targets regardless of order', () => {
  const a = { x: 0, y: 0 }, b = { x: 3, y: 4 };
  expect(singleTarget([b], a, 5)).toBe(b);
  expect(singleTarget([a,b], a, 5)).toBeNull();
  expect(singleTarget([b,a], a, 5)).toBeNull();
  expect(singleTarget([a,{ x: NaN, y: 5 }], a, 5)).toBeNull();
});
