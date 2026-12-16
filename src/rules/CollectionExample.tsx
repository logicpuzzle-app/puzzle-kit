import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstalledProgram } from '../rule-kit/runtime';
import { loadCollectionExample } from '../rule-kit/worker';

export type OpenExample = (program: InstalledProgram, number: number) => void;

interface Props {
  program: InstalledProgram;
  number: number;
  select: (number: number) => void;
  open: OpenExample;
  inTree?: boolean;
}

export function CollectionExample({ program, number, select, open, inTree }: Props) {
  const { t } = useTranslation();
  const pending = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<'loading' | 'failed'>();
  useEffect(() => {
    setStatus(undefined);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [number, program]);

  async function launch(trigger: HTMLButtonElement) {
    const controller = new AbortController();
    pending.current?.abort();
    pending.current = controller;
    setStatus('loading');
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const ready = await loadCollectionExample(program, number, controller.signal);
      controller.signal.throwIfAborted();
      if (trigger.isConnected && !trigger.closest('[hidden]')) open(ready, number);
      setStatus(undefined);
    } catch {
      if (pending.current === controller) setStatus('failed');
    } finally {
      clearTimeout(timeout);
      if (pending.current === controller) pending.current = null;
    }
  }

  return <>
    <select className="select-office" aria-label={t('ruleDb.problemNo')} value={number}
      onChange={event => select(Number(event.target.value))}>
      {Array.from({ length: program.examples.base }, (_, i) => <option key={i + 1} value={i + 1}>#{i + 1}</option>)}
    </select>
    <button type="button" className="btn-office" aria-busy={status === 'loading'} disabled={status === 'loading'}
      onClick={e => void launch(e.currentTarget)}>
      {t(status === 'loading' ? 'ruleDb.exampleLoading' : inTree ? 'ruleDb.branchBoard' : 'ruleDb.example')}
    </button>
    {status === 'failed' && <span role="alert">{t('ruleDb.exampleError')}</span>}
  </>;
}
