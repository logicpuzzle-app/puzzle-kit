import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import geometry from '../../e2e/fixtures/diagonal-vertices.json';
import { HighlightLayer } from '../components/canvas/HighlightLayer';
import { ViolationLayer } from '../components/canvas/ViolationLayer';
import { lattice } from '../constraints/helpers/lattice';
import i18n from '../i18n';
import { bindProgramCheck, type ProgramChecker } from '../rule-kit/programProvider';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession, type ProgramSession } from '../rule-kit/session';
import { requestProgram } from '../rule-kit/worker';
import { ProgramFeedback, ProgramGuide, ProgramTools } from '../rules/ProgramBoard';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';

vi.mock('../rule-kit/worker', () => ({ requestProgram: vi.fn() }));
const send = vi.mocked(requestProgram);
const runtime = readRuleRuntime(geometry, puzzleKitHost);
const [slant, shaka] = runtime.programs;
const original = i18n.language;
beforeEach(async () => { send.mockReset(); await i18n.changeLanguage('ja'); });
afterEach(async () => { cleanup(); await i18n.changeLanguage(original); });

function view(session: ProgramSession) {
  return <ProgramFeedback>
    <ProgramGuide session={session} />
    <PuzzleStoreProvider store={session.store}>
      <ProgramTools session={session} />
      <svg><HighlightLayer /><ViolationLayer /></svg>
    </PuzzleStoreProvider>
  </ProgramFeedback>;
}

function example() {
  const session = createProgramSession(slant, 'Slant', true);
  const { store } = session;
  const state = store.getState();
  const cellId = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!.rows[0][0];
  state.setActiveLayer('answer');
  expect(state.addSymbol({ cellId, layer: 'answer', pointType: 'cell', symbolType: 'diagonal-slash',
    rotation: 0, color: 'blue', size: 'large' })).toBeTruthy();
  const { container, rerender, unmount } = render(view(session));
  const status = () => screen.getByRole('status');
  const check = () => act(async () => { fireEvent.click(screen.getByText('途中チェック')); });
  const marks = () => container.querySelectorAll('li mark, [data-violation-vertex], [fill="#dc2626"]');
  const replace = (same: boolean) => {
    const replacement = createProgramSession(same ? slant : shaka, 'Next', true);
    replacement.store.getState().setActiveLayer('answer');
    rerender(view(replacement));
  };
  return { store, check, marks, status, replace, unmount };
}

it.each(['undo', 'switch', 'replace', 'unmount'])('ignores a late verdict after %s', async action => {
  const { store, check, marks, status, replace, unmount } = example();
  let complete!: (result: unknown) => void;
  send.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  await check();
  expect(status()).toHaveAttribute('data-result', 'checking');
  const signal = send.mock.calls[0][1];
  expect(signal.aborted).toBe(false);
  if (action === 'undo') act(() => { store.getState().undo(); });
  if (action === 'switch') act(() => { store.getState().setActiveLayer('problem'); });
  if (action === 'replace') replace(true);
  if (action === 'unmount') unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => { complete({ ok: false }); });
  expect(marks()).toHaveLength(0);
  if (action === 'undo' || action === 'replace') expect(status()).not.toHaveAttribute('data-result');
});

it('keeps feedback out of history and clears both verdict and overlay across examples', async () => {
  const { store, check, status, marks, replace } = example();
  const before = store.getState().puzzle;
  send.mockResolvedValueOnce({ ok: false });
  await check();
  expect(send).toHaveBeenCalledTimes(1);
  expect(marks()).toHaveLength(3);
  expect(screen.getByRole('button', { name: /集まる斜線の本数.*ルールを確認/ })).toBeEnabled();
  expect(store.getState().puzzle).toBe(before);
  act(() => { store.setState({ showAnswerLayer: false }); });
  expect(marks()).toHaveLength(1);
  act(() => { store.setState({ showAnswerLayer: true }); });
  expect(marks()).toHaveLength(3);
  await act(async () => { await i18n.changeLanguage('en'); });
  expect(status()).toHaveTextContent('The diagonal count conflicts with this number.');
  expect(status().querySelector('button')).toBeNull();
  expect(marks()).toHaveLength(2);
  replace(false);
  expect(marks()).toHaveLength(0);
  expect(status()).not.toHaveAttribute('data-result');
});

it('drops the active explanation if the next check returns a corrupt verdict', async () => {
  const { check, marks, status } = example();
  send.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: false, solved: true });
  await check();
  expect(marks()).toHaveLength(3);
  await check();
  expect(status()).toHaveAttribute('data-result', 'checkError');
  expect(marks()).toHaveLength(0);
});

it('does not turn a local rule check into a proof of completion', async () => {
  const checker = vi.fn<ProgramChecker>();
  checker.mockReturnValueOnce('clear').mockReturnValueOnce('violation')
    .mockReturnValueOnce('possible').mockReturnValueOnce('incorrect').mockReturnValueOnce('correct');
  const release = bindProgramCheck(runtime, slant, checker);
  try {
    const { check, status, marks } = example();
    const judge = () => act(async () => { fireEvent.click(screen.getByText('解答判定')); });
    await check();
    expect(status()).toHaveAttribute('data-result', 'noViolation');
    expect(status()).toHaveTextContent('完成できるかは未確認です');
    await check();
    expect(status()).toHaveAttribute('data-result', 'hasViolation');
    expect(marks()).toHaveLength(0);
    await check();
    expect(status()).toHaveAttribute('data-result', 'possible');
    await judge();
    expect(status()).toHaveAttribute('data-result', 'incorrect');
    await judge();
    expect(status()).toHaveAttribute('data-result', 'correct');
    expect(checker.mock.calls.map(([request]) => request.op)).toEqual(['check', 'check', 'check', 'judge', 'judge']);
    expect(send).not.toHaveBeenCalled();
  } finally {
    release();
  }
});

it('discards a check if a different example replaces the current board', async () => {
  let reply!: (result: 'correct') => void;
  const checker = vi.fn<ProgramChecker>(() => new Promise(resolve => { reply = resolve; }));
  const release = bindProgramCheck(runtime, slant, checker);
  try {
    const { replace, status } = example();
    fireEvent.click(screen.getByText('解答判定'));
    expect(status()).toHaveAttribute('data-result', 'checking');
    const [{ signal }] = checker.mock.calls[0];
    replace(true);
    expect(signal.aborted).toBe(true);
    await act(async () => reply('correct'));
    expect(status()).not.toHaveAttribute('data-result');
    expect(send).not.toHaveBeenCalled();
  } finally {
    release();
  }
});
