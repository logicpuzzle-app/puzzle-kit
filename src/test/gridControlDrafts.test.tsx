import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { SymbolSizePanel } from '../components/panels/properties/SymbolSizePanel';
import { BoardRotationControl } from '../components/panels/properties/grid/BoardRotationControl';
import { GridShapeContent } from '../components/panels/properties/grid/GridShapeContent';
import { GridDisplayContent } from '../components/panels/properties/grid/GridDisplayContent';
import '../i18n';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('preserves an uncommitted rotation across unrelated edits, resets on undo and new documents', () => {
  const store = createPuzzleStore().useStore;
  const saved = store.getState().exportPuzzle();
  const view = render(<PuzzleStoreProvider store={store}><BoardRotationControl /></PuzzleStoreProvider>);
  const input = view.getByRole('spinbutton');
  fireEvent.change(input, { target: { value: '375' } });
  act(() => { store.getState().setCanvasState({ zoom: 2 }); });
  expect(input).toHaveValue(375);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(store.getState().grid.boardRotation).toBe(15);
  expect(input).toHaveValue(15);
  act(() => { store.getState().undo(); });
  expect(input).toHaveValue(0);
  fireEvent.change(input, { target: { value: '90' } });
  act(() => { expect(store.getState().importPuzzle(saved)).toBe(true); });
  expect(input).toHaveValue(0);
  expect(store.getState().exportPuzzle()).not.toContain('documentToken');
});

it('drops shape previews on cancel and when a file with the same dimensions replaces the puzzle', () => {
  const store = createPuzzleStore().useStore;
  const saved = store.getState().exportPuzzle();
  const { rows } = store.getState().grid;
  const view = render(<PuzzleStoreProvider store={store}><GridShapeContent /></PuzzleStoreProvider>);
  const input = view.getAllByRole('spinbutton')[0];
  fireEvent.change(input, { target: { value: String(rows + 1) } });
  expect(store.getState().previewGrid?.rows).toBe(rows + 1);
  expect(store.getState().grid.rows).toBe(rows);
  fireEvent.click(view.getByRole('button', { name: /Cancel|キャンセル/ }));
  expect(input).toHaveValue(rows);
  expect(store.getState().previewGrid).toBeNull();
  fireEvent.change(input, { target: { value: String(rows + 2) } });
  act(() => { expect(store.getState().importPuzzle(saved)).toBe(true); });
  expect(input).toHaveValue(rows);
  expect(store.getState().previewGrid).toBeNull();
});

it('clears a symbol selection and its uncommitted size when the same file is reopened', () => {
  const store = createPuzzleStore().useStore;
  const s = store.getState();
  s.setActiveLayer('problem');
  s.setTool('symbol-circle', 'symbol');
  s.setNumberSelection({ row: 0, col: 0 });
  const cellId = store.getState().numberSelection!.cellId;
  const id = s.addSymbol({ cellId, layer: 'problem', symbolType: 'circle', color: '#111111', size: 1, rotation: 0 });
  const saved = s.exportPuzzle();
  const view = render(<PuzzleStoreProvider store={store}><SymbolSizePanel /></PuzzleStoreProvider>);
  const select = view.getByRole('combobox');
  const size = view.getByRole('spinbutton');
  fireEvent.change(select, { target: { value: id } });
  expect(select).toHaveValue(id);
  fireEvent.change(size, { target: { value: '175' } });
  act(() => { expect(store.getState().importPuzzle(saved)).toBe(true); });
  expect(select).toHaveValue('');
  expect(size).not.toHaveValue(175);
  expect(store.getState().puzzle.problem.symbols[id].size).toBe(1);
});

it('applies only the latest background read in the same document', () => {
  const reads: (() => void)[] = [];
  class Reader {
    result = '';
    onload?: (event: { target: Reader }) => void;
    abort = vi.fn();
    readAsDataURL(file: File) {
      this.result = 'data:image/png,' + file.name;
      reads.push(() => this.onload?.({ target: this }));
    }
  }
  vi.stubGlobal('FileReader', Reader);
  const store = createPuzzleStore().useStore;
  const saved = store.getState().exportPuzzle();
  const view = render(<PuzzleStoreProvider store={store}><GridDisplayContent /></PuzzleStoreProvider>);
  const select = (name: string) => fireEvent.change(view.container.querySelector('input[type=file]')!, {
    target: { files: [new File(['test'], name, { type: 'image/png' })] },
  });
  select('old');
  select('new');
  act(() => { reads[1](); reads[0](); });
  expect(store.getState().grid.backgroundImage).toBe('data:image/png,new');
  select('pending');
  act(() => { expect(store.getState().importPuzzle(saved)).toBe(true); });
  act(() => { reads[2](); });
  expect(store.getState().grid.backgroundImage).toBeUndefined();
});
