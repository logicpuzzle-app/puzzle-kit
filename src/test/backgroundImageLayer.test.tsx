import { act, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BackgroundImageLayer } from '../components/canvas/grid/BackgroundImageLayer';
import { createPuzzleStore } from '../store/puzzleStore';

const grid = createPuzzleStore().useStore.getState().grid;
const layer = (backgroundImage?: string, backgroundTile = false) => (
  <svg><BackgroundImageLayer gridConfig={{ ...grid, backgroundImage, backgroundTile }}
    gridX={0} gridY={0} gridWidth={100} gridHeight={100} /></svg>
);

afterEach(() => vi.unstubAllGlobals());

it('switches between a single image, tiles and an empty background in place', () => {
  const { container, rerender } = render(layer());
  expect(container.querySelector('image')).toBeNull();
  rerender(layer('first'));
  expect(container.querySelector('image')).toHaveAttribute('href', 'first');
  rerender(layer('first', true));
  const pattern = container.querySelector('pattern')!;
  expect(pattern.querySelector('image')).toHaveAttribute('href', 'first');
  expect(container.querySelector('g > rect:last-of-type')).toHaveAttribute('fill', `url(#${pattern.id})`);
  rerender(layer('first'));
  expect(container.querySelector('pattern')).toBeNull();
  expect(container.querySelector('image')).toHaveAttribute('href', 'first');
  rerender(layer());
  expect(container.querySelector('.background-image-layer')).toBeNull();
});

it('drops the previous dimensions and ignores a late load for a replaced image', () => {
  const loads: HTMLImageElement[] = [];
  vi.stubGlobal('Image', class {
    constructor() {
      const image = document.createElement('img');
      loads.push(image);
      return image;
    }
  });
  const { container, rerender } = render(layer('wide'));
  const rect = () => container.querySelector('g > rect')!;
  function load(i: number, width: number, height: number) {
    const image = loads[i];
    image.width = width;
    image.height = height;
    act(() => { image.dispatchEvent(new Event('load')); });
  }
  load(0, 200, 100);
  expect(rect()).toHaveAttribute('height', '50');
  rerender(layer('slow'));
  expect(rect()).toHaveAttribute('height', '100');
  rerender(layer('tall'));
  load(2, 100, 200);
  load(1, 300, 100);
  expect(rect()).toHaveAttribute('width', '50');
  expect(rect()).toHaveAttribute('x', '25');
});
