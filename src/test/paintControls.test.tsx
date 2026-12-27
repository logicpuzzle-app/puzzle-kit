import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PAINT_COLOR_SWATCHES } from '../components/paint/constants';
import { usePaintModes } from '../hooks/paint/usePaintModes';
import { usePaintNumberPadPanel } from '../hooks/paint/usePaintNumberPadPanel';

afterEach(cleanup);

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().setCurrentSchemaId('paint');
  store.getState().setPlayerMode(true);
  const { result } = renderHook(() => usePaintModes(store()));
  return { store, result };
}

it('retains the documented Paint categories, inputs and swatch through tool changes', () => {
  const { store, result } = setup();
  expect(result.current.availableCategories.map(c => c.id)).toEqual([
    'surface', 'number', 'symbol', 'line', 'word', 'freehand',
  ]);
  expect(result.current.paintModes).toEqual([
    'auto', 'shade', 'unshade', 'bgcolor', 'bgcolor1', 'bgcolor2', 'empty', 'ice',
    'number', 'number-', 'direc', 'circle-shade', 'circle-unshade', 'subcircle',
    'subcross', 'arrow', 'bar', 'crossdot', 'objblank', 'line', 'peke',
  ]);
  expect(PAINT_COLOR_SWATCHES.map(s => s.id)).toEqual(['green', 'blue', 'red', 'purple', 'black']);
  const red = PAINT_COLOR_SWATCHES[2];
  act(() => result.current.handleSwatchSelect(red.id, red.color));
  for (const { id } of result.current.availableCategories) {
    act(() => result.current.handleCategorySelect(id));
    expect(result.current.activeCategory).toBe(id);
    expect(result.current.selectedSwatchId).toBe(red.id);
    expect(store.getState().toolSettings.color).toBe(red.color);
    for (const mode of result.current.categoryModes[id]) {
      act(() => result.current.handleInputModeSelect(mode));
      expect(store.getState().currentInputMode).toBe(mode);
      expect(store.getState().toolSettings.color).toBe(red.color);
    }
  }
});

it('remembers word input and derives the line anchor and direction from current settings', () => {
  const { store, result } = setup();
  act(() => result.current.handleCategorySelect('word'));
  act(() => store.getState().setToolSettings({ numberInputMode: 'hiragana' }));
  act(() => result.current.handleWordDirectionChange('vertical'));
  act(() => result.current.handleCategorySelect('number'));
  expect(store.getState().toolSettings.numberInputMode).toBe('number');
  act(() => result.current.handleCategorySelect('word'));
  expect(store.getState().toolSettings.numberInputMode).toBe('hiragana');
  expect(result.current.wordDirection).toBe('vertical');
  act(() => result.current.handleCategorySelect('freehand'));
  expect(store.getState().toolSettings.lineDirections).toEqual(['freehand']);
  act(() => result.current.handleLineAnchorChange('vertex'));
  expect(result.current.lineAnchor).toBe('vertex');
  act(() => result.current.handleCategorySelect('line'));
  expect(store.getState().toolSettings.lineDirections).toEqual(['orthogonal']);
  act(() => store.getState().setToolSettings({ lineGridPoints: ['cell'], lineDirections: ['freehand'] }));
  expect(result.current.activeCategory).toBe('freehand');
  expect(result.current.lineAnchor).toBe('cell');
});

it('positions the number pad inside the canvas and keeps its size on reopen', () => {
  const root = document.createElement('div');
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 440));
  const rootRef = { current: root };
  const toolSettings = createPuzzleStore().useStore.getState().toolSettings;
  const { result, rerender } = renderHook((enabled: boolean) => usePaintNumberPadPanel({
    rootRef, canvasWrapperRef: rootRef, toolSettings, currentInputMode: enabled ? 'number' : 'shade',
  }), { initialProps: true });
  expect(result.current.panelPosition).toEqual({ x: 160, y: 148 });
  expect(result.current.panelSize).toEqual({ width: 280, height: 280 });
  rerender(false);
  expect(result.current.showNumberPad).toBe(false);
  rerender(true);
  expect(result.current.panelPosition).toEqual({ x: 160, y: 148 });
});

it('sends Paint strokes to the correct handler after a cross, color or anchor change', () => {
  const { store, result } = setup();
  const choose = (category: 'line' | 'freehand') => act(() => result.current.handleCategorySelect(category));
  const cross = () => act(() => result.current.handleInputModeSelect('peke'));
  const red = PAINT_COLOR_SWATCHES[2];
  choose('line');
  expect(store.getState().toolSettings).toMatchObject({
    currentTool: 'line-normal', lineGridPoints: ['cell'], lineDirections: ['orthogonal'],
  });
  cross();
  choose('freehand');
  act(() => result.current.handleSwatchSelect(red.id, red.color));
  expect(store.getState()).toMatchObject({
    currentInputMode: 'line',
    toolSettings: { currentTool: 'line-normal', currentCategory: 'line', lineDirections: ['freehand'], color: red.color },
  });
  choose('line');
  cross();
  act(() => result.current.handleLineAnchorChange('vertex'));
  expect(store.getState()).toMatchObject({
    currentInputMode: 'line',
    toolSettings: { currentTool: 'edge-normal', lineGridPoints: ['vertex'], lineDirections: ['orthogonal'], color: red.color },
  });
  choose('freehand');
  expect(store.getState().toolSettings.currentTool).toBe('line-normal');
  choose('line');
  expect(store.getState().toolSettings).toMatchObject({
    currentTool: 'edge-normal', currentCategory: 'edge', lineGridPoints: ['vertex'], lineDirections: ['orthogonal'],
  });
  act(() => result.current.handleLineAnchorChange('cell'));
  expect(store.getState().toolSettings).toMatchObject({ currentTool: 'line-normal', lineGridPoints: ['cell'] });
});
