import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileDown, FileUp, Folder, GitBranch, Plus } from 'lucide-react';
import { refersToRule } from '../rule-kit/identity';
import { useTranslation } from 'react-i18next';
import {
  putVariant, readVariantFile, removeVariant, runtimeFamily, structuralKey, variantBranches, variantFile,
  type InstalledProgram, type RuleVariant, type VariantTree,
} from '../lib/rule-kit';
import { searchable, type RuleRow } from './database';
import type { ProgramStart } from './ProgramWorkspace';
import type { useVariantTrees } from './useVariantTrees';
import { CollectionExample } from './CollectionExample';
import { VariantComparison } from './VariantComparison';
import { VariantForm } from './VariantForm';
import { databaseUrl } from './useVariantPreview';
import { variantBoard, variantParents } from './variantStore';

interface Props {
  catalogVisible: boolean;
  branch?: string;
  row: RuleRow;
  trees: ReturnType<typeof useVariantTrees>;
  title: (row: RuleRow) => string;
  visit: (key: string, branch?: string) => void;
  start: (program: ProgramStart) => void;
  startBoard: (program: InstalledProgram, number?: number) => void;
}

function ancestry(nodes: RuleVariant[], id?: string) {
  const parents = new Map(nodes.map(n => [n.id, n.parentId]));
  const expanded = new Set<string>();
  for (let p = id && parents.get(id); p; p = parents.get(p)) expanded.add(p);
  return expanded;
}

