import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstalledProgram } from '../rule-kit/runtime';
import { ExampleFileMismatch } from '../rule-kit/exampleData';
import { EXAMPLE_TIMEOUT_MS, loadProgramExample, ProgramTimeout } from '../rule-kit/worker';

export type OpenExample = (program: InstalledProgram, number: number) => void;

// The main example picker and the branch picker open the same workspace.
// Scope cancellation to this catalog, even if more than one is mounted.
const CancelExample = createContext<RefObject<(() => void) | null> | null>(null);

export function ExampleGroup({ children }: { children: ReactNode }) {
  const active = useRef<(() => void) | null>(null);
  return <CancelExample value={active}>{children}</CancelExample>;
}

interface Props {
  program: InstalledProgram;
  number: number;
  select: ((number: number) => void) | undefined;
  open: OpenExample;
  catalogVisible: boolean;
  inTree?: boolean;
}

export function CollectionExample({ program, number, select, open, catalogVisible, inTree }: Props) {
  const { t } = useTranslation();
  const cancelActive = useContext(CancelExample);
  const pending = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<'loading' | 'failed' | 'timedOut' | 'mismatch'>();

  function cancel() {
    const controller = pending.current;
    pending.current = null;
    controller?.abort();
  }

  // The catalog stays mounted behind a board, even when the same rule is reopened.
  useLayoutEffect(() => {
    setStatus(undefined);
    return cancel;
  }, [number, program, catalogVisible]);

  async function launch() {
    if (!catalogVisible || pending.current) return;
    const controller = new AbortController();
    const stop = () => {
      if (pending.current !== controller) return;
      cancel();
      setStatus(undefined);
    };
    if (cancelActive) {
      cancelActive.current?.();
      cancelActive.current = stop;
    }
    pending.current = controller;
    setStatus('loading');
    const timeout = setTimeout(() => {
      if (pending.current !== controller) return;
      cancel();
      setStatus('timedOut');
    }, EXAMPLE_TIMEOUT_MS);
    try {
      const ready = await loadProgramExample(program, number, controller.signal);
      if (pending.current !== controller) return;
      open(ready, number);
      setStatus(undefined);
    } catch (error) {
      if (pending.current === controller) setStatus(error instanceof ProgramTimeout ? 'timedOut' :
        error instanceof ExampleFileMismatch ? 'mismatch' : 'failed');
    } finally {
      clearTimeout(timeout);
      if (cancelActive?.current === stop) cancelActive.current = null;
      if (pending.current === controller) pending.current = null;
    }
  }

  if ((program.collection?.examplesFile || program.exampleDigest) && !globalThis.crypto?.subtle)
    return <span className="rule-note">{t('ruleDb.exampleNeedsCrypto')}</span>;

  return <>
    {select && <select className="select-office" aria-label={t('ruleDb.problemNo')} value={number}
      onChange={event => select(Number(event.target.value))}>
      {Array.from({ length: program.examples.base }, (_, i) => <option key={i + 1} value={i + 1}>#{i + 1}</option>)}
    </select>}
    <button ref={trigger} type="button" className="btn-office" aria-busy={status === 'loading'} aria-disabled={status === 'loading'}
      onClick={() => void launch()}>
      {t(status === 'loading' ? 'ruleDb.exampleLoading' : inTree ? 'ruleDb.branchBoard' : 'ruleDb.example')}
    </button>
    {status === 'loading' && <button type="button" className="btn-office" onClick={() => {
      cancel();
      setStatus(undefined);
      requestAnimationFrame(() => trigger.current?.focus());
    }}>{t('ruleDb.cancelLoading')}</button>}
    {status && status !== 'loading' && <span role="alert">
      {t(status === 'timedOut' ? 'ruleDb.exampleTimeout' :
        status === 'mismatch' ? 'ruleDb.exampleMismatch' : 'ruleDb.exampleError')}
    </span>}
  </>;
}
