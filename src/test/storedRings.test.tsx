import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { ringClueFile } from '../../e2e/fixtures/ringClueFile';
import { NumberLayer } from '../components/canvas/NumberLayer';
import { lattice } from '../constraints/helpers/lattice';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import type { TapaClue } from '../types';

afterEach(cleanup);

function open(clue: Omit<TapaClue, 'cellId'> = { values: [1, 1] }) {
  const store = createPuzzleStore().useStore;
  const file = ringClueFile(clue);
  expect(store.getState().importPuzzle(JSON.stringify(file))).toBe(true);
  const s = store.getState();
  s.setActiveLayer('problem');
  const { cellId } = file.state.problem.tapaClues.hint;
  const problem = () => store.getState().puzzle.problem;
  const hint = () => problem().tapaClues?.hint;
  const canvas = () => {
    const node = render(<PuzzleStoreProvider store={store}><svg><NumberLayer layer="problem" /></svg></PuzzleStoreProvider>);
    return () => node.container.querySelector('.ring-hints text');
  };
  return { store, s, problem, hint, cellId, canvas };
}

it('changes the original record in place and restores it through removal and history', () => {
  const { s, problem, cellId, hint } = open({ values: ['１', '1'] });
  const original = structuredClone(problem());
  expect(s.setRingClue(cellId, '5,5')).toBe(false);
  expect(s.setRingClue(cellId, '11')).toBe(true);
  expect(problem()).toEqual(original);
  expect(s.setRingClue(cellId, '2,？')).toBe(true);
  expect(hint()).toEqual({ cellId, values: [2, '?'] });
  expect(problem().numbers).toEqual(original.numbers);
  expect(s.setRingClue(cellId, '')).toBe(true);
  expect(hint()).toBeUndefined();
  s.undo();
  expect(hint()).toEqual({ cellId, values: [2, '?'] });
  s.undo();
  expect(problem()).toEqual(original);
  s.redo();
  expect(hint()).toEqual({ cellId, values: [2, '?'] });
});

it('retains the scalar representation and blocks edits to a non-editable layer or another tool', () => {
  const { s, cellId, hint } = open({ value: '11' });
  expect(s.setRingClue(cellId, '０')).toBe(true);
  expect(hint()).toEqual({ cellId, value: '0' });
  s.setActiveLayer('answer');
  expect(s.setRingClue(cellId, '3')).toBe(false);
  s.setPlayerMode(true);
  expect(s.setRingClue(cellId, '')).toBe(false);
  s.setPlayerMode(false);
  s.setActiveLayer('problem');
  s.setCurrentSchemaId('nurimisaki');
  expect(s.setRingClue(cellId, '1')).toBe(false);
  expect(hint()).toEqual({ cellId, value: '0' });
});

it('uses the current reference mode and leaves an unknown or non-cell reference untouched', () => {
  const { store, s, cellId, hint, canvas } = open();
  const view = canvas();
  expect(view()?.textContent).toBe('1,1');
  const other = [...s.topology!.vertices.keys()].find(id => !s.topology!.cells.has(id))!;
  for (const id of [other, 'absent']) expect(s.setRingClue(id, '2')).toBe(false);
  act(() => { s.setUseTopology(false); });
  expect(store.getState().useTopology).toBe(false);
  expect(view()?.textContent).toBe('1,1');
  const grid = lattice({ ...store.getState(), referenceMode: 'grid' })!;
  expect(hint()?.cellId).toBe(grid.cell(0, 1)?.id);
  expect(s.setRingClue(cellId, '3')).toBe(false);
  act(() => { s.setRingClue(hint()!.cellId, '1,?,1,1'); });
  expect(view()?.textContent).toBe('1,?,1,1');
  act(() => { s.undo(); s.undo(); });
  expect(store.getState().useTopology).toBe(true);
  expect(hint()).toEqual({ cellId, values: [1, 1] });
  expect(view()?.textContent).toBe('1,1');
  act(() => store.setState({ topology: null }));
  expect(view()).toBeNull();
  expect(s.setRingClue(cellId, '2')).toBe(false);
});

it('draws at the current cell even when a vertex shares its key or the same key moves', () => {
  const { store, cellId, canvas } = open();
  const text = canvas();
  const file = ringClueFile({ values: [1, 1] });
  const vertex = file.topologySettings!.topology!.vertices[0][0];
  const encoded = JSON.stringify(file);
  const change = (data: string) => act(() => { expect(store.getState().importPuzzle(data)).toBe(true); });
  const pos = () => [Number(text()!.getAttribute('x')), Number(text()!.getAttribute('y'))];
  const prior = pos();
  change(encoded.replaceAll(JSON.stringify(cellId), JSON.stringify(vertex)));
  expect(pos()).toEqual(prior);
  expect(store.getState().topology!.vertices.has(vertex)).toBe(true);
  expect(store.getState().topology!.cells.has(vertex)).toBe(true);
  const other = file.topologySettings!.topology!.cells.find(([, c]) => c.index?.[0] === 1 && c.index[1] === 1)!;
  const swap = new Map([[cellId, other[0]], [other[0], cellId]]);
  file.topologySettings = JSON.parse(JSON.stringify(file.topologySettings, (_, v) => swap.get(v) ?? v));
  change(JSON.stringify(file));
  expect(pos()).toEqual([other[1].center.x, other[1].center.y]);
  expect(pos()).not.toEqual(prior);
  expect(store.getState().setRingClue(vertex, '4')).toBe(false);
});

it('refuses to stack a center number on a stored clue and rejects ambiguous imports', () => {
  const { store, s, problem, cellId, hint, canvas } = open();
  expect(s.addNumber({ cellId, position: 'center', layer: 'problem', color: '#000', value: '11', size: 'large' })).toBe('');
  const rings = { ...problem().tapaClues, other: { cellId, values: [2] } };
  store.setState({ puzzle: { ...s.puzzle, problem: { ...problem(), tapaClues: rings } } });
  expect(s.setRingClue(cellId, '1')).toBe(false);
  expect(hint()?.values).toEqual([1, 1]);
  expect(canvas()()?.textContent).toBe('!');
});

it('keeps out-of-range input visible as invalid and allows an explicit correction', () => {
  const { s, hint, cellId, canvas } = open({ values: [11] });
  const text = canvas();
  expect(text()?.textContent).toBe('!');
  expect(hint()?.values).toEqual([11]);
  act(() => { s.setRingClue(cellId, '1,1'); });
  expect(text()?.textContent).toBe('1,1');
  act(() => s.undo());
  expect(hint()?.values).toEqual([11]);
  expect(text()?.textContent).toBe('!');
});

it('keeps newly typed labels editable and separate from imported clues', () => {
  const { s, hint, problem } = open();
  const at = lattice({ ...s, referenceMode: 'topology' })!.cell(1, 1)!.id;
  const labels = () => Object.values(problem().numbers).filter(n => n.cellId === at).map(n => n.value);
  expect(s.setRingClue(at, '12')).toBe(true);
  expect(labels()).toEqual(['1,2']);
  expect(s.setRingClue(at, '?')).toBe(true);
  expect(labels()).toEqual(['?']);
  s.undo();
  expect(labels()).toEqual(['1,2']);
  expect(s.setRingClue(at, '')).toBe(true);
  expect(labels()).toEqual([]);
  expect(hint()?.values).toEqual([1, 1]);
});
