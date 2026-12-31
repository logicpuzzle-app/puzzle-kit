import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import geometry from '../../e2e/fixtures/diagonal-vertices.json';
import i18n from '../i18n';
import { bindPresetCheck, type PresetChecker } from '../lib/rule-kit';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createRuleSession } from '../rule-kit/session';
import { RuleWorkspace } from '../rules/RuleWorkspace';

vi.mock('../hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
vi.mock('../EditApp', () => ({ default: () => <div>editor</div> }));
vi.mock('../PlayerApp', () => ({
  default: ({ answerChecks }: { answerChecks?: ReactNode }) => answerChecks ?? <div>default check</div>,
}));

const language = i18n.language;
beforeEach(async () => { await i18n.changeLanguage('ja'); });
afterEach(async () => { cleanup(); await i18n.changeLanguage(language); });

function setup(checker?: PresetChecker, imported = false) {
  const runtime = readRuleRuntime(structuredClone(geometry), puzzleKitHost);
  const schema = puzzleKitHost.catalog.getSchema('slither')!;
  const session = createRuleSession(schema, true);
  session.store.getState().setActiveLayer('answer');
  const close = checker && bindPresetCheck(runtime, schema, checker);
  const { unmount } = render(<RuleWorkspace runtime={runtime} imported={imported}
    session={session} initialMode="play" onClose={() => {}} />);
  const run = (submit = false) => act(async () => {
    fireEvent.click(screen.getByRole('button', { name: submit ? '解答判定' : '途中チェック' }));
  });
  const status = () => screen.getByRole('status').querySelector('span');
  return { store: session.store, run, status, unmount, close };
}

it('shows both checks only in the opted-in workspace and keeps the original check for file imports', () => {
  const normal = setup();
  expect(screen.getByText('default check')).toBeVisible();
  normal.unmount();
  const file = setup(() => 'correct', true);
  expect(screen.getByText('default check')).toBeVisible();
  file.unmount();
  const { store } = setup(() => 'clear');
  expect(screen.getByText('途中チェック')).toBeVisible();
  act(() => store.getState().setValidationOverride('other', false));
  expect(screen.getByText('default check')).toBeVisible();
  act(() => store.getState().resetValidationOverrides());
  expect(screen.getByText('途中チェック')).toBeVisible();
  act(() => store.getState().setCurrentSchemaId(null));
  expect(screen.getByText('default check')).toBeVisible();
});

it('distinguishes a partial verdict, a completed search and a final answer', async () => {
  const handler = vi.fn<PresetChecker>().mockReturnValueOnce('clear').mockReturnValueOnce('possible')
    .mockReturnValueOnce('violation').mockReturnValueOnce('impossible')
    .mockReturnValueOnce('incorrect').mockReturnValueOnce('correct');
  const { run, status } = setup(handler);
  for (const expected of ['noViolation', 'possible', 'hasViolation', 'conflict', 'incorrect', 'correct']) {
    await run(['incorrect', 'correct'].includes(expected));
    expect(status()).toHaveAttribute('data-result', expected);
  }
  expect(handler).toHaveBeenCalledTimes(6);
});

it('aborts a pending preset check on an answer edit and clears a previous submission', async () => {
  let resolve!: (result: 'possible') => void;
  const handler = vi.fn<PresetChecker>().mockImplementationOnce(() => new Promise(done => { resolve = done; }))
    .mockReturnValueOnce('correct');
  const { store, run, status } = setup(handler);
  await run();
  expect(status()).toHaveAttribute('data-result', 'checking');
  const edit = () => act(() => {
    const puzzle = store.getState().puzzle;
    store.setState({ puzzle: { ...puzzle, answer: { ...puzzle.answer } } });
  });
  edit();
  expect(handler.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => resolve('possible'));
  expect(status()).not.toHaveAttribute('data-result');
  await run(true);
  expect(status()).toHaveAttribute('data-result', 'correct');
  edit();
  expect(status()).not.toHaveAttribute('data-result');
});

it('reports a rejected answer without submitting it again through the default check', async () => {
  const handler = vi.fn<PresetChecker>().mockRejectedValue(Error('offline'));
  const { run, status } = setup(handler);
  await run();
  expect(handler).toHaveBeenCalledTimes(1);
  expect(status()).toHaveAttribute('data-result', 'checkError');
  expect(screen.queryByText('default check')).toBeNull();
});
