import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PuzzleCanvas } from '../components/canvas/PuzzleCanvas';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import type { GridType } from '../types';

afterEach(cleanup);

function canvas(gridType: GridType, useTopology: boolean) {
  const store = createPuzzleStore().useStore;
  store.getState().setGrid({ gridType, rows: 3, cols: 4, backgroundColor: '#ddeeff',
    backgroundImage: 'pattern.svg', backgroundOpacity: 0.45, showGrid: true });
  store.setState({ useTopology });
  const { container } = render(<PuzzleStoreProvider store={store}><PuzzleCanvas /></PuzzleStoreProvider>);
  const one = (selector: string) => {
    const found = container.querySelectorAll(selector);
    expect(found, selector).toHaveLength(1);
    return found[0];
  };
  const before = (first: Element, next: Element) =>
    expect(first.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  return { container, one, before, store };
}

it.each([true, false])('orders one image below square paint and rules with topology %s', useTopology => {
  const { store, container, one, before } = canvas('square', useTopology);
  const prefix = useTopology ? 'topology' : 'square';
  const background = one('.' + prefix + '-grid-background');
  const image = one('.background-image-layer');
  before(background.firstElementChild!, image);
  before(image, one('.surface-layer-problem'));
  before(one('.surface-layer-problem'), one('.' + prefix + '-grid-lines'));
  expect(one('.background-image-layer image')).toHaveAttribute('opacity', '0.45');
  expect(image).toHaveAttribute('pointer-events', 'none');
  expect(image.querySelector('rect[fill="#ffffff"]')).toBeNull();
  act(() => store.getState().setGrid({ backgroundTile: true }));
  before(background.firstElementChild!, one('.background-image-layer pattern'));
  expect(one('.background-image-layer').querySelector('rect[fill="#ffffff"]')).toBeNull();
  act(() => store.getState().setGrid({ backgroundImage: undefined }));
  expect(container.querySelector('.background-image-layer')).toBeNull();
  expect(one('.' + prefix + '-grid-background').firstElementChild).toHaveAttribute('fill', '#ddeeff');
});

it.each([
  ['hex', true], ['triangle', true], ['pyramid', true], ['hex', false], ['triangle', false],
] as const)('places the image between cell fills and strokes on %s with topology %s', (kind, topology) => {
  const { one, before, store } = canvas(kind, topology);
  const grid = one(topology ? '.topology-grid-layer' : '.grid-layer');
  const fill = grid.querySelector('[fill="#ddeeff"]')!;
  const stroke = grid.querySelector('[stroke="' + store.getState().grid.gridColor + '"]')!;
  expect(fill).toBeTruthy();
  expect(stroke).toBeTruthy();
  before(fill, one('.background-image-layer'));
  before(one('.background-image-layer'), stroke);
  before(stroke, one('.surface-layer-problem'));
  act(() => store.getState().setGrid({ backgroundTile: true }));
  before(one('.background-image-layer pattern'), grid.querySelector('[stroke="' + store.getState().grid.gridColor + '"]')!);
});

it('previews a resized background once without editing the committed grid', () => {
  const { store, one } = canvas('square', true);
  const grid = store.getState().grid;
  const size = () => one('.background-image-layer image').getAttribute('width');
  const initial = size();
  act(() => store.getState().setPreviewGrid({ ...grid, cols: 6 }));
  expect(size()).not.toEqual(initial);
  expect(one('.background-image-layer').closest('g[opacity="0.4"]')).toBeTruthy();
  act(() => store.getState().setPreviewGrid(null));
  expect(size()).toEqual(initial);
  expect(store.getState().grid).toEqual(grid);
});
