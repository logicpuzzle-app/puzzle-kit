import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { createEmptyElements } from '../store/slices/elements/state';
import { cellArea, cellCursor } from '../components/canvas/cellArea';
import { SurfaceLayer } from '../components/canvas/SurfaceLayer';
import { MulticolorSurfaceLayer } from '../components/canvas/MulticolorSurfaceLayer';
import { TrialStackLayer } from '../components/canvas/TrialStackLayer';
import { SolverLayer } from '../components/canvas/SolverLayer';
import { HighlightLayer } from '../components/canvas/HighlightLayer';
import { gridCellAt } from '../utils/gridReferences';
import { shapedCenter, shapedVertices } from '../algorithms/shapedDrawing';

const feedback = vi.hoisted(() => ({ fills: [] as {cellId: string; color:string; opacity:number}[] }));
vi.mock('../hooks/useHighlightOutput', () => ({ useHighlightOutput: () => feedback }));
afterEach(cleanup);

function paint(gridType: 'hex' | 'triangle' | 'square' | 'pyramid', dot = false) {
  const store = createPuzzleStore().useStore;
  const grid = { ...store.getState().grid, gridType, rows: 3, cols: 4, cellSize: 42,
    marginTop: 1, marginLeft: 2, trianglePhase: 1 as const, hexRowOffset: 1 as const, triangleColumnUnit: 'pair' as const };
  const row = 2, col = gridType === 'triangle' ? 7 : gridType === 'pyramid' ? 2 : 3;
  const cellId = gridCellAt(grid,row,col)!;
  expect(cellId).toBeDefined();
  const problem = createEmptyElements(), answer = createEmptyElements();
  const surface = { id:'entry', cellId, color:'#112233', displayMode:dot ? 'dot' as const : 'fill' as const };
  problem.surfaces.entry = { ...surface,layer:'problem' };
  answer.surfaces.entry = { ...surface,layer:'answer' };
  feedback.fills = [{cellId, color:'#334455', opacity:0.25}];
  store.setState({ grid, useTopology:false, topology:null, showProblemLayer:true, showAnswerLayer:true,
    trialStage:1, trialStack:[answer], isSolverMode:true, solverResult:answer,
    puzzle:{ problem,answer,multicolorSurfaces:{
      fill:{ id:'fill',cellId,colors:[3],pattern:'cross',layer:'answer' },
    } },
  });
  const { container } = render(<PuzzleStoreProvider store={store}><svg>
    <SurfaceLayer layer="problem" /><SurfaceLayer layer="answer" />
    <TrialStackLayer /><SolverLayer /><HighlightLayer /><MulticolorSurfaceLayer layer="answer" />
  </svg></PuzzleStoreProvider>);
  return { container, grid, row, col };
}

it.each(['hex','triangle','pyramid'] as const)('uses the actual %s boundary in every cell fill layer', shape => {
  const { container,grid,row,col } = paint(shape);
  const points = shapedVertices(shape,row,col,grid).map(p => p.x+','+p.y).join(' ');
  expect(cellCursor(gridCellAt(grid,row,col)!,{ grid, useTopology:false,topology:null }))
    .toEqual({ polygon: points, rect: null });
  const layers = ['surface-layer-problem','surface-layer-answer','solver-layer','trial-layer-0','highlight-layer','multicolor-surface-layer'];
  for (const name of layers) {
    expect(container.querySelector('.'+name+' polygon'),name).toHaveAttribute('points',points);
    expect(container.querySelector('.'+name+' rect')).toBeNull();
  }
  expect(container.querySelector('.highlight-layer polygon')).toHaveAttribute('opacity','0.25');
  expect(container.querySelector('.solver-layer polygon')).toHaveAttribute('fill-opacity');
});

it.each(['hex','triangle'] as const)('keeps a %s dot at the marked center, including saved trial states', shape => {
  const {container, grid,row,col} = paint(shape,true);
  const {x,y} = shapedCenter(shape,row,col,grid);
  const dots = container.querySelectorAll('circle');
  expect(dots).toHaveLength(4);
  for (const dot of dots) {
    expect(Number(dot.getAttribute('cx'))).toBeCloseTo(x);
    expect(Number(dot.getAttribute('cy'))).toBeCloseTo(y);
  }
});

it('keeps the square grid rectangular in all layers', () => {
  const {container} = paint('square');
  expect(container.querySelectorAll('rect')).toHaveLength(6);
  expect(container.querySelector('polygon')).toBeNull();
});

it('resolves the current cell only and never joins across a missing or repeated corner', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const { grid,topology } = store.getState();
  const ctx = { grid, topology, useTopology:true };
  const id = 'a|b';
  const cell = topology!.cells.get(id)!;
  const vertex = cell.boundaryVertices[0];
  const v = topology!.vertices.get(vertex)!;
  const first = cellArea(id,ctx)!;
  expect(first.polygon?.[0]).toEqual(v.position);
  expect(cellArea('border / 1',ctx)).toBeNull();
  expect(cellArea(gridCellAt(grid,1,1)!,ctx)).toBeNull();
  expect(cellArea(id,{...ctx,useTopology:false})).toBeNull();
  expect(cellArea(gridCellAt(grid,0,0)!,{...ctx,topology:null})).toBeNull();
  expect(cellCursor(id,ctx).polygon).toBeTruthy();
  topology!.vertices.delete(vertex);
  expect(cellCursor(id,ctx)).toEqual({ polygon:null, rect:null });
  expect(cellArea(id,ctx)).toBeNull();
  topology!.vertices.set(vertex,{...v,position:{x:13.75,y:49.25}});
  expect(cellArea(id,ctx)?.polygon?.[0]).toEqual({x:13.75,y:49.25});
  cell.boundaryVertices.push(vertex);
  expect(cellArea(id,ctx)).toBeNull();
});
