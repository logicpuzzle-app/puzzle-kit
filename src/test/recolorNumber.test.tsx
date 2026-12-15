import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { ColorSelector } from '../components/panels/properties/ColorSelector';
import '../i18n';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(['normal', 'directional'] as const)('recolors a %s number without replacing its record', mode => {
  const store = createPuzzleStore().useStore;
  const state = store.getState();
  state.newPuzzle({ rows: 4, cols: 4 });
  state.setActiveLayer('problem');
  state.setTool(mode === 'directional' ? 'number-directional' : 'number-normal', 'number');
  state.setNumberSelection({ row: 1, col: 1 });
  const cellId = store.getState().numberSelection!.cellId;
  const id = state.addNumber({ cellId, value: '5', position: 'center', layer: 'problem',
    color: '#123456', size: 'small', objectKey: 'retain',
    ...(mode === 'directional' ? { direction: 4 as const, angle: 37 } : {}) });
  const before = store.getState().puzzle.problem.numbers;
  state.historyManager.clear();
  const view = render(<PuzzleStoreProvider store={store}><ColorSelector /></PuzzleStoreProvider>);
  fireEvent.click(view.getByTitle('#ff0000'));
  const after = { [id]: { ...before[id], color: '#ff0000' } };
  expect(store.getState().puzzle.problem.numbers).toEqual(after);
  act(() => state.undo());
  expect(store.getState().puzzle.problem.numbers).toEqual(before);
  expect(state.canUndo()).toBe(false);
  act(() => state.redo());
  expect(store.getState().puzzle.problem.numbers).toEqual(after);
  const restored = createPuzzleStore().useStore;
  expect(restored.getState().importPuzzle(state.exportPuzzle())).toBe(true);
  expect(restored.getState().puzzle.problem.numbers[id]).toMatchObject({
    id, color: '#ff0000', size: 'small', value: '5', objectKey: 'retain',
  });
});

function fixture() {
  const store = createPuzzleStore().useStore;
  const s = store.getState();
  s.setActiveLayer('problem');
  s.setTool('number-normal', 'number');
  s.setNumberSelection({ row: 1, col: 1 });
  const cellId = store.getState().numberSelection!.cellId;
  const base = { cellId, value: '4', size: 'large', color: '#123456', position: 'center', layer: 'problem' } as const;
  const panel = () => render(<PuzzleStoreProvider store={store}><ColorSelector /></PuzzleStoreProvider>);
  return { store, s, base, panel };
}

it.each(['corner', 'side', 'candidates'] as const)('edits only the selected %s in one history step', position => {
  const { store, s, base, panel } = fixture();
  s.setToolSettings({ numberPosition: position, cornerIndex: 2, sideIndex: 1 });
  const first = s.addNumber({ ...base, position, sideIndex: 1, cornerIndex: 2, candidates: [4, 7] });
  const second = s.addNumber({ ...base, position, sideIndex: 0, cornerIndex: 3, value: '7' });
  s.addNumber({ ...base, layer: 'answer', position, sideIndex: 1, cornerIndex: 2 });
  s.historyManager.clear();
  const before = store.getState().puzzle;
  const numbers = before.problem.numbers;
  const view = panel();
  fireEvent.click(view.getByTitle('#ff0000'));
  const after = store.getState().puzzle;
  expect(after.problem.numbers).toEqual({
    ...numbers, [first]: { ...numbers[first], color: '#ff0000' },
    [second]: position === 'candidates' ? { ...numbers[second], color: '#ff0000' } : numbers[second],
  });
  expect(after.answer).toEqual(before.answer);
  act(() => s.undo());
  expect(store.getState().puzzle).toEqual(before);
  expect(s.canUndo()).toBe(false);
  act(() => s.redo());
  expect(store.getState().puzzle).toEqual(after);
});

it.each(['locked', 'empty', 'missing', 'ambiguous', 'unchanged'])('does not change %s records', kind => {
  const { store, s, base, panel } = fixture();
  s.addNumber(base);
  if (kind === 'locked') {
    s.addNumber({ ...base, layer: 'answer' });
    s.setCurrentSchemaId('sudoku');
    s.setActiveLayer('answer');
  }
  if (kind === 'empty') s.setNumberSelection(null);
  if (kind === 'missing') store.setState({ numberSelection: { cellId: 'unknown', row: 1, col: 1 } });
  if (kind === 'ambiguous') s.addNumber({ ...base, value: '2' });
  if (kind === 'unchanged') s.updateNumber(Object.keys(store.getState().puzzle.problem.numbers)[0], '4', { color: '#ff0000' });
  s.historyManager.clear();
  const before = store.getState().puzzle;
  const view = panel();
  fireEvent.click(view.getByTitle('#ff0000'));
  expect(store.getState().puzzle).toEqual(before);
  expect(store.getState().toolSettings.color).toBe('#ff0000');
  expect(s.canUndo()).toBe(false);
});

it('ignores a late eyedropper result after switching layers even with equal record IDs', async () => {
  let finish!: (value: { sRGBHex: string }) => void;
  vi.stubGlobal('EyeDropper', class {
    open() { return new Promise(resolve => { finish = resolve; }); }
  });
  const { store, s, base, panel } = fixture();
  const id = s.addNumber(base);
  const puzzle = store.getState().puzzle;
  store.setState({ puzzle: { ...puzzle, answer: { ...puzzle.answer,
    numbers: { [id]: { ...base, layer: 'answer', id } } } } });
  const before = store.getState().puzzle;
  const view = panel();
  fireEvent.click(view.getByTitle(/画面から色を取得|Pick color from screen/));
  act(() => s.setActiveLayer('answer'));
  await act(async () => finish({ sRGBHex: '#ff0000' }));
  expect(store.getState().puzzle).toEqual(before);
});
