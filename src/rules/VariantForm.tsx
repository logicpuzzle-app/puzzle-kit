import { useState, type FormEvent } from 'react';
import { refersToRule } from '../rule-kit/identity';
import { useTranslation } from 'react-i18next';
import { readSavedSets, savedSetsKey, variantSubtree, type RuleVariant } from '../lib/rule-kit';
import type { RuleRow } from './database';

interface Props {
  node: RuleVariant;
  nodes: RuleVariant[];
  rows: RuleRow[];
  title: (row: RuleRow) => string;
  busy: boolean;
  cancel: () => void;
  submit: (node: RuleVariant) => void;
}

function presets() {
  try { return readSavedSets(JSON.parse(localStorage.getItem(savedSetsKey) ?? '[]')); }
  catch { return []; }
}

export function VariantForm({ node, nodes, rows, title, busy, cancel, submit }: Props) {
  const { t } = useTranslation();
  const [kind, setKind] = useState(node.group ? 'folder' : node.target ? 'target' : node.constraints ? 'saved' : 'text');
  const [target, setTarget] = useState(node.target ?? '');
  const [saved] = useState(presets);
  const [choice, setChoice] = useState(node.constraints ? -1 : 0);
  const [name, setName] = useState(node.name);
  const [numbers, setNumbers] = useState(node.examples?.join(', ') ?? '');
  const [error, setError] = useState('');
  const excluded = variantSubtree(nodes, node.id);
  const row = rows.find(r => refersToRule(r, target));
  const examples = row?.program?.examples;
  const max = examples && examples.base + examples.variants;
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const data = new FormData(event.currentTarget);
    const get = (key: string) => String(data.get(key) || '').trim();
    const item: RuleVariant = { id: node.id, name: name.trim() };
    if (!item.name) return setError('branchName');
    if (get('parent')) item.parentId = get('parent');
    if (get('ja')) item.ja = get('ja');
    if (get('en')) item.en = get('en');
    if (kind === 'folder') item.group = true;
    if (kind === 'target') {
      if (!row && target !== node.target) return setError('branchTarget');
      item.target = target;
      if (numbers.trim()) {
        const list = numbers.trim().split(/[,、\s]+/).map(Number);
        if (!list.every(i => Number.isInteger(i) && i > 0 && (max === undefined || i <= max)) ||
            list.length !== new Set(list).size) return setError('branchNumbers');
        item.examples = list;
      }
    }
    if (kind === 'saved') {
      item.constraints = choice === -1 ? node.constraints : saved[choice]?.constraints;
      if (!item.constraints) return setError('savedSets');
    }
    submit(item);
  };
  return <form className="variant-form" onSubmit={save}>
    <label>{t('ruleDb.branchParent')}
      <select name="parent" className="select-office" defaultValue={node.parentId ?? ''}>
        <option value="">{t('ruleDb.branchBase')}</option>
        {nodes.filter(n => !excluded.has(n.id)).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
      </select>
    </label>
    <label>{t('ruleDb.branchKind')}
      <select value={kind} className="select-office" onChange={e => setKind(e.target.value)}>
        {['text', 'target', 'saved', 'folder'].map(key =>
          <option key={key} value={key}>{t('ruleDb.branchKind.' + key)}</option>)}
      </select>
    </label>
    {kind === 'target' && <>
      <label>{t('ruleDb.branchTarget')}
        <input list="variant-targets" className="input-office" value={target} onChange={e => {
          const next = e.target.value;
          setTarget(next);
          setNumbers('');
          const match = rows.find(r => r.key === next);
          if (match && !name) setName(title(match));
        }} required />
        <datalist id="variant-targets">
          {rows.map(r => <option key={r.key} value={r.key}>{title(r)}</option>)}
        </datalist>
        {row && <small>{title(row)}</small>}
      </label>
      <label>{t('ruleDb.branchNumbers')}
        <input className="input-office" value={numbers} onChange={e => setNumbers(e.target.value)}
          placeholder={max ? '1 – ' + max : ''} />
      </label>
    </>}
    {kind === 'saved' && <label>{t('ruleDb.savedSets')}
      <select className="select-office" value={choice} onChange={e => {
        setChoice(Number(e.target.value));
        if (!name) setName(saved[Number(e.target.value)]?.name || '');
      }}>
        {node.constraints && <option value={-1}>{node.name}</option>}
        {saved.map((s, i) => <option key={i} value={i}>{s.name} ({s.constraints.length})</option>)}
      </select>
      {!saved.length && !node.constraints && <small>{t('ruleDb.branchSaveHelp')}</small>}
    </label>}
    <label>{t('ruleDb.branchName')}
      <input className="input-office" required maxLength={160} value={name} onChange={e => setName(e.target.value)} />
    </label>
    {(['ja', 'en'] as const).map(lang => <label className="variant-notes" key={lang}>
      {t('ruleDb.branchNotes')} ({lang.toUpperCase()})
      <textarea name={lang} defaultValue={node[lang]} maxLength={8000} rows={3} lang={lang} />
    </label>)}
    {error && <p role="alert">{t('ruleDb.' + error)}</p>}
    <div className="rule-buttons">
      <button type="submit" disabled={busy} className="btn-office-primary">{t('ruleDb.saveBranch')}</button>
      <button type="button" className="btn-office" onClick={cancel}>{t('ruleDb.cancelBranch')}</button>
    </div>
  </form>;
}
