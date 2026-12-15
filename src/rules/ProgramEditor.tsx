import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileUp, Save, X } from 'lucide-react';
import {
  addCondition, constraintLabel, constraintSetKey, joinCandidates, joinSets, namedSet,
  readSavedSets, readSetFile, runtimeFamily, savedSetsKey, scopeOf,
  type Constraint, type NamedConstraintSet, type ProgramInfo, type RuleRuntime, type RuleWorkbench,
} from '../lib/rule-kit';
import { ConditionForm } from './ConditionForm';

interface EditorProps {
  current: NamedConstraintSet;
  info: ProgramInfo;
  runtime: RuleRuntime;
  engine: RuleWorkbench;
  busy: boolean;
  onApply: (set: NamedConstraintSet, preview: ProgramInfo) => Promise<void>;
  onClose: () => void;
}

function savedSets() {
  try { return readSavedSets(JSON.parse(localStorage.getItem(savedSetsKey) ?? '[]')); }
  catch { return []; }
}

const pretty = (cs: Constraint[]) => JSON.stringify(cs, null, 2);

export function ProgramEditor({ current, info, runtime, engine, busy, onApply, onClose }: EditorProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('ja') ? 'ja' : 'en';
  const [name, setName] = useState(current.name);
  const [cs, setConstraints] = useState(current.constraints);
  const [raw, setRaw] = useState(() => pretty(cs));
  const [preview, setPreview] = useState(info);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [checking, setChecking] = useState(false);
  const [allSaved, setSaved] = useState(savedSets);
  const saved = allSaved.filter(s => runtimeFamily(s.constraints) === runtimeFamily(current.constraints));
  const [other, setOther] = useState('');
  const upload = useRef<HTMLInputElement>(null);
  const dirty = raw !== pretty(cs);
  const disabled = checking || busy;
  const layers = cs.flatMap(c => c.type === 'output' ? [c.layer] : []);
  const candidates = joinCandidates({ name, constraints: cs }, runtime.programs);
  const canUse = !dirty && !disabled && !!name.trim();

  // Preview in the worker first. Neither the running solver nor the board
  // sees invalid intermediate states, even while editing raw JSON.
  async function validate(edit: () => NamedConstraintSet | Promise<NamedConstraintSet>) {
    if (disabled) return;
    setChecking(true);
    setError('');
    setNotice('');
    try {
      const next = await edit();
      const descriptor = await engine.describe(next.constraints);
      setPreview(descriptor);
      setName(next.name);
      setConstraints(next.constraints);
      setRaw(pretty(next.constraints));
      setOther('');
    } catch (e) {
      setError((e as Error).message || t('ruleDb.invalid'));
    } finally {
      setChecking(false);
    }
  }

  function save() {
    try {
      const next = namedSet(name, cs);
      const previous = readSavedSets(JSON.parse(localStorage.getItem(savedSetsKey) ?? '[]'));
      const list = readSavedSets([next, ...previous.filter(item =>
        item.name !== next.name || constraintSetKey(item.constraints) !== constraintSetKey(cs))]);
      localStorage.setItem(savedSetsKey, JSON.stringify(list));
      setSaved(list);
      setNotice(t('ruleDb.saved'));
      setError('');
    } catch { setError(t('ruleDb.saveError')); }
  }

  function download() {
    const content = JSON.stringify(namedSet(name, cs), null, 2) + '\n';
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rule-set.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <aside className="program-editor" aria-label={t('ruleDb.customize')}>
    <div className="program-editor-head">
      <h2>{t('ruleDb.customize')}</h2>
      <button className="btn-office" onClick={onClose} aria-label={t('ruleDb.hideEditor')}><X size={16} aria-hidden /></button>
    </div>
    <div className="program-scroll">
      <label>{t('ruleDb.setName')}
        <input className="input-office" maxLength={160} value={name} disabled={disabled}
          onChange={event => { setName(event.target.value); setNotice(''); }} />
      </label>
      {saved.length > 0 && <label>{t('ruleDb.savedSets')}
        <select className="select-office" value="" disabled={disabled}
          onChange={event => { const item = saved[Number(event.target.value)]; if (item) void validate(() => item); }}>
          <option value="" disabled>{t('ruleDb.choose')}</option>
          {saved.map((set, i) => <option key={i} value={i}>{set.name} ({set.constraints.length})</option>)}
        </select>
      </label>}
      <fieldset disabled={disabled || dirty}>
        <ConditionForm layers={layers} onAdd={c => void validate(() => namedSet(name, addCondition(cs, c)))} />
        {!!candidates.length && <div className="program-join">
          <label>{t('ruleDb.combine')}
            <select className="select-office" value={other} onChange={e => setOther(e.target.value)}>
              <option value="" disabled>{t('ruleDb.choose')}</option>
              {candidates.map(c => <option key={c.doc.key} value={c.doc.key}>
                {lang === 'ja' ? c.name : c.doc.enName ?? c.name}
              </option>)}
            </select>
          </label>
          <button className="btn-office" disabled={!other} onClick={() => void validate(() =>
            joinSets(namedSet(name, cs), candidates.find(p => p.doc.key === other)!))}>{t('ruleDb.join')}</button>
        </div>}
      </fieldset>
      <section className="program-section" aria-live="polite">
        <h3>{t('ruleDb.preview')}</h3>
        <ol>{preview.document[lang].map((line, i) =>
          <li key={i} data-refs={preview.document.refs[lang]?.[i].join(' ')}>{line}</li>)}</ol>
        {preview.composite && <p className="rule-note">{t('ruleDb.compositeNote')}</p>}
      </section>
      <details className="program-section" open>
        <summary>{t('ruleDb.members', { count: cs.length })}</summary>
        <ul className="program-members">{cs.map((c, i) => {
          const label = constraintLabel(c);
          const numbers = preview.document.refs[lang]?.flatMap((refs, n) => refs.includes('/constraints/' + i) ? [n + 1] : []);
          return <li key={i}>
            <span>{t('ruleDb.' + (c.type === 'action' ? 'actions' : c.type === 'output' ? 'layer' : scopeOf(c)))}</span>
            <code>{label}{!!numbers?.length && <small>{t('ruleDb.line', { numbers: numbers.join(', ') })}</small>}</code>
            <button aria-label={t('ruleDb.remove', { name: label })} disabled={disabled || dirty}
              onClick={() => void validate(() => namedSet(name, cs.filter((_, j) => j !== i)))}>
              <X size={15} aria-hidden />
            </button>
          </li>;
        })}</ul>
      </details>
      <details className="program-section">
        <summary>{t('ruleDb.json')}</summary>
        <textarea rows={12} spellCheck={false} value={raw} aria-label={t('ruleDb.json')} disabled={disabled}
          onChange={e => { setRaw(e.target.value); setNotice(''); }} />
        <div className="rule-buttons">
          <button className="btn-office" disabled={disabled || !dirty}
            onClick={() => void validate(() => namedSet(name, JSON.parse(raw)))}>{t('ruleDb.verify')}</button>
          <button className="btn-office" disabled={disabled || !dirty}
            onClick={() => { setRaw(pretty(cs)); setError(''); }}>{t('ruleDb.undoJson')}</button>
        </div>
      </details>
      <div className="rule-buttons">
        <button className="btn-office" onClick={save} disabled={!canUse}><Save size={14} />{t('ruleDb.saveSet')}</button>
        <button className="btn-office" onClick={download} disabled={!canUse}><Download size={14} />JSON</button>
        <button className="btn-office" onClick={() => upload.current?.click()} disabled={disabled}>
          <FileUp size={14} />{t('ruleDb.importSet')}
        </button>
        <input type="file" accept=".json" hidden ref={upload} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void validate(async () => {
            if (file.size > 1024 * 1024) throw Error(t('ruleDb.invalid'));
            return readSetFile(JSON.parse(await file.text()));
          });
        }} />
      </div>
    </div>
    <footer>
      {error && <p role="alert" className="rule-db-error">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {dirty && <p className="rule-note">{t('ruleDb.verifyFirst')}</p>}
      <div className="rule-buttons">
        <button className="btn-office-primary" disabled={!canUse}
          onClick={() => void onApply(namedSet(name, cs), preview)}>{t('ruleDb.apply')}</button>
        <button className="btn-office" disabled={disabled} onClick={() => void validate(() => current)}>
          {t('ruleDb.resetSet')}
        </button>
      </div>
    </footer>
  </aside>;
}
