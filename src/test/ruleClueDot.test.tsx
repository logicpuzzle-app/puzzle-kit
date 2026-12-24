import { act, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SurfaceLayer } from '../components/canvas/SurfaceLayer';
import { hintDotOffset, hintPosition } from '../components/canvas/ringHintLayout';
import { lattice } from '../constraints/helpers/lattice';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { resolveBoardPoint } from '../utils/lineReferences';

it('leaves room around the dot for each numeric layout', () => {
  for (let count = 1; count <= 8; count++) {
    const [x, y] = hintDotOffset(count);
    expect(Math.max(Math.abs(x), Math.abs(y)) + 0.06).toBeLessThan(0.5);
    for (let i = 0; i < count; i++) {
      const [dx, dy] = hintPosition(count, i);
      expect(Math.hypot(x - dx, y - dy)).toBeGreaterThan(0.21);
    }
  }
});

it.each([true, false])('tracks a visible clue in the live coordinate system, topology=%s', useTopology => {
  const store = createPuzzleStore().useStore;
  store.getState().setGrid({ rows: 3, cols: 4, cellSize: 48 });
  expect(store.getState().setUseTopology(useTopology)).toEqual({ ok: true });
  store.setState({ currentSchemaId: null, workspaceRing: 'digits' });
  const state = store.getState();
  const board = lattice({ ...state, referenceMode: useTopology ? 'topology' : 'grid' })!;
  const cellId = board.cell(1, 2)!.id;
  const center = resolveBoardPoint(cellId, 'cell', state)!.position;
  const { cellSize } = state.grid;
  state.setActiveLayer('problem');
  expect(state.setRingClue(cellId, '1')).toBe(true);
  state.setActiveLayer('answer');
  expect(state.addSurface({ cellId, color: '#000000', displayMode: 'dot', layer: 'answer' })).toBeTruthy();
  const saved = store.getState().puzzle.answer;
  const { container } = render(<PuzzleStoreProvider store={store}><svg><SurfaceLayer layer="answer" /></svg></PuzzleStoreProvider>);
  function at(dx: number, dy: number) {
    const dot = container.querySelector('.surface-layer-answer circle')!;
    expect(Number(dot.getAttribute('cx'))).toBeCloseTo(center.x + dx * cellSize);
    expect(Number(dot.getAttribute('cy'))).toBeCloseTo(center.y + dy * cellSize);
  }
  at(0.32, 0.32);
  act(() => store.setState({ showProblemLayer: false }));
  at(0, 0);
  act(() => store.setState({ showProblemLayer: true }));
  at(0.32, 0.32);
  expect(store.getState().puzzle.answer).toBe(saved);
  act(() => {
    state.setActiveLayer('problem');
    state.setRingClue(cellId, '1,1');
  });
  at(0.34, -0.34);
  act(() => { state.setRingClue(cellId, ''); });
  at(0, 0);
  act(() => state.undo());
  at(0.34, -0.34);
  expect(store.getState().puzzle.answer).toEqual(saved);
});
