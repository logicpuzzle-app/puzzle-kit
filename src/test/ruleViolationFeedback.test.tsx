import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starBattle } from '../../e2e/fixtures/star-battle';
import { HighlightLayer } from '../components/canvas/HighlightLayer';
import { lattice } from '../constraints/helpers/lattice';
import i18n from '../i18n';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { requestProgram } from '../rule-kit/worker';
import { ProgramFeedback, ProgramGuide, ProgramTools } from '../rules/ProgramBoard';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';

vi.mock('../rule-kit/worker', () => ({ requestProgram: vi.fn() }));
const send = vi.mocked(requestProgram);
const [program] = readRuleRuntime(starBattle, puzzleKitHost).programs;
const report = {
  supported: true, complete: true,
  violations: [{ rule: 'star-touch', places: [['shade', 0], ['shade', 6]], stage: 'immediate', text: 'Ignored' }],
};
const original = i18n.language;

beforeEach(async () => {
  send.mockReset();
  await i18n.changeLanguage('en');
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage(original);
});

function board({ edited = false, changedQuota = false, second = 6 } = {}) {
  const session = createProgramSession(program, 'Example', true);
  if (edited) session.text = { ...program.doc, en: ['My first rule', 'Second rule', 'Unrelated note'] };
  const { store } = session;
  const state = store.getState();
  const cells = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!.rows.flat();
  state.setActiveLayer('answer');
  for (const i of [0, second]) state.addSymbol({
    cellId: cells[i], layer: 'answer', pointType: 'cell', symbolType: 'star-filled',
    rotation: 0, color: '#000', size: 'large',
  });
  if (changedQuota) {
    state.setActiveLayer('problem');
    expect(state.setClusterSize(2)).toBe(true);
    state.setActiveLayer('answer');
  }
  const { container, unmount } = render(<ProgramFeedback>
    <ProgramGuide session={session} />
    <PuzzleStoreProvider store={store}>
      <ProgramTools session={session} />
      <svg><HighlightLayer /></svg>
    </PuzzleStoreProvider>
  </ProgramFeedback>);
  const check = async () => act(async () => { fireEvent.click(screen.getByText('Check progress')); });
  const result = screen.getByRole('status');
  const fills = () => container.querySelectorAll('polygon');
  const lines = () => container.querySelectorAll('li mark');
  return { store, check, result, fills, lines, unmount };
}

function deferDetails() {
  let resolve!: (report: unknown) => void;
  const response = new Promise<unknown>(done => { resolve = done; });
  send.mockResolvedValueOnce({ ok: false }).mockReturnValueOnce(response);
  return async () => act(async () => { resolve(report); });
}

it.each(['undo', 'switch', 'unmount', 'check'])('discards late details after %s', async action => {
  const { store, check, result, fills, lines, unmount } = board();
  const finish = deferDetails();
  await check();
  const signal = send.mock.calls[1][1];
  expect(signal.aborted).toBe(false);
  expect(result).toHaveAttribute('data-result', 'conflict');
  expect(result).toHaveTextContent('No solution matches');
  if (action === 'undo') act(() => { store.getState().undo(); });
  if (action === 'switch') act(() => { store.getState().setActiveLayer('problem'); });
  if (action === 'unmount') unmount();
  if (action === 'check') {
    send.mockResolvedValueOnce({ ok: true });
    await check();
  }
  expect(signal.aborted).toBe(true);
  await finish();
  expect(lines()).toHaveLength(0);
  expect(fills()).toHaveLength(0);
  if (action === 'check') expect(result).toHaveAttribute('data-result', 'possible');
  if (action === 'undo') expect(result).not.toHaveAttribute('data-result');
});

it('keeps just the verdict if the optional inspection fails or an unknown place follows a valid pair', async () => {
  const { check, result, lines, fills } = board();
  send.mockResolvedValueOnce({ ok: false }).mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ...report, violations: [
      ...report.violations, { ...report.violations[0], places: [['shade', 0], ['shade', 92]] },
    ] });
  for (let i = 0; i < 2; i++) {
    await check();
    expect(result).toHaveAttribute('data-result', 'conflict');
    expect(result).toHaveTextContent('No solution matches');
    expect(lines()).toHaveLength(0);
    expect(fills()).toHaveLength(0);
  }
});

it('links only the installed text and removes the highlights when the problem changes', async () => {
  const { store, check, result, lines, fills } = board({ changedQuota: true });
  send.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce(report);
  await check();
  expect(fills()).toHaveLength(2);
  expect(lines()).toHaveLength(1);
  expect(result).toHaveTextContent('Two stars touch.');
  expect(result.querySelector('button')).toHaveAccessibleName(/View rules/);
  await act(async () => { await i18n.changeLanguage('ja'); });
  expect(result).toHaveTextContent('星が隣り合っています。');
  expect(lines()[0]).toHaveTextContent(starBattle.records[0].ja[2]);
  act(() => { store.setState({ showAnswerLayer: false }); });
  expect(fills()).toHaveLength(0);
  act(() => { store.setState({ showAnswerLayer: true }); });
  expect(fills()).toHaveLength(2);
  act(() => { store.getState().undo(); });
  expect(store.getState().puzzle.problem.ruleParameters?.clusterSize).toBe(1);
  expect(result).not.toHaveAttribute('data-result');
  expect(fills()).toHaveLength(0);
  expect(lines()).toHaveLength(0);
});

it('never links a rewritten or imported line by the position of the original text', async () => {
  const { check, result, lines, fills } = board({ edited: true });
  send.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce(report);
  await check();
  expect(result).toHaveTextContent('Two stars touch.');
  expect(result.querySelector('button')).toBeNull();
  expect(fills()).toHaveLength(2);
  expect(lines()).toHaveLength(0);
});

it('does not invent a local reason when a global conflict has no reported places', async () => {
  // Opposite ends of the first two rows leave no solution on this board.
  const { check, result, lines, fills } = board({ second: 9 });
  send.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ...report, violations: [] });
  await check();
  expect(send).toHaveBeenCalledTimes(2);
  expect(result).toHaveAttribute('data-result', 'conflict');
  expect(result.querySelector('button')).toBeNull();
  expect(fills()).toHaveLength(0);
  expect(lines()).toHaveLength(0);
});
