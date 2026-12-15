import { useRef, useState, type RefObject, type SyntheticEvent } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  constraintSetKey, runtimePathFor, workbenchFor,
  type BoardStage, type NamedConstraintSet, type ProgramInfo, type RuleRuntime, type RuleWorkbench, type RuntimeDraft,
} from '../lib/rule-kit';
import { ProgramEditor } from './ProgramEditor';

export interface ProgramStart {
  set: NamedConstraintSet;
  mode: BoardStage;
  example?: number;
  customize?: boolean;
}

interface Props {
  start: ProgramStart;
  runtime: RuleRuntime;
  drafts: RefObject<Map<string, RuntimeDraft>>;
  onClose: () => void;
}

function draftKey(set: NamedConstraintSet, example?: number) {
  return constraintSetKey(set.constraints) + '/' + (example ?? 'new');
}

export function ProgramWorkspace({ start, drafts, runtime, onClose }: Props) {
  const { t } = useTranslation();
  const engine = useRef<RuleWorkbench | null>(null);
  const [set, setProgram] = useState(start.set);
  const [example, setExample] = useState(start.example);
  const [number, setNumber] = useState(String(start.example ?? 1));
  const [editing, setEditing] = useState(start.customize ?? false);
  const [info, setInfo] = useState<ProgramInfo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  function save() {
    const draft = engine.current?.snapshot();
    if (draft) drafts.current.set(draftKey(set, example), draft);
    return draft;
  }

  function close() {
    save();
    engine.current?.dispose();
    engine.current = null;
    onClose();
  }

  async function show(next: NamedConstraintSet, n?: number, stage?: BoardStage, copy?: RuntimeDraft) {
    const api = engine.current;
    if (!api) return;
    setError('');
    setBusy(true);
    try {
      const draft = drafts.current.get(draftKey(next, n)) ?? copy;
      const desc = await api.mount({
        ...next, ...(draft ?? { example: n }), mode: stage ?? draft?.mode ?? (n ? 'answer' : 'problem'),
      });
      if (api !== engine.current) return;
      setProgram(next);
      setInfo(desc);
      setExample(n);
      setNumber(String(n ?? 1));
    } catch (e) {
      if (api === engine.current) setError((e as Error).message || t('ruleDb.runtimeError'));
    } finally {
      if (api === engine.current) setBusy(false);
    }
  }

  function load(event: SyntheticEvent<HTMLIFrameElement>) {
    try {
      engine.current = workbenchFor(event.currentTarget, start.set.constraints);
      void show(start.set, start.example, start.mode);
    } catch {
      setBusy(false);
      setError(t('ruleDb.runtimeError'));
    }
  }

  function jump(n?: number) {
    if (busy || n === example || (n !== undefined && (!Number.isInteger(n) || n < 1 || n > (info?.count ?? 0)))) return;
    save();
    void show(set, n);
  }

  async function apply(next: NamedConstraintSet, preview: ProgramInfo) {
    const last = save();
    // Reuse the current clues when the checked board codec and rule format
    // still agree. A different format gets its own draft or a blank board.
    const compatible = last && last.puzzle.genre === preview.id &&
      (preview.id !== 'custom' || constraintSetKey(set.constraints) === constraintSetKey(next.constraints)) &&
      !(preview.composite && Array.isArray(last.puzzle.variants) && last.puzzle.variants.length);
    const n = compatible && example && example <= preview.count ? example : undefined;
    await show(next, n, undefined, compatible ? last : undefined);
  }

  const validNumber = !!info && Number.isInteger(Number(number)) && Number(number) > 0 && Number(number) <= info.count;
  return <main className="rule-workspace rule-program">
    <div className="rule-workspace-bar">
      <button type="button" className="btn-office" onClick={close}>
        <ArrowLeft size={16} aria-hidden />{t('ruleDb.back')}
      </button>
      <strong className="program-name">{set.name}</strong>
      <button className="btn-office" disabled={busy || !info} aria-pressed={editing} onClick={() => setEditing(!editing)}>
        <SlidersHorizontal size={16} aria-hidden />{t('ruleDb.customize')}
      </button>
      {info && info.count > 0 && <form className="program-pager" onSubmit={event => {
        event.preventDefault();
        if (validNumber) jump(Number(number));
      }}>
        <button type="button" className="btn-office" disabled={busy} onClick={() => jump()} aria-pressed={!example}>
          {t('ruleDb.blank')}
        </button>
        <button type="button" className="btn-office" aria-label={t('ruleDb.previous')}
          disabled={busy || !example || example <= 1} onClick={() => jump((example ?? 1) - 1)}>
          <ChevronLeft size={16} aria-hidden />
        </button>
        <input type="number" className="input-office" aria-label={t('ruleDb.problemNo')} min={1} max={info.count}
          value={number} onChange={event => setNumber(event.target.value)} />
        <span>/ {info.count}</span>
        <button className="btn-office" type="submit" disabled={busy || !validNumber}>{t('ruleDb.openExample')}</button>
        <button type="button" className="btn-office" aria-label={t('ruleDb.next')} disabled={busy || (example ?? 0) >= info.count}
          onClick={() => jump((example ?? 0) + 1)}><ChevronRight size={16} aria-hidden /></button>
        {example && example > info.baseCount && <span>{t('ruleDb.variantTag')}</span>}
      </form>}
    </div>
    {busy && <div className="program-status" role="status">{t('ruleDb.loading')}</div>}
    {error && <div className="rule-db-error" role="alert">{error}</div>}
    <div className="program-layout">
      {editing && info && engine.current && <ProgramEditor key={draftKey(set) + set.name}
        current={set} info={info} runtime={runtime} engine={engine.current} busy={busy} onApply={apply}
        onClose={() => setEditing(false)} />}
      <iframe className="program-board" title={t('ruleDb.boardTitle')} src={runtimePathFor(start.set.constraints)} onLoad={load}
        referrerPolicy="no-referrer" />
    </div>
  </main>;
}
