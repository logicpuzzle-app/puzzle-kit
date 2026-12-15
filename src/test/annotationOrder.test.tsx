import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { SymbolSizePanel } from '../components/panels/properties/SymbolSizePanel';
import { SpecialEditPanel } from '../components/panels/properties/SpecialEditPanel';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import type { SpecialElement, SymbolElement } from '../types';
import { risks } from './boardReferenceRules';
import '../i18n';

afterEach(cleanup);

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().setActiveLayer('problem');
  const { puzzle, topology } = store.getState();
  const cell = (row: number, col: number) =>
    [...topology!.cells.values()].find(c => c.index?.[0] === row && c.index?.[1] === col)!.id;
  const symbol = (id: string, cellId: string): SymbolElement => ({
    id, cellId, pointType: 'cell', symbolType: 'circle', rotation: 0, layer: 'problem', color: '#134780', size: 1,
  });
  const show = (kind: 'symbol' | 'arrow' | 'thermo') => {
    if (kind === 'symbol') store.getState().setTool('symbol-circle', 'symbol');
    else store.getState().setTool(kind === 'arrow' ? 'special-arrow' : 'special-thermo', 'special');
    const view = render(<PuzzleStoreProvider store={store}>
      {kind === 'symbol' ? <SymbolSizePanel /> : <SpecialEditPanel />}
    </PuzzleStoreProvider>);
    const select = view.getByRole('combobox') as HTMLSelectElement;
    return { select, values: () => Array.from(select.options).slice(1).map(option => option.value) };
  };
  return { store, puzzle, topology: topology!, cell, symbol, show };
}

it('numbers symbols from real positions through record renames, moves and board rotation', () => {
  const { store, puzzle, cell, symbol, show } = setup();
  const put = (symbols: Record<string, SymbolElement>) => store.setState({
    puzzle: { ...puzzle, problem: { ...puzzle.problem, symbols } },
  });
  const north = cell(0, 4), south = cell(3, 1);
  put({ a: symbol('a', south), z: symbol('z', north), x: symbol('x', cell(0, 2)) });
  const { select, values } = show('symbol');
  expect(values()).toEqual(['x', 'z', 'a']);
  act(() => put({ last: symbol('last', north), first: symbol('first', south) }));
  expect(values()).toEqual(['last', 'first']);
  fireEvent.change(select, { target: { value: 'first' } });
  act(() => put({ last: symbol('last', south), first: symbol('first', north) }));
  expect(values()).toEqual(['first', 'last']);
  expect(select.value).toBe('first');
  act(() => store.getState().setBoardRotation(180));
  expect(values()).toEqual(['last', 'first']);
  expect(select.value).toBe('first');
  act(() => store.getState().undo());
  expect(values()).toEqual(['first', 'last']);
});

it('resolves cell and vertex kinds sharing a key, retaining unresolved objects last in stable order', () => {
  const { store, puzzle, topology, cell, symbol, show } = setup();
  const key = cell(3, 3);
  const vertex = [...topology.vertices.values()].find(v => v.position.y < topology.cells.get(key)!.center.y)!;
  const vertices = new Map(topology.vertices);
  vertices.set(key, { ...vertex, id: key });
  const symbols: Record<string, SymbolElement> = {
    b: { ...symbol('b', key), pointType: undefined },
    a: symbol('a', 'missing'),
    c: symbol('c', key),
    z: { ...symbol('z', key), pointType: 'vertex' },
    d: symbol('d', key),
  };
  store.setState({ topology: { ...topology, vertices }, puzzle: { ...puzzle, problem: { ...puzzle.problem, symbols } } });
  expect(show('symbol').values()).toEqual(['z', 'c', 'd', 'b', 'a']);
  expect(store.getState().puzzle.problem.symbols).toBe(symbols);
  expect(store.getState().canUndo()).toBe(false);
});

it.each(['arrow', 'thermo'] as const)('orders %s paths by successive resolved points and keeps the chosen ID', type => {
  const { store, puzzle, cell, show } = setup();
  const start = cell(0, 0), right = cell(0, 1);
  const path = (id: string, points: string[]): SpecialElement => ({ id, type, points, color: '#111111', layer: 'problem' });
  const specials = {
    a: path('a', [start, 'missing']),
    b: path('b', [start, cell(1, 0)]),
    c: path('c', [start, right, cell(1, 1)]),
    z: path('z', [start, right]),
  };
  store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, specials } } });
  const { select, values } = show(type);
  expect(values()).toEqual(['z', 'c', 'b', 'a']);
  fireEvent.change(select, { target: { value: 'c' } });
  expect(store.getState().selectedElements).toEqual(['c']);
  expect(store.getState().puzzle.problem.specials).toBe(specials);
});

it('flags direct lexical ordering by placement or record identifiers', () => {
  expect(risks(['a.id.localeCompare(b.id)', 's.cellId?.localeCompare(t.cellId)',
    'a.vertexId.localeCompare(b.vertexId)', 'a.label.localeCompare(b.label)',
    'entries.get(record.id)'].join('\n'))).toEqual([1, 2, 3]);
});
