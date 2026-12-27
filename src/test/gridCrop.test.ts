import { it, expect } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { gridSlots } from '../utils/gridReferences';
import { resolveLinePoints } from '../utils/lineReferences';
import fixture from '../../e2e/fixtures/line-opaque-board.json';

function legacy(shape: 'square' | 'hex' = 'square') {
  const store = createPuzzleStore().useStore;
  const s = store.getState();
  s.newPuzzle({ rows: 5, cols: 5, gridType: shape });
  expect(s.setUseTopology(false).ok).toBe(true);
  s.setActiveLayer('answer');
  return store;
}
const style = { color: '#000000', layer: 'problem' as const, style: 'solid' as const, thickness: 'normal' as const };

it.each(['square', 'hex'] as const)('Grid %s crop previews and saves only surviving marks', shape => {
  const store = legacy(shape), s = store.getState();
  const slots = gridSlots(s.grid);
  const keep = slots.cell(1, 1), drop = slots.cell(0, 4);
  const a = s.addSurface({ layer: 'answer', cellId: keep, color: '#111' });
  const b = s.addSurface({ layer: 'answer', cellId: drop, color: '#333' });
  store.setState({ hoverCell: drop, cursorCell: keep, selectedElements: [a, b] });
  const before = store.getState();
  s.setPreviewGrid({ ...s.grid, cols: 3 });
  expect(store.getState().previewState?.useTopology).toBe(false);
  const expected = { [a]: before.puzzle.answer.surfaces[a] };
  expect(store.getState().previewState?.puzzle.answer.surfaces).toEqual(expected);
  expect(store.getState().puzzle).toBe(before.puzzle);
  s.resizeGrid({ cols: 3 });
  const cropped = store.getState();
  expect(cropped).toMatchObject({ grid: { cols: 3 }, selectedElements: [a], hoverCell: null, cursorCell: keep });
  expect(cropped.puzzle.answer.surfaces).toEqual(expected);
  const copy = createPuzzleStore().useStore;
  expect(copy.getState().importPuzzle(s.exportPuzzle())).toBe(true);
  expect(copy.getState().puzzle.answer.surfaces).toEqual(expected);
  copy.getState().resizeGrid({ cols: 5 });
  expect(copy.getState().grid.cols).toBe(5);
  expect(copy.getState().puzzle.answer.surfaces).toEqual(expected);
  s.undo();
  expect(store.getState().puzzle).toEqual(before.puzzle);
  expect(store.getState()).toMatchObject({ selectedElements: [a, b], hoverCell: drop, cursorCell: keep });
  s.redo();
  expect(store.getState().puzzle).toEqual(cropped.puzzle);
});

it.each([true, false])('drops deleted targets from every nested trial and replays after accept=%s', accept => {
  const store = legacy(), s = store.getState();
  const { cell } = gridSlots(s.grid);
  const paint = (col: number) => s.addSurface({ layer: 'answer', cellId: cell(0, col), color: '#111' });
  const marks = () => new Set(Object.keys(store.getState().puzzle.answer.surfaces));
  const removed = paint(4);
  s.enterTrial();
  const kept = paint(1);
  s.enterTrial();
  paint(2);
  s.resizeGrid({ cols: 3 });
  expect(store.getState().trialStack.map(layer => Object.keys(layer.surfaces))).toEqual([[], [kept]]);
  s.rejectCurrentTrial();
  if (accept) s.acceptTrial(); else s.rejectTrial();
  expect(marks()).toEqual(new Set(accept ? [kept] : []));
  s.undo();
  expect(store.getState()).toMatchObject({ grid: { cols: 5 }, trialStack: [], trialStage: 0 });
  expect(marks()).toEqual(new Set(accept ? [removed, kept] : [removed]));
  s.redo();
  expect(store.getState().grid.cols).toBe(3);
  s.resizeGrid({ cols: 5 });
  expect(marks()).toEqual(new Set(accept ? [kept] : []));
});

