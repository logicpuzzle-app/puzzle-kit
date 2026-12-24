import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { solverBoard } from '../rule-kit/solverBoard';
import { createRuleSession } from '../rule-kit/session';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { getLitsBoard } from '../constraints/helpers/lits';
import { getLitsBorders, litsBorderKey } from '../constraints/helpers/litsBorders';
import { gridRooms } from '../constraints/helpers/roomPartition';
import { projectBoardReferences } from '../utils/referenceModeMigration';
import { generatePuzzlinkUrl } from '../utils/puzzlinkExporter';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';
import { runDataDrivenValidation } from '../constraints/validators';
import fixture from '../../e2e/fixtures/line-opaque-board.json';

it('checks the drawn partition and encodes it for the solver across edit, undo and redo', () => {
  const store = createPuzzleStore().useStore;
  store.getState().newPuzzle({ rows: 2, cols: 2, gridType: 'square' });
  store.getState().setCurrentSchemaId('norinori');
  store.getState().setActiveLayer('problem');
  const state = store.getState();
  const board = getLitsBoard(state)!;
  const borders = getLitsBorders(state, board)!;
  const cells = [0, 1].map(c => board.at(0, c)!.id);
  for (const cellId of cells) state.addSurface({ cellId, color: '#000000', layer: 'answer' });
  const validate = () => store.getState().checkAnswer()!;
  const url = () => {
    const view = projectBoardReferences(store.getState(), false);
    return generatePuzzlinkUrl('norinori', view.grid, view.puzzle.problem);
  };
  expect(validate().complete).toBe(true);
  expect(url()).toMatch(/\/00$/);
  for (const [c, top] of cells.entries()) {
    const edge = borders.between.get(litsBorderKey(top, board.at(1, c)!.id))!;
    state.addLine({ edgeId: edge.id, from: edge.from, to: edge.to, fromType: 'vertex', toType: 'vertex',
      lineTarget: 'edge', layer: 'problem', style: 'solid', thickness: 'normal', color: '#000000' });
  }
  expect(validate().errors.map(e => e.ruleId)).toContain('norinori.room-shade-required');
  expect(url()).toMatch(/\/0o$/);
  state.undo();
  expect(validate().complete).toBe(true);
  state.redo();
  expect(validate().complete).toBe(false);
  expect(url()).toMatch(/\/0o$/);
});

it('reports failing cells in the original Topology and leaves its history untouched', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.getState().setCurrentSchemaId('heyawake');
  const state = store.getState();
  const board = getLitsBoard(state)!;
  const ids = [0, 1].map(c => board.at(0, c)!.id);
  for (const cellId of ids) state.addSurface({ cellId, color: '#000000', layer: 'answer' });
  const before = store.getState();
  const history = before.historyManager.getState();
  const result = before.checkAnswer()!;
  expect(result.errors.map(e => e.elements)).toContainEqual(ids);
  expect(store.getState().puzzle).toBe(before.puzzle);
  expect(store.getState().topology).toBe(before.topology);
  expect(before.historyManager.getState()).toEqual(history);
  const schema = constraintCatalog.getSchema('heyawake')!;
  const missing = runDataDrivenValidation(before.puzzle, before.grid, schema, {}, null, 'topology');
  expect(missing).toMatchObject({ complete: false, undecided: true, errors: [{ failcode: 'unavailable' }] });
});

it.each(['heyawake', 'ayeheya', 'akichi', 'nanro', 'norinori'])('resolves %s rooms without saved labels', pid => {
  const { store, schema } = createRuleSession(constraintCatalog.getSchema(pid)!, true);
  const { puzzle, grid } = store.getState();
  const problem = { ...puzzle.problem, roomMap: undefined };
  const partition = gridRooms(grid, { ...puzzle, problem })!;
  expect(new Set(Object.values(partition.roomMap)).size).toBeGreaterThan(1);
  const invalid = { ...problem, roomMap: { missing: 1 } };
  const errors = runDataDrivenValidation({ ...puzzle, problem: invalid }, grid, schema, {}, null, 'grid').errors;
  expect(errors[0].failcode).toEqual('unavailable');
});

it('keeps the explicit imported map in sync when a divider is erased and reinstated', () => {
  const store = createPuzzleStore().useStore;
  const { state, grid } = parsePuzzlinkUrl('https://puzz.link/p?norinori/2/2/0o')!;
  store.getState().setGrid(grid);
  store.setState({ puzzle: state, useTopology: false });
  store.getState().setCurrentSchemaId('norinori');
  store.getState().setActiveLayer('problem');
  const original = store.getState().puzzle.problem;
  const labels = () => new Set(Object.values(store.getState().puzzle.problem.roomMap!)).size;
  expect(labels()).toBe(2);
  store.getState().removeLine(Object.keys(original.lines)[0]);
  expect(labels()).toBe(1);
  store.getState().undo();
  expect(store.getState().puzzle.problem.roomMap).toEqual(original.roomMap);
  store.getState().redo();
  expect(labels()).toBe(1);
});

it('round-trips complete and partial solver answers through the original graph and rejects stale views', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.getState().setCurrentSchemaId('norinori');
  const state = store.getState();
  const view = solverBoard(state);
  const original = getLitsBoard(state)!;
  const projected = getLitsBoard({ ...state, topology: null, grid: view.grid, useTopology: false })!;
  const source = original.at(0, 1)!.id;
  const cellId = projected.at(0, 1)!.id;
  expect(cellId).not.toBe(source);
  const surface = { id: 'mark', cellId, color: '#000000', layer: 'answer' as const };
  const answer = { ...state.puzzle.answer, surfaces: { mark: surface } };
  const restored = view.result({ success: true, answer, partialAnswer: answer });
  expect(restored.answer!.surfaces.mark.cellId).toBe(source);
  expect(restored.partialAnswer!.surfaces.mark.cellId).toBe(source);
  expect(answer.surfaces.mark.cellId).toBe(cellId);
  expect(view.matches(store.getState())).toBe(true);
  state.addNumber({ layer: 'problem', cellId: source, value: '1', size: 'medium', position: 'center', color: '#000000' });
  expect(view.matches(store.getState())).toBe(false);
  expect(() => solverBoard({ ...state, topology: null, useTopology: true })).toThrow();
});
