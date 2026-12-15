import { act, cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { createRuleSession, ruleExample } from '../rule-kit/session';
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
  const cases = constraintCatalog.getPuzzleIds().filter(pid => ruleExample(pid));
  expect(cases).toEqual(expect.arrayContaining(['slither', 'mashu', 'nurikabe', 'yajilin']));
  for (const pid of cases) {
    const store = open(pid, true);
    store.getState().setActiveLayer('answer');
    const state = store.getState();
    expect(state.useTopology).toBe(false);
    expect(state.currentSchemaId).toBe(pid);
    expect(state.showConstraintLayer).toBe(true);
    expect(state.grid.rows).toBeGreaterThan(0);
    expect(Object.values(state.puzzle.problem).some(layer => layer && Object.keys(layer).length), pid).toBe(true);
    expect(Object.values(state.puzzle.answer).some(layer => layer && Object.keys(layer).length), pid).toBe(false);
    expect(state.checkAnswer()?.complete, pid).toBe(false);
    expect(state.canUndo()).toBe(false);
  }
  expect(ruleExample('numlin')).toBeNull();
  expect(() => open('numlin', true)).toThrow(/example/);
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