it('rekeys visible and hidden Grid records across margin edits without aliasing a neighbor', () => {
  const store = legacy(), s = store.getState();
  const old = gridSlots(s.grid);
  const cell = old.cell(2, 2);
  const from = old.vertex(2, 2), to = old.vertex(2, 3);
  const line = s.addLine({ ...style, from, to, fromType: 'vertex', toType: 'vertex', edgeId: old.edge('h', 2, 2), lineTarget: 'edge' });
  const black = s.addSurface({ cellId: cell, layer: 'answer', color: '#111' });
  const vertex = [...s.topology!.vertices.values()].find(v => v.row === 2 && v.col === 2)!;
  const note = s.addVertexSurface({ vertexId: vertex.id, layer: 'answer', color: '#333' });
  s.setCellDisabled(cell, true);
  const base = store.getState();
  expect(base.grid.voidCells).toContain(cell);
  s.setGrid({ marginTop: 1, marginLeft: 1 });
  const moved = store.getState();
  expect(moved.grid).toMatchObject({ marginTop: 1, marginLeft: 1 });
  const now = gridSlots(moved.grid);
  const changed = moved.puzzle.problem.lines[line];
  expect(changed).toEqual({ ...base.puzzle.problem.lines[line], from: now.vertex(3, 3), to: now.vertex(3, 4), edgeId: now.edge('h', 3, 3) });
  expect(resolveLinePoints(changed, moved)?.map(p => p.position)).toEqual(
    resolveLinePoints(base.puzzle.problem.lines[line], base)!.map(p => ({ x: p.position.x + s.grid.cellSize, y: p.position.y + s.grid.cellSize })));
  expect(moved.grid.voidCells).toContain(now.cell(2, 2));
  expect(moved.puzzle.answer.surfaces[black].cellId).toBe(cell);
  expect(moved.puzzle.answer.vertexSurfaces![note].vertexId).toBe(vertex.id);
  expect(moved.topology!.exclusionBase!.vertices.get(vertex.id)).toMatchObject({ row: 3, col: 3 });
  s.setGrid({ marginTop: 0, marginLeft: 0 });
  expect(store.getState().puzzle).toEqual(base.puzzle);
  s.setCellDisabled(cell, false);
  expect(store.getState().puzzle.answer.surfaces[black]).toEqual(base.puzzle.answer.surfaces[black]);
});

it('filters typed targets on a renamed graph, including records where cell and vertex IDs collide', () => {
  const store = createPuzzleStore().useStore;
  // The vertex at the origin shares an ID with a cell in the removed column.
  expect(store.getState().importPuzzle(JSON.stringify(fixture).replaceAll('vertex/@0', 'cell-99-99'))).toBe(true);
  expect(store.getState().setUseTopology(false).ok).toBe(true);
  const s = store.getState();
  const { cell, vertex, edge } = gridSlots(s.grid);
  const keep = cell(0, 1), drop = cell(0, 2);
  const edgeKeep = edge('v', 0, 2), edgeDrop = edge('v', 0, 3);
  const retained = s.addLine({ ...style, from: keep, fromType: 'cell', to: vertex(0, 0), toType: 'vertex' });
  const removed = s.addLine({ ...style, from: drop, fromType: 'cell', to: vertex(0, 0), toType: 'vertex' });
  const free = s.addLine({ ...style, isFree: true, fromX: 24, fromY: 25, toX: 34, toY: 36 });
  const note = s.addVertexSurface({ vertexId: 'cell-99-99', layer: 'answer', color: '#fff' });
  s.addCage({ cells: [keep, drop], layer: 'problem', style: 'dashed', color: '#000000' });
  s.addSpecial({ type: 'thermo', points: [keep, drop], layer: 'problem', color: '#000000' });
  const p = store.getState().puzzle;
  store.setState({ puzzle: { ...p,
    problem: { ...p.problem,
      lineGroups: { g: { id: 'g', lineIds: [retained, removed], groupType: 'arrow', layer: 'problem' } },
      walls: { stay: { ...style, id: 'stay', edgeId: edgeKeep }, out: { ...style, id: 'out', edgeId: edgeDrop } },
      borders: { left: { edgeId: edgeKeep }, right: { edgeId: edgeDrop } },
      roomMap: { [keep]: 2, [drop]: 4 },
      tapaClues: { a: { cellId: keep, values: [1, 3] }, b: { cellId: drop, value: 1 } },
    },
    solutionArea: { cells: [keep, drop], enabled: true },
    multicolorSurfaces: { item: { id: 'item', cellId: drop, colors: [1, 2], pattern: 'cross', layer: 'answer' } },
  } });
  const before = store.getState().puzzle;
  s.resizeGrid({ cols: 2 });
  const { puzzle, topology, grid } = store.getState();
  expect(grid.cols).toBe(2);
  expect(topology!.cells.has('cell-99-99')).toBe(false);
  expect(topology!.vertices.has('cell-99-99')).toBe(true);
  expect(puzzle.answer.vertexSurfaces![note]).toEqual(before.answer.vertexSurfaces![note]);
  const problem = puzzle.problem;
  expect(problem.lines).toEqual({ [retained]: p.problem.lines[retained], [free]: p.problem.lines[free] });
  expect(problem.lineGroups!.g.lineIds).toEqual([retained]);
  expect(Object.keys(problem.walls)).toEqual(['stay']);
  expect(problem.walls.stay.edgeId).toBe(edgeKeep);
  expect(problem.borders).toEqual({ left: { edgeId: edgeKeep } });
  expect(problem.cages).toEqual({});
  expect(problem.specials).toEqual({});
  expect(problem.roomMap).toEqual({ [keep]: 2 });
  expect(problem.tapaClues).toEqual({ a: { cellId: keep, values: [1, 3] } });
  expect(puzzle.multicolorSurfaces).toEqual({});
  expect(puzzle.solutionArea!.cells).toEqual([keep]);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(puzzle);
});

