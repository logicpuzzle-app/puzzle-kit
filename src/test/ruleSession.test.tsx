import { arrowPuzzles } from '../constraints/schemas/arrowClues';
import { numberedLines } from '../constraints/schemas/numberedLines';
import { tilePuzzles } from '../constraints/schemas/tilePuzzles';
import { terrainLoops } from '../constraints/schemas/terrainLoops';
import { roomLoops } from '../constraints/schemas/roomLoops';
import { divisions } from '../constraints/schemas/divisions';
import { numberEntries } from '../constraints/schemas/numberEntries';
import { colorings } from '../constraints/schemas/coloring';
import { act, cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { rectangularBoard } from '../constraints/helpers/rectangularBoard';
import { createRuleSession, hasRuleExample } from '../rule-kit/session';
import PlayerApp from '../PlayerApp';
import EditApp from '../EditApp';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { autoSave } from '../utils/serialization';
import { saveConstraintState } from '../utils/storage';

vi.mock('../components/canvas', () => ({ PuzzleCanvas: () => null }));

const open = (pid: string, example = false) => createRuleSession(constraintCatalog.getSchema(pid)!, example).store;
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

it('keeps schema selection and editing history independent across rule sessions', () => {
  const simple = open('simpleloop'), sudoku = open('sudoku');
  expect(simple.getState().currentInputMode).toBe('empty');
  expect(simple.getState().showConstraintLayer).toBe(true);
  simple.getState().setActiveLayer('answer');
  expect(simple.getState().currentInputMode).toBe('line');
  expect(simple.getState().checkAnswer()?.complete).toBe(false);
  expect(sudoku.getState().currentSchemaId).toBe('sudoku');
  expect(sudoku.getState().grid).toMatchObject({ rows: 9, cols: 9, gridStyle: 'sudoku' });
  expect(sudoku.getState().lastValidationResult).toBeNull();
  expect(sudoku.getState().canUndo()).toBe(false);
});

it('opens only built-in problem data and leaves answers empty on a playable board', () => {
  const cases = constraintCatalog.getPuzzleIds().filter(hasRuleExample);
  expect(cases).toHaveLength(142);
  for (const pid of cases) {
    const store = open(pid, true);
    store.getState().setActiveLayer('answer');
    const state = store.getState();
    if (pid === 'kouchoku' || [...arrowPuzzles, ...numberedLines, ...colorings, ...numberEntries, ...tilePuzzles, ...divisions, ...roomLoops, ...terrainLoops].some(p => p.pid === pid)) expect(state.useTopology).toBe(true);
    else if (!['kakuro', 'hitori', 'hashikake', 'shikaku', 'fillomino', 'tapa', 'nonogram'].includes(pid))
      expect(state.useTopology).toBe(false);
    expect(state.currentSchemaId).toBe(pid);
    expect(state.showConstraintLayer).toBe(true);
    expect(state.grid.rows).toBeGreaterThan(0);
    expect(Object.values(state.puzzle.problem).some(layer => layer && Object.keys(layer).length), pid).toBe(true);
    expect(Object.values(state.puzzle.answer).some(layer => layer && Object.keys(layer).length), pid).toBe(false);
    expect(state.checkAnswer()?.complete, pid).toBe(false);
    expect(state.canUndo()).toBe(false);
  }
  expect(hasRuleExample('paint')).toBe(false);
  expect(() => open('paint', true)).toThrow(/example/);
});

it('neither restores nor overwrites the normal board, input settings or autosave', async () => {
  vi.useFakeTimers();
  const previous = open('sudoku').getState();
  autoSave(previous.grid, previous.puzzle);
  saveConstraintState('sudoku', 'number', {});
  const snapshot = { ...localStorage };
  expect(Object.keys(snapshot).length).toBeGreaterThan(0);
  const store = open('nurikabe', true);
  const session = (player: boolean) => (
    <StrictMode><PuzzleStoreProvider store={store}>
      {player ? <PlayerApp temporary /> : <EditApp temporary />}
    </PuzzleStoreProvider></StrictMode>
  );
  const view = render(session(false));
  expect(store.getState().activeLayer).toBe('problem');
  view.rerender(session(true));
  expect(store.getState().activeLayer).toBe('answer');
  act(() => {
    store.getState().setInputMode('shade');
    store.getState().setValidationOverride('nurikabe.shade-connected', false);
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  view.unmount();
  expect(store.getState().currentSchemaId).toBe('nurikabe');
  expect(store.getState().currentInputMode).toBe('shade');
  expect(store.getState().grid.rows).toBe(5);
  expect({ ...localStorage }).toEqual(snapshot);
});

it('still restores the local puzzle and preset in a standalone player', async () => {
  const board = open('nurikabe', true).getState();
  autoSave(board.grid, board.puzzle, undefined, undefined, {
    currentSchemaId: 'nurikabe',
    currentInputMode: 'shade',
    showConstraintLayer: true,
    savedInputModes: { edit: 'number', play: 'shade' },
    highlightOverrides: {}, validationOverrides: {},
  });
  const store = open('simpleloop');
  const view = render(<StrictMode><PuzzleStoreProvider store={store}>
    <PlayerApp />
  </PuzzleStoreProvider></StrictMode>);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  expect(store.getState().currentSchemaId).toBe('nurikabe');
  expect(store.getState().currentInputMode).toBe('shade');
  expect(store.getState().grid.rows).toBe(5);
  view.unmount();
});

it.each(['sudoku', 'simplegako', 'kakuro', 'numlin'])('checks an entered solution and undo for %s without a solver', pid => {
  const store = open(pid, true);
  store.getState().setActiveLayer('answer');
  const { grid, useTopology, topology, addNumber, addLine } = store.getState();
  const board = rectangularBoard({ grid, topology, referenceMode: useTopology ? 'topology' : 'grid' })!;
  const color = '#000000';
  const cell = (r: number, c: number) => board.at(r, c)!.id;
  const enter = (r: number, c: number, n: number) =>
    addNumber({ cellId: cell(r, c), value: String(n), color, position: 'center', size: 'large', layer: 'answer' });
  if (pid === 'sudoku') {
    for (let r = 0; r < 9; r++) enter(r, r, ((r * 4 + Math.floor(r / 3)) % 9) + 1);
  } else if (pid === 'kakuro') {
    enter(1, 1, 1); enter(1, 2, 2); enter(2, 1, 3); enter(2, 2, 4);
  } else if (pid === 'simplegako') {
    enter(0, 1, 3);
  } else {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      addLine({ from: cell(r, c), to: cell(r, c + 1), fromType: 'cell', toType: 'cell', lineTarget: 'cell',
        layer: 'answer', style: 'solid', thickness: 'normal', color });
    }
  }
  expect(store.getState().checkAnswer()).toMatchObject({ complete: true, errors: [] });
  store.getState().undo();
  expect(store.getState().checkAnswer()?.complete).toBe(false);
});
