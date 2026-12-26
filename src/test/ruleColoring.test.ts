import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { lattice } from '../constraints/helpers/lattice';
import { fillProfile } from '../constraints/inputProfile';
import { runDataDrivenValidation } from '../constraints/validators';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverKitUrl } from '../solver/sdkInput';
import { vertexClueSlot, vertexSymbol } from '../utils/vertexClueSymbols';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

const session = (id: string, example = false) => createRuleSession(constraintCatalog.getSchema(id)!, example);
const common = { layer: 'problem' as const, size: 'large' as const, color: '#000000' };
const fill = (cellId: string) => ({ cellId, layer: 'answer' as const, color: '#000000' });
const number = (cellId: string, value: string) => ({ ...common, position: 'center' as const, cellId, value });
const vertex = (cellId: string, value: 0 | 1 | 2) => ({ ...common, pointType: 'vertex' as const, cellId,
  objectKey: vertexClueSlot, rotation: 0, symbolType: vertexSymbol(value) });

it.each(['cave', 'kurotto', 'aquapelago', 'yinyang', 'chainedb', 'tasquare', 'lightshadow', 'tilecity'])('%s protects givens and atomically restores underlying marks', pid => {
  const { store, schema } = session(pid);
  const s = store.getState();
  const cellId = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!.cell(0, 0)!.id;
  const id = s.addSurface(fill(cellId));
  expect(id).toBeTruthy();
  const clue = fillProfile(schema)!.clue;
  const added = clue === 'dots' ? s.addSymbol({ ...common, cellId, pointType: 'cell', rotation: 0, symbolType: 'circle' })
    : s.addNumber(number(cellId, '1'));
  expect(added).toBeTruthy();
  expect(store.getState().puzzle.answer.surfaces[id]).toBeUndefined();
  expect(s.addSurface(fill(cellId))).toBe('');
  s.undo();
  expect(store.getState().puzzle.answer.surfaces[id].cellId).toBe(cellId);
  s.redo();
  expect(store.getState().puzzle.answer.surfaces[id]).toBeUndefined();
});

it('allows black and white answers over Context numbers and rejects excess or stale clues', () => {
  const { store } = session('context');
  const s = store.getState();
  const cellId = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!.cell(0, 0)!.id;
  const id = s.addSurface(fill(cellId));
  expect(s.addNumber(number('cell-98-99', '1'))).toBe('');
  expect(s.addNumber(number(cellId, '5'))).toBe('');
  expect(s.addNumber(number(cellId, '0'))).toBeTruthy();
  expect(store.getState().puzzle.answer.surfaces[id].cellId).toBe(cellId);
  const view = solverBoard(store.getState());
  expect(solverKitUrl('context', view.grid, view.problem)).toContain('/0');
});

it('resolves a vertex and the shaded cell of the same spelling in their own scopes', () => {
  const { store, schema } = session('creek');
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
  const s = store.getState();
  const cell = 'a|b';
  expect(s.addSurface(fill('cell-98-99'))).toBe('');
  const shade = s.addSurface(fill(cell));
  expect(shade).toBeTruthy();
  expect(s.addSymbol(vertex('cell-0-0', 1))).toBe('');
  const id = s.addSymbol(vertex(cell, 1));
  expect(id).toBeTruthy();
  const check = () => runDataDrivenValidation(store.getState().puzzle, s.grid, schema, {}, s.topology, 'topology');
  expect(check().complete).toBe(true);
  const url = () => {
    const view = solverBoard(store.getState());
    return solverKitUrl('creek', view.grid, view.problem);
  };
  const first = url();
  expect(s.addSymbol(vertex(cell, 0))).toBe(id);
  expect(Object.keys(store.getState().puzzle.problem.symbols)).toEqual([id]);
  expect(store.getState().puzzle.answer.surfaces[shade].cellId).toBe(cell);
  expect(check().errors[0]).toMatchObject({ failcode: 'fillVertex', elements: [cell] });
  expect(url()).not.toBe(first);
  s.undo();
  expect(url()).toBe(first);
  expect(check().complete).toBe(true);
  for (const extra of [
    { ...fill(cell), displayMode: 'dot' as const },
    { ...fill('stale-cell'), color: '#A0FFA0' },
    { ...fill('a'), color: 'unexpected' },
    { ...fill('a'), layer: 'problem' as const },
  ]) {
    const invalid = structuredClone(store.getState().puzzle);
    invalid.answer.surfaces.extra = { ...extra, id: 'extra' };
    const result = runDataDrivenValidation(invalid, s.grid, schema, {}, s.topology, 'topology');
    expect(result.errors[0]?.failcode).toBe('unavailable');
  }
  const removed = structuredClone(store.getState().puzzle);
  removed.problem.symbols[id].cellId = 'vertex-9-9';
  expect(runDataDrivenValidation(removed, s.grid, schema, {}, s.topology, 'topology').errors[0].failcode).toBe('unavailable');
});

it.each([
  ['cave', '2', '2i', 'g2h'], ['dominion', 'B', '2i', 'g2h'], ['lightshadow', '1', '2i', 'g2h'],
])('maps %s by current position regardless of key spelling, map order or an earlier board', (pid, value, first, moved) => {
  const view = (swap: boolean) => {
    const copy = structuredClone(fixture);
    const topology = copy.topologySettings.topology;
    const rename = (id: string) => new Map([['a|b', swap ? 'cell-0-0' : 'a|b'],
      ['cell-0-0', swap ? 'a|b' : 'cell-0-0'], ['A', ' opaque '], ['a', 'β']]).get(id)!;
    for (const row of topology.cells.reverse()) {
      const cell = row[1] as { id: string; adjacentCells: string[] };
      row[0] = cell.id = rename(cell.id);
      cell.adjacentCells = cell.adjacentCells.map(rename);
    }
    for (const row of [...topology.edges, ...topology.vertices]) {
      const target = row[1] as { adjacentCells: string[] };
      target.adjacentCells = target.adjacentCells.map(rename);
    }
    const { store, schema } = session(pid);
    expect(store.getState().importPuzzle(JSON.stringify(copy))).toBe(true);
    store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
    expect(store.getState().addNumber(number('a|b', value))).toBeTruthy();
    expect(store.getState().addNumber(number('cell-98-99', value))).toBe('');
    return solverBoard(store.getState());
  };
  const urls = [false, true, false].map(swap => {
    const input = view(swap);
    return solverKitUrl(pid, input.grid, input.problem).split('/').at(-1);
  });
  expect(urls).toEqual([first, moved, first]);
});