it.each(['unresolved cell', 'wrong kind', 'dangling group', 'unknown trial data', 'invalid graph'] as const)(
  'blocks a partial resize with %s, including preview, history and trial layers', failure => {
    const store = legacy(), s = store.getState();
    const slots = gridSlots(s.grid);
    s.addSurface({ layer: 'answer', cellId: slots.cell(0, 4), color: '#555' });
    s.enterTrial();
    if (failure === 'unresolved cell' || failure === 'wrong kind') {
      // A later wider grid would have this coordinate. It is not an existing target.
      const id = failure === 'wrong kind' ? slots.vertex(0, 0) : 'cell-0-5';
      s.addSurface({ layer: 'problem', cellId: id, color: '#555' });
    } else if (failure === 'dangling group') {
      const p = store.getState().puzzle;
      store.setState({ puzzle: { ...p, problem: { ...p.problem,
        lineGroups: { g: { id: 'g', lineIds: ['constructor'], groupType: 'arrow', layer: 'problem' } },
      } } });
    } else if (failure === 'unknown trial data') {
      const invalid = { ...store.getState().trialStack[0], extra: { target: slots.cell(0, 4) } };
      store.setState({ trialStack: [invalid] });
    } else {
      store.setState({ topology: { ...s.topology!, edges: new Map() } });
    }
    const before = store.getState(), history = before.historyManager.getState();
    const cols = failure === 'unresolved cell' ? 6 : 3;
    s.setPreviewGrid({ ...s.grid, cols });
    expect(store.getState().previewTopology).toBeNull();
    expect(store.getState().previewState).toBeNull();
    s.resizeGrid({ cols });
    const after = store.getState();
    expect(after.gridChangeBlocked).toBe(true);
    for (const field of ['grid', 'topology', 'puzzle', 'trialStack'] as const) expect(after[field]).toBe(before[field]);
    expect(after.historyManager.getState()).toEqual(history);
  },
);

it('keeps the same hex cells through an odd top margin then crops a column', () => {
  const store = legacy('hex'), s = store.getState();
  const { cell } = gridSlots(s.grid);
  const kept = s.addSurface({ layer: 'answer', cellId: cell(0, 1), color: '#111' });
  s.addSurface({ layer: 'answer', cellId: cell(2, 4), color: '#555' });
  const before = store.getState();
  s.setGrid({ marginLeft: 1, marginTop: 1, cols: 4 });
  expect(store.getState().grid).toMatchObject({ marginLeft: 1, marginTop: 1, cols: 4, hexRowOffset: 1 });
  expect(store.getState().puzzle.answer.surfaces).toEqual({ [kept]: before.puzzle.answer.surfaces[kept] });
  s.undo();
  expect(store.getState().puzzle).toEqual(before.puzzle);
});

it.each(['extra edge owner', 'wrong owner', 'unattached corner', 'removed side', 'swapped vertex', 'duplicate slot'] as const)(
  'rejects corrupt square incidence even when entity counts still match (%s)', failure => {
    const store = legacy(), s = store.getState();
    const graph = structuredClone(s.topology!);
    const { cell } = gridSlots(s.grid);
    const first = [...graph.cells.values()].find(node => node.index?.[0] === 0 && node.index?.[1] === 0)!;
    const v = graph.vertices.get(first.boundaryVertices[0])!;
    const e = graph.edges.get(first.boundaryEdges[0])!;
    const other = [...graph.cells.values()].find(node => node.index?.[0] === 4 && node.index?.[1] === 4)!;
    switch (failure) {
      case 'extra edge owner': e.adjacentCells.push(first.id); break;
      case 'wrong owner': e.adjacentCells = [other.id]; break;
      case 'unattached corner': v.adjacentCells = []; break;
      case 'removed side': first.boundaryEdges[0] = other.boundaryEdges[0]; break;
      case 'swapped vertex': v.position = graph.vertices.get(other.boundaryVertices[0])!.position; break;
      case 'duplicate slot': other.index = first.index; other.center = first.center; break;
    }
    store.setState({ topology: graph });
    s.addSurface({ cellId: cell(0, 0), color: '#111', layer: 'answer' });
    expect(s.setUseTopology(true).ok).toBe(false);
    const before = store.getState();
    s.resizeGrid({ cols: 4 });
    expect(store.getState().gridChangeBlocked).toBe(true);
    expect(store.getState().puzzle).toBe(before.puzzle);
    expect(store.getState().topology).toBe(graph);
  },
);

it('never keeps a selection solely because a room-map cell has the same ID', () => {
  const store = legacy(), s = store.getState();
  const { cell } = gridSlots(s.grid);
  const id = cell(0, 0);
  const p = s.puzzle;
  store.setState({ selectedElements: [id], puzzle: { ...p,
    problem: { ...p.problem, roomMap: { [id]: 2 } },
    answer: { ...p.answer, surfaces: { [id]: { id, cellId: cell(0, 4), layer: 'answer', color: '#111' } } },
  } });
  s.resizeGrid({ cols: 3 });
  expect(store.getState().puzzle.problem.roomMap).toEqual({ [id]: 2 });
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(store.getState().selectedElements).toEqual([]);
  s.undo();
  expect(store.getState().selectedElements).toEqual([id]);
});