export function VariantPanel({ row, trees, branch, title, visit, start, startBoard, catalogVisible }: Props) {
  const { t, i18n } = useTranslation();
  const english = i18n.language.startsWith('en');
  const { rows, records } = trees;
  const record = records.get(row.variantRoot ?? row.key)!;
  const { root } = record;
  const transfer = trees.transfer?.root === root ? trees.transfer : undefined;
  const nodes = transfer?.nodes ?? record.nodes;
  const locked = !!record.stale || !!record.unreadable;
  const readOnly = locked || !!transfer;

  const parents = variantParents(records, row);
  const base = rows.find(r => r.variantRoot === root && r.program?.collection?.recordId);
  const upload = useRef<HTMLInputElement>(null);
  const navigator = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(branch !== undefined);
  const [active, setActive] = useState(branch);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(() => ancestry(nodes, branch));
  const [editing, setEditing] = useState<RuleVariant>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [number, setNumber] = useState<number>();
  useEffect(() => {
    const box = navigator.current;
    const item = box?.querySelector('[aria-current="true"]');
    if (!box || !item || !active || !open) return;
    const rect = item.getBoundingClientRect(), frame = box.getBoundingClientRect();
    if (rect.top < frame.top || rect.bottom > frame.bottom) box.scrollTop += rect.top - frame.top - box.clientHeight / 2;
  }, [active, open, nodes]);
  const children = useMemo(() => variantBranches(nodes), [nodes]);
  const selected = nodes.find(n => n.id === active);
  const link = !record.draft && !transfer && selected && databaseUrl(root, selected.id);
  const target = selected?.target && rows.find(r => refersToRule(r, selected.target)) || undefined;
  const program = target?.program;
  const constraints = selected?.constraints ?? program?.constraints;
  const example = number ?? selected?.examples?.[0] ?? (program?.examples.base ? 1 : undefined);
  const installed = !transfer && !record.draft && trees.status !== 'loading' && trees.status !== 'file';
  const direct = installed && selected && example ? variantBoard(target, selected, example, { tree: record, records }) : undefined;
  const playable = constraints && (!program || !example || example <= program.examples.base + program.examples.variants) && rows.some(r => r.program && runtimeFamily(r.program.constraints) === runtimeFamily(constraints));
  const filtered = useMemo(() => {
    if (!query.trim()) return;
    const matches = new Set<string>();
    for (const n of nodes) {
      if (!searchable([n.name, n.ja, n.en, n.target].join(' ')).includes(searchable(query.trim()))) continue;
      matches.add(n.id);
      for (const parent of ancestry(nodes, n.id)) matches.add(parent);
    }
    return matches;
  }, [query, nodes]);

  function select(id?: string) {
    setActive(id);
    setNumber(undefined);
    setMessage('');
    setEditing(undefined);
    if (id) setExpanded(prev => new Set([...prev, ...ancestry(nodes, id)]));
    const url = new URL(location.href);
    url.searchParams.set('rule', row.key);
    if (id === undefined && url.searchParams.get('view') === 'tree') url.searchParams.delete('view');
    if (id !== undefined) url.searchParams.set('branch', id);
    else url.searchParams.delete('branch');
    history.replaceState(null, '', url);
  }
  function add(parentId?: string) {
    setMessage('');
    setEditing({ id: 'rv-' + crypto.randomUUID(), name: '', ...(parentId ? { parentId } : {}) });
  }
  async function change(update: () => VariantTree | undefined, focus?: string) {
    if (busy) return;
    setBusy(true);
    try {
      const next = update();
      await trees.save(record, next);
      if (transfer) trees.discard();
      setQuery('');
      select(focus ?? '');
      setExpanded(ancestry(next?.nodes ?? [], focus));
      setMessage(next ? 'branchSaved' : 'branchResetDone');
    } catch (e) {
      const reason = String(e);
      setMessage(/cycle|self/.test(reason) ? 'branchCycle'
        : /conflict|stale/.test(reason) ? 'branchConflict' : 'branchInvalid');
    } finally { setBusy(false); }
  }
  function download() {
    const file = transfer ? variantFile(transfer, record.base) : record.stale ? record.draft : variantFile(record, record.base);
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' }));
    const a = document.createElement('a');
    a.download = root + '.variants.json';
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function readFile(file: File) {
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('size');
      const data = readVariantFile(JSON.parse(await file.text()), root);
      if (structuralKey(data.base ?? []) !== structuralKey(record.base)) {
        setMessage('branchConflict');
        return;
      }
      if (confirm(t('ruleDb.branchImportConfirm', { count: data.nodes.length }))) await change(() => data);
    } catch { setMessage('branchInvalid'); }
  }

  function list(parentId?: string): React.ReactNode {
    const entries = children.get(parentId)?.filter(n => !filtered || filtered.has(n.id));
    if (!entries?.length) return null;
    return <ul>{entries.map(n => {
      const has = children.has(n.id), show = has && (expanded.has(n.id) || !!filtered);
      const toggle = () => setExpanded(prev => {
        const next = new Set(prev);
        if (next.has(n.id)) next.delete(n.id);
        else next.add(n.id);
        return next;
      });
      return <li key={n.id} data-branch={n.id}>
        <div>
          {has ? <button type="button" aria-label={n.name} aria-expanded={show} onClick={toggle} disabled={!!filtered}>
            {show ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button> : <span aria-hidden="true" />}
          <button type="button" className="variant-label" aria-current={active === n.id || undefined}
            onClick={() => { select(n.id); if (n.group && has && !filtered) toggle(); }}>
            {n.group && <Folder size={14} aria-hidden />}{n.name}
            {has && <small>{children.get(n.id)?.length}</small>}
          </button>
        </div>
        {show && list(n.id)}
      </li>;
    })}</ul>;
  }

  return <section className="rule-variants" data-root={root}>
    <div className="variant-head">
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); select(open ? undefined : active ?? ''); }}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <GitBranch size={15} aria-hidden /> {t('ruleDb.branchTitle')} ({transfer ? nodes.filter(n => !n.group).length : row.variantCount})
      </button>
      {!transfer && record.draft && <small>{t(record.stale ? 'ruleDb.branchInactive' : 'ruleDb.branchDraft')}</small>}
      {parents.map(p => <button key={p.root + p.node.id} onClick={() => visit(p.root, p.node.id)}>
        {t('ruleDb.branchReturn', { name: rows.find(r => r.key === p.root)?.doc?.name ?? p.root })}
      </button>)}
      {base && base.key !== row.key && <button type="button" onClick={() => visit(base.key, '')}>
        {t('ruleDb.tapa')} · {title(base)}
      </button>}
      {root !== row.key && rows.some(r => r.key === root) &&
        <button type="button" onClick={() => visit(root, '')}>{t('ruleDb.branchSource')}</button>}
    </div>
    {open && <div className="variant-body">
      {transfer && <div className="rule-buttons" role="status">
        <strong>{t('ruleDb.previewDraft')}</strong>
        <button className="btn-office" disabled={busy || locked || trees.status !== 'local'} onClick={() => {
          if (!record.draft || confirm(t('ruleDb.branchImportConfirm', { count: nodes.length })))
            void change(() => transfer, active);
        }}>{t('ruleDb.keepPreview')}</button>
        <button className="btn-office" onClick={() => { trees.discard(); select(''); }}>{t('ruleDb.closePreview')}</button>
      </div>}
      <div className="rule-buttons">
        <button className="btn-office" onClick={() => add()} disabled={busy || readOnly}><Plus size={14} />{t('ruleDb.branchAdd')}</button>
        {nodes.length > 0 && <>
          <input className="input-office" type="search" placeholder={t('ruleDb.branchFind')}
            aria-label={t('ruleDb.branchFind')} value={query} onChange={e => setQuery(e.target.value)} />
          <button className="btn-office" disabled={!!filtered} onClick={() => setExpanded(new Set(nodes.map(n => n.id)))}>{t('ruleDb.expandBranches')}</button>
          <button className="btn-office" onClick={() => { setQuery(''); setExpanded(new Set()); }}>{t('ruleDb.collapseBranches')}</button>
        </>}
        <button className="btn-office" onClick={download}><FileDown size={14} />
          {t(!transfer && record.stale ? 'ruleDb.branchExportDraft' : 'ruleDb.branchExport')}
        </button>
        <button className="btn-office" onClick={() => upload.current?.click()} disabled={busy || readOnly}><FileUp size={14} />{t('ruleDb.branchImport')}</button>
        <input hidden type="file" ref={upload} disabled={busy || readOnly} accept=".json,application/json" onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void readFile(file);
        }} />
        {!transfer && record.draft && <button className="btn-office" disabled={busy}
          onClick={() => { if (confirm(t('ruleDb.branchResetConfirm'))) void change(() => undefined); }}>{t('ruleDb.branchReset')}</button>}
      </div>
      {record.unreadable && <p role="alert">{t('ruleDb.branchUnreadable')}</p>}
      {!transfer && !record.unreadable && <p className="rule-note">{t(trees.status === 'local' ? 'ruleDb.branchScope' : 'ruleDb.branchTemporary')}</p>}
      {!transfer && record.stale && <p role="alert">{t(record.invalidLink === 'cycle' ? 'ruleDb.branchDraftCycle'
        : record.invalidLink === 'examples' ? 'ruleDb.branchDraftExamples' : 'ruleDb.branchConflict')}</p>}
      {message && <p role="status">{t('ruleDb.' + message)}</p>}
      {(transfer || record.draft) && <VariantComparison record={record} preview={transfer} />}
      <div className="variant-grid">
        <nav ref={navigator} aria-label={t('ruleDb.branchTitle')} className="variant-nodes">
          {list() ?? <p>{t(nodes.length ? 'ruleDb.empty' : 'ruleDb.branchEmpty')}</p>}
        </nav>
        <div className="variant-preview">
          {editing ? <VariantForm key={editing.id} node={editing} nodes={nodes} rows={rows} title={title}
            cancel={() => setEditing(undefined)} submit={n => void change(() => putVariant(record, n), n.id)} busy={busy} />
            : selected ? <>
              <h3>{selected.name}</h3>
              {selected.parentId && <button className="variant-up" onClick={() => select(selected.parentId)}>
                ↑ {nodes.find(n => n.id === selected.parentId)?.name}
              </button>}
              <ol className="variant-clauses">
                {(english ? selected.en || selected.ja : selected.ja || selected.en)?.split(/\r?\n/)
                  .filter(Boolean).map((line, i) => <li key={i}>{line}</li>)}
              </ol>
              {selected.target && !target && <p>{t('ruleDb.branchMissing')} · {selected.target}</p>}
              {constraints && <p className="rule-note">{t('ruleDb.branchSet', { count: constraints.length })}</p>}
              <div className="rule-buttons">
                {link && <a className="btn-office" href={link} target="_blank" rel="noopener noreferrer">{t('ruleDb.openDatabase')}</a>}
                {target && target.key !== row.key && <button className="btn-office" onClick={() => visit(target.key)}>
                  {t('ruleDb.branchView')}
                </button>}
                {selected.examples && selected.examples.length > 1 && <select aria-label={t('ruleDb.branchNumbers')}
                  className="select-office" value={example} onChange={e => setNumber(Number(e.target.value))}>
                  {selected.examples.map(n => <option key={n} value={n}>#{n}</option>)}
                </select>}
                {direct && !direct.branch && example && <CollectionExample inTree key={selected.id}
                  program={direct} number={example} select={selected.examples ? undefined : setNumber}
                  open={startBoard} catalogVisible={catalogVisible} />}
                {direct?.branch && <button className="btn-office" onClick={() => startBoard(direct)}>{t('ruleDb.branchBoard')}</button>}
                {playable && constraints && <button className="btn-office-primary" onClick={() =>
                  start({ set: { name: selected.name, constraints }, example, mode: 'answer' })}>
                  {t(example ? 'ruleDb.example' : 'ruleDb.playSet')}
                </button>}
                {playable && constraints && <button className="btn-office" onClick={() =>
                  start({ set: { name: selected.name, constraints }, example, mode: 'problem', customize: !selected.examples })}>
                  {t(selected.examples ? 'ruleDb.edit' : 'ruleDb.customize')}
                </button>}
              </div>
              {!readOnly && <div className="rule-buttons">
                <button className="btn-office" onClick={() => add(selected.id)}>{t('ruleDb.branchChild')}</button>
                <button className="btn-office" onClick={() => setEditing(selected)}>{t('ruleDb.branchEdit')}</button>
                <button className="btn-office" disabled={children.has(selected.id) || busy}
                  onClick={() => { if (confirm(t('ruleDb.branchDeleteConfirm', { name: selected.name })))
                    void change(() => removeVariant(record, selected.id), selected.parentId); }}>{t('ruleDb.branchDelete')}</button>
              </div>}
            </> : <p className="rule-note">{t(active ? 'ruleDb.branchMissing' : 'ruleDb.branchHint')}</p>}
        </div>
      </div>
    </div>}
  </section>;
}
