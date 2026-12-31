import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConstraintSchema } from '../constraints/types';
import { assessPreset } from '../rule-kit/diagnostics/assess';
import type { ProgramVerdict } from '../rule-kit/programProvider';
import type { RuleRuntime } from '../rule-kit/runtime';
import type { RuleSession } from '../rule-kit/session';
import { sameSolverInput } from '../store/slices/solverSlice';

const messages = {
  clear: 'noViolation', violation: 'hasViolation', possible: 'possible', impossible: 'conflict',
  correct: 'correct', incorrect: 'incorrect',
} as const satisfies Record<ProgramVerdict, string>;
type Result = typeof messages[ProgramVerdict] | 'checking' | 'checkError';

type Props = { runtime: RuleRuntime; store: RuleSession['store']; schema: ConstraintSchema };

export function PresetChecks({ runtime, store, schema }: Props) {
  const { t } = useTranslation();
  const [result, setResult] = useState<Result>();
  const pending = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    const clear = () => {
      pending.current?.abort();
      pending.current = null;
      setResult(undefined);
    };
    const unsubscribe = store.subscribe((next, last) => {
      if (sameSolverInput(next, last) && next.puzzle.answer === last.puzzle.answer &&
        next.validationOverrides === last.validationOverrides && next.activeLayer === last.activeLayer &&
        !next.isSolverMode && !next.isSolving) return;
      clear();
    });
    return () => { unsubscribe(); clear(); };
  }, [runtime, store, schema]);

  async function check(op: 'check' | 'judge') {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setResult('checking');
    try {
      const verdict = await assessPreset(runtime, schema, store.getState(), op, controller.signal);
      if (!controller.signal.aborted) setResult(messages[verdict]);
    } catch {
      if (!controller.signal.aborted) setResult('checkError');
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  return <>
    <button type="button" className="btn-office" disabled={result === 'checking'} onClick={() => void check('check')}>
      {t('ruleDb.partial')}
    </button>
    <button type="button" className="btn-office-primary" disabled={result === 'checking'} onClick={() => void check('judge')}>
      {t('ruleDb.submit')}
    </button>
    <span className="rule-answer-feedback order-last w-full text-xs" role="status" aria-live="polite">
      <span data-result={result}>{result && t('ruleDb.' + result)}</span>
    </span>
  </>;
}
