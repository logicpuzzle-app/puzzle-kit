import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HexGrid, TriangleGrid, PyramidGrid } from '../components/canvas/HexGrid';
import { shapedCenter, shapedVertices, shapedOutline } from '../algorithms/shapedDrawing';
import { getPyramidCellCount, getPyramidRowCols, getTriangleOrientation } from '../utils/hexGridUtils';
import { createPuzzleStore } from '../store/puzzleStore';

function sample() {
  return { ...createPuzzleStore().useStore.getState().grid, rows: 4, cols: 74, cellSize: 31.25,
    triangleColumnUnit: 'cell' as const, outerPadding: 9.5, marginTop: 1, marginLeft: 3 };
}

it.each(['hex','triangle','pyramid'] as const)('renders %s across batches with current settings and independent points', shape => {
  const grid = { ...sample(), rows: 80 };
  const at = () => shapedCenter(shape, 75, 63, grid);
  const first = at();
  const vertices = shapedVertices(shape, 75, 63, grid);
  const expected = structuredClone(vertices);
  expect(shapedCenter(shape, 75, 64, grid).x).toBeGreaterThan(first.x);
  vertices[0].x = 0;
  expect(shapedVertices(shape, 75, 63, grid)).toEqual(expected);
  const copy = at();
  copy.x = 0;
  expect(at()).toEqual(first);
  grid.cellSize *= 2;
  expect(at().x).not.toBe(first.x);
  grid.cellSize /= 2;
  grid.outerPadding += 1;
  expect(at().x).toBeCloseTo(first.x + 1, 10);
  grid.outerPadding -= 1;
  if (shape === 'pyramid') {
    grid.marginTop++;
    grid.marginLeft++;
    expect(at()).toEqual(first);
    grid.rows++;
  } else {
    grid.trianglePhase = 1;
    grid.hexRowOffset = 1;
  }
  expect(at()).not.toEqual(first);
  const before = at();
  expect(() => shapedCenter(shape,75,63.5,grid)).toThrow(RangeError);
  expect(() => shapedVertices(shape,75,63,{ ...grid,cellSize:0 })).toThrow(RangeError);
  expect(at()).toEqual(before);
});

it.each(['hex','triangle','pyramid'] as const)('matches the actual %s outline for narrow and staggered rows', shape => {
  for (const rows of [1,2,3,5]) for (const cols of [1,3,6]) for (const phase of [0,1] as const) {
    const g = { ...sample(), rows, cols, hexRowOffset: phase, trianglePhase: phase };
    const corners = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: shape === 'pyramid' ? r+1 : cols }, (_, c) => shapedVertices(shape,r,c,g))).flat(2);
    const x = corners.map(p => p.x), y = corners.map(p => p.y);
    const x0 = Math.min(...x), y0 = Math.min(...y), x1 = Math.max(...x), y1 = Math.max(...y);
    expect(shapedOutline(shape,g)).toEqual(shape === 'pyramid'
      ? [(x0+x1)/2,y0-4,x1+4,y1+4,x0-4,y1+4] : [x0-2,y0-2,x1-x0+4,y1-y0+4]);
  }
});

it('draws the frame without spreading every vertex into one function call', () => {
  for (const Component of [HexGrid,TriangleGrid,PyramidGrid]) {
    const grid = { ...sample(), rows:200, cols:200, showGrid:false, frameStyle:'thick' as const };
    const render = () => renderToStaticMarkup(<svg><Component grid={grid} /></svg>);
    const markup = render();
    expect(markup).toContain(Component === PyramidGrid ? '<polygon ' : '<rect ');
    expect(markup).toContain('stroke-width="4"');
    expect(markup).not.toMatch(/NaN|Infinity|<path /);
    expect(renderToStaticMarkup(<svg><Component grid={{...grid,frameStyle:'none'}} /></svg>)).not.toMatch(/rect|polygon/);
  }
});

it('distinguishes row width from the total cell count and rejects invalid positions', () => {
  expect(getPyramidCellCount(0)).toBe(0);
  expect(getPyramidCellCount(37)).toBe(703);
  expect(getPyramidRowCols(37)).toBe(38);
  expect(() => getPyramidCellCount(-1)).toThrow(RangeError);
  expect(() => getPyramidCellCount(2**30)).toThrow(RangeError);
  expect(() => getTriangleOrientation(0,0.1)).toThrow(RangeError);
  expect(() => shapedCenter('hex',0,0,{...sample(),hexRowOffset:2 as 1})).toThrow(RangeError);
});
