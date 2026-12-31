import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { refersToRule, selectRule } from '../rule-kit/identity';
import { useTranslation } from 'react-i18next';
import { ChevronDown, FileUp, Home, RefreshCw, Search } from 'lucide-react';
import { createDrawingSession, createProgramSession, createRuleSession, type BoardSession } from '../rule-kit/session';
import { createRuleSearch, filters, type InstallProgramChecks, type RuleFilter, type RuleRow } from './database';
import { VariantPanel } from './VariantPanel';
import { useVariantTrees } from './useVariantTrees';
import { useRuleDatabase } from './useRuleDatabase';
import { RuleChangeReport } from './RuleChanges';
import { compareSources } from './sourceComparisons';
import { RuleDetails } from './RuleDetails';
import { RuleWorkspace, type BoardMode } from './RuleWorkspace';
import { ProgramWorkspace, type ProgramStart } from './ProgramWorkspace';
import { branchTitle, constraintSetKey, manualSet, structuralKey, type InstalledProgram, type RuleLanguage, type RuleRuntime, type RuntimeDraft } from '../lib/rule-kit';
import './rules.css';

const params = new URLSearchParams(location.search);
const requested = params.get('rule');

function workspaceCache() {
  return {
    drafts: { current: new Map<string, RuntimeDraft>() },
    sessions: new Map<string, BoardSession>(),
  };
}

interface ResultProps {
  row: RuleRow;
  active: boolean;
  focusable: boolean;
  children: ReactNode;
  select: (row: RuleRow) => void;
  browse: (event: KeyboardEvent, row: RuleRow) => void;
}

const RuleResult = memo(function RuleResult({ row, active, focusable, children, select, browse }: ResultProps) {
  return <li>
    <button type="button" aria-current={active || undefined} tabIndex={focusable ? 0 : -1}
      onKeyDown={event => browse(event, row)} onClick={() => select(row)}>
      {children}
    </button>
  </li>;
});

export default function RuleDatabaseApp({ installChecks }: { installChecks?: InstallProgramChecks } = {}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('ja') ? 'ja' : 'en';
  const { snapshot, revision, busy, openingFile, cancelFile, error, load, origin, hasCatalog,
    canSwitch, presetsOnly, switchSource } = useRuleDatabase(params.get('source') === 'presets', installChecks);
  const [report, setReport] = useState(params.get('view') === 'changes');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RuleFilter>(params.get('view') === 'tapa' ? 'tapa' : 'all');
  const [category, setCategory] = useState('');
  const [selection, setSelection] = useState(requested ?? 'rule-0008');
  const [citation, setCitation] = useState<{ source: RuleRow; target: RuleRow; language: RuleLanguage; line: number }>();
  const [expanded, setExpanded] = useState(false);
  const [board, setBoard] = useState<{ session: BoardSession; mode: BoardMode; runtime?: RuleRuntime } | null>(null);
  const [opened, setOpened] = useState<typeof board>(null);
  const [program, setProgram] = useState<ProgramStart | null>(null);
  // Keep the local workspace while a file is open. Separate imports may
  // describe identical rules but their work in progress belongs to each file.
  const [local] = useState(workspaceCache);
  const { drafts, sessions } = useMemo(() =>
    snapshot.source === 'file' ? workspaceCache() : local, [snapshot, local]);
  const results = useRef<HTMLUListElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const indexToggle = useRef<HTMLButtonElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const trees = useVariantTrees(snapshot);
  // The initial catalog replaces the provisional tree. A later file import
  // keeps the current editor mounted until it succeeds.
  const startingCatalog = revision === 0 && busy && !openingFile;
  const variantsReady = !startingCatalog && trees.status !== 'loading';
  const rows = trees.rows;
  const comparisons = useMemo(() => compareSources(rows), [rows]);
  const route = new URLSearchParams(location.search);
  const record = rows.find(row => row.doc?.record)?.doc?.record;

  const search = useMemo(() => createRuleSearch(rows, key => t(key)), [rows, t]);
  const counts = useMemo(() => (Object.keys(filters) as RuleFilter[]).map(key =>
    ({ key, count: rows.filter(filters[key]).length })), [rows]);
  const categories = useMemo(() => [...new Set(rows.flatMap(row =>
    row.program?.collection?.category ? [row.program.collection.category] : []))], [rows]);
  const hits = useMemo(() => search(query, filter, category), [search, query, filter, category]);
  const missing = route.get('rule') === selection && snapshot.source !== 'file' &&
    !query && filter === 'all' && !rows.some(row => refersToRule(row, selection));
  const selected = missing ? undefined : selectRule(hits, selection) ?? hits[0];
  const cited = citation && citation.target === selected && rows.includes(citation.source) ? citation : undefined;
  const title = useCallback(({ doc, binding, key }: RuleRow) => {
    if (lang === 'en' && doc?.enName) return doc.enName;
    return doc?.record?.name ?? doc?.name ?? (binding ? t(binding.schema.nameKey, binding.schema.name) : null) ?? key;
  }, [lang, t]);
  // Keep each label stable while the active button moves through the results.
  const resultsWithLabels = useMemo(() => {
    if (report) return [];
    const setBadge = t('ruleDb.setBadge');
    function badge(row: RuleRow) {
      if (row.variantCount) return t('ruleDb.branchBadge', { count: row.variantCount });
      return filters.builtin(row) ? 'Puzzle Kit' : setBadge;
    }
    return hits.map(row => ({ row, label: <>
      <span>{row.program?.collection && '#' + row.program.collection.no + ' · '}{title(row)}</span>
      {(row.binding || row.program) && <small>{badge(row)}</small>}
      <code>{row.key}{row.id && row.id !== row.key && ' · ' + row.id}</code>
    </> }));
  }, [hits, report, t, title]);

  useEffect(() => {
    document.title = t('ruleDb.title') + ' · Puzzle Kit';
    document.documentElement.lang = lang;
  }, [lang, t]);
  useEffect(() => {
    // Restoring the full list can move the same selected row far below the fold.
    const active = results.current?.querySelector('button[aria-current="true"]');
    active?.scrollIntoView?.({ block: 'nearest' });
  }, [hits, selected, lang, expanded, board, report, program]);

  function showReport(next: boolean) {
    setReport(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set('view', 'changes');
    else if (filter === 'tapa') url.searchParams.set('view', 'tapa');
    else url.searchParams.delete('view');
    history.replaceState(null, '', url);
  }

  function visit(key: string, branch?: string) {
    const row = rows.find(r => r.key === key) ?? rows.find(r => r.variantRoot === key);
    if (!row) return;
    clear();
    select(row, branch);
  }
  const setCurrentRule = useCallback((row: RuleRow, branch?: string) => {
    setSelection(row.key);
    setCitation(undefined);
    const url = new URL(window.location.href);
    url.searchParams.set('rule', row.key);
    if (branch === undefined) url.searchParams.delete('branch');
    else url.searchParams.set('branch', branch);
    history.replaceState(null, '', url);
  }, []);
  const select = useCallback((row: RuleRow, branch?: string) => {
    if (expanded) {
      indexToggle.current?.focus();
      setExpanded(false);
    }
    setCurrentRule(row, branch);
  }, [expanded, setCurrentRule]);
  function selectFromReport(row: RuleRow) {
    // Only the Back button restores the previous filter. This row can come
    // from outside the collection, so clear its view in state and in the URL.
    setReport(false);
    clear();
    select(row);
  }
  function compare(key: string, language: RuleLanguage, line: number) {
    const target = rows.find(row => row.key === key);
    if (!selected || !target?.doc?.record?.refs[language]?.[line - 1]?.length) return;
    clear();
    select(target);
    setCitation({ source: selected, target, language, line });
  }
  function changeFilter(next: RuleFilter) {
    setCategory('');
    setFilter(next);
    const url = new URL(window.location.href);
    if (next === 'tapa') url.searchParams.set('view', next);
    else url.searchParams.delete('view');
    history.replaceState(null, '', url);
  }
  function clear() {
    setQuery('');
    changeFilter('all');
  }
  function changeSource() {
    clear();
    setReport(false);
    setExpanded(false);
    setCitation(undefined);
    setSelection('rule-0008');
    const url = new URL(window.location.href);
    url.searchParams.delete('rule');
    url.searchParams.delete('branch');
    if (presetsOnly) url.searchParams.delete('source');
    else url.searchParams.set('source', 'presets');
    history.replaceState(null, '', url);
    switchSource();
  }
  function clearSearch() {
    clear();
    // The clear button disappears. The search field may be collapsed on mobile.
    searchField.current?.focus();
    if (document.activeElement !== searchField.current) indexToggle.current?.focus();
  }
  const browse = useCallback((event: KeyboardEvent, row: RuleRow) => {
    if (!(event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'Home' || event.key === 'End')) return;
    event.preventDefault();
    const i = hits.indexOf(row);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? hits.length - 1 : i + (event.key === 'ArrowDown' ? 1 : -1);
    if (hits[next]) {
      results.current?.querySelectorAll('button')[next].focus();
      setCurrentRule(hits[next]);
    }
  }, [hits, setCurrentRule]);
  function openBoard(mode: BoardMode, example = false) {
    if (!selected) return;
    const { binding, doc } = selected;
    if (!binding && !doc) return;
    const native = binding?.solver === 'rule-engine' ? selected.program : undefined;
    const direct = selected.board && selected.program;
    const key = direct ? JSON.stringify(['program', selected.key, example, constraintSetKey(direct.constraints)]) :
      binding ? JSON.stringify([binding.schema.pid, example, native && constraintSetKey(native.constraints)]) :
        JSON.stringify([selected.key, lang, doc?.record?.corpusHash, doc?.ja, doc?.en]);
    const cached = sessions.get(key) ?? (direct ? createProgramSession(direct, title(selected), example) :
      binding ? createRuleSession(binding.schema, example, native) : createDrawingSession(manualSet(doc!, lang)));
    // Keep the board when the catalog language changes. Use the selected
    // document for text and the trusted program for the executable behavior.
    const session = 'plan' in cached && doc ? { ...cached, name: title(selected), text: doc } : cached;
    sessions.set(key, session);
    opener.current = document.activeElement as HTMLElement;
    setBoard({ session, mode });
  }
  function openExample(program: InstalledProgram, number?: number) {
    const { branch, doc } = program;
    // Links can start on another row. Use the target's title and cache key
    // only when it still belongs to the same installed program.
    const series = program.exampleDigest && !branch ? (selected?.program?.doc === doc ? selected :
      rows.find(row => row.key === doc.key && row.program?.doc === doc)) : undefined;
    if (!branch && (!(program.collection || series) || !number || !program.board?.sample)) return;
    const key = structuralKey(branch ? ['variant', doc.key, branch.signature] :
      ['collection', series?.key ?? doc.key, number, constraintSetKey(program.constraints), program.board?.sample]);
    const name = branch ? branchTitle(branch, lang === 'en') :
      (series ? title(series) : lang === 'en' && doc.enName || program.name) + ' #' + number;
    const cached = sessions.get(key) ?? createProgramSession(program, name, true);
    if (!('plan' in cached)) return;
    sessions.set(key, cached);
    opener.current = document.activeElement as HTMLElement;
    setBoard({ session: { ...cached, name, text: branch?.text ?? series?.doc ?? doc }, mode: 'play' });
  }

  async function openFile(file: File) {
    const result = await load(file, lang === 'en');
    if (!result) return;
    if (result === 'catalog') { clear(); return; }
    opener.current = openButton.current;
    setOpened(result);
    setBoard(result);
  }

  function openProgram(start: ProgramStart) {
    opener.current = document.activeElement as HTMLElement;
    setProgram(start);
  }

  function closeBoard() {
    setProgram(null);
    setBoard(null);
    requestAnimationFrame(() => opener.current?.focus());
  }

  const catalogVisible = !board && !program;
  // Opening a file owns the next workspace until it finishes or the user cancels.
  const canOpenExample = catalogVisible && !openingFile;
  return <>
    {board && <RuleWorkspace session={board.session} initialMode={board.mode} imported={board === opened}
      runtime={board.runtime ?? snapshot.runtime} onClose={closeBoard} />}
    {program && snapshot.runtime && <ProgramWorkspace start={program} runtime={snapshot.runtime}
      drafts={drafts} onClose={closeBoard} />}
    <div className="rule-db" hidden={!catalogVisible} lang={lang}>
      <header className="rule-db-bar">
        <a href="/" className="rule-home" title={t('ruleDb.home')} aria-label={t('ruleDb.home')}>
          <Home size={17} aria-hidden /><span>Puzzle Kit</span>
        </a>
        <h1>{t('ruleDb.title')}</h1>
        <div className="rule-buttons">
          <button type="button" className="btn-office" onClick={() => showReport(!report)}>
            {t(report ? 'ruleDb.back' : 'ruleDb.report')}
          </button>
          {canSwitch && <button type="button" className="btn-office" disabled={busy} onClick={changeSource}>
            {t(presetsOnly ? 'ruleDb.showCatalog' : 'ruleDb.showPresets')}
          </button>}
          {(hasCatalog || snapshot.source === 'file') &&
            <button type="button" className="btn-office" onClick={() => { clear(); void load(); }} disabled={busy}>
              <RefreshCw size={15} aria-hidden />{t(hasCatalog ? 'ruleDb.reload' : 'ruleDb.toLocal')}
            </button>}
          <input ref={upload} type="file" hidden accept=".json,application/json" onChange={e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) void openFile(file);
          }} />
          <button ref={openButton} type="button" className="btn-office" onClick={() => upload.current?.click()}>
            <FileUp size={15} aria-hidden />{t('ruleDb.open')}
          </button>
          {opened && <button type="button" className="btn-office" disabled={busy} onClick={e => {
            opener.current = e.currentTarget;
            setBoard(opened);
          }}>{t('ruleDb.resumeBoard')}</button>}
          <button type="button" className="btn-office" lang={lang === 'ja' ? 'en' : 'ja'}
            onClick={() => void i18n.changeLanguage(lang === 'ja' ? 'en' : 'ja')}>
            {lang === 'ja' ? 'English' : '日本語'}
          </button>
        </div>
      </header>
      <div className="rule-db-status" role="status">
        {openingFile ? <>
          {t('ruleDb.openingFile')}
          <button type="button" className="btn-office" onClick={() => {
            cancelFile();
            openButton.current?.focus();
          }}>{t('ruleDb.cancelLoading')}</button>
        </> : busy ? t('ruleDb.loading') : <>
          <strong>{snapshot.source === 'engine' ? 'puzsq-rules' : snapshot.filename ?? t(snapshot.source === 'bundle' ? 'ruleDb.bundle' : 'ruleDb.local')}</strong>
          <span>{t('ruleDb.total', { count: rows.length })}</span>
          {categories.length > 0 && <button className="btn-office" type="button" aria-pressed={filter === 'tapa'}
            onClick={() => { setQuery(''); if (report) showReport(false); changeFilter(filter === 'tapa' ? 'all' : 'tapa'); }}>
            {t('ruleDb.tapa')} ({rows.filter(filters.tapa).length})
          </button>}
          {snapshot.runtime && <span>{t('ruleDb.installed', { count: rows.filter(filters.program).length })}</span>}
          {record && <span title={record.corpusHash}>
            {t('ruleDb.date', { date: new Date(record.fetchedAt).toLocaleDateString(lang) })}</span>}
          {snapshot.source === 'local' && !error && <span>{t('ruleDb.standalone')}</span>}
        </>}
      </div>
      {!busy && trees.previewError && <p className="rule-db-error" role="alert">{t('ruleDb.previewError')}
        <button className="btn-office" onClick={trees.discard}>{t('ruleDb.closePreview')}</button>
      </p>}
      {!!error && <p className="rule-db-error" role="alert">{t('ruleDb.' + error)}</p>}
      {report ? <RuleChangeReport rows={rows} title={title} comparisons={comparisons} onSelect={selectFromReport} /> :
      <main className="rule-catalog" aria-busy={busy} inert={openingFile}>
        <nav className={expanded ? 'rule-index expanded' : 'rule-index'} aria-label={t('ruleDb.results')}>
          <button ref={indexToggle} type="button" className="rule-index-toggle" aria-expanded={expanded}
            aria-controls="rule-index-body" onClick={() => setExpanded(value => !value)}>
            <Search size={16} aria-hidden />{t('ruleDb.search')}
            <span>{t('ruleDb.hits', { count: hits.length, total: rows.length })}</span>
            <ChevronDown size={16} aria-hidden />
          </button>
          <div id="rule-index-body">
            <div className="rule-filters">
              <label className="relative">
                <Search aria-hidden size={16} />
                <input ref={searchField} className="input-office" type="search" placeholder={t('ruleDb.search')} aria-label={t('ruleDb.search')}
                  value={query} onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !hits.length) return;
                    // Focus moves to the toggle on narrow screens. The same
                    // Enter must not activate it and reopen the list.
                    e.preventDefault();
                    select(hits[0]);
                  }} />
              </label>
              <select className="select-office" value={filter} aria-label={t('ruleDb.filter')}
                onChange={e => changeFilter(e.target.value as RuleFilter)}>
                {counts.filter(item => item.key !== 'tapa' || item.count || filter === item.key).map(({ key, count }) => (
                  <option key={key} value={key}>{t('ruleDb.' + key)} ({count})</option>
                ))}
              </select>
              {filter === 'tapa' && categories.length > 0 && <select className="select-office"
                aria-label={t('ruleDb.categories')} value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">{t('ruleDb.categories')}</option>
                {categories.map(key => <option value={key} key={key}>{t('ruleDb.category.' + key)}</option>)}
              </select>}
              <div className="rule-count">
                <span aria-live="polite">{t('ruleDb.hits', { count: hits.length, total: rows.length })}</span>
                {(query || filter !== 'all') && <button onClick={clearSearch}>{t('ruleDb.clear')}</button>}
              </div>
            </div>
            <ul className="rule-results" ref={results}>
              {resultsWithLabels.map(({ row, label }) =>
                <RuleResult key={row.key} row={row} active={row === selected} focusable={row === (selected ?? hits[0])}
                  browse={browse} select={select}>{label}</RuleResult>)}
            </ul>
          </div>
        </nav>
        {selected ? <RuleDetails key={JSON.stringify([revision, selected.key, lang, cited?.language, cited?.line])}
          row={selected} title={title(selected)} lang={lang} onOpen={openBoard} onProgram={openProgram} onExample={openExample}
          catalogVisible={canOpenExample}
          comparisons={comparisons.get(selected)} compare={compare}
          citation={cited && { name: title(cited.source), language: cited.language, line: cited.line,
            back: () => visit(cited.source.key) }}
          branches={variantsReady && <VariantPanel key={trees.status + (trees.transfer?.root ?? '')} row={selected} trees={trees} title={title} visit={visit} start={openProgram} startBoard={openExample}
            catalogVisible={canOpenExample} branch={refersToRule(selected, route.get('rule')) && route.has('branch') ? route.get('branch')! :
              route.get('view') === 'tree' || (filter === 'tapa' && !!selected.variantCount) ? '' : undefined} />}
          engine={snapshot.source === 'engine' ? origin : null} />
          : <div className="rule-empty">
            {missing ? (!busy && <p role="alert">{t('ruleDb.missing')}</p>) : <>
              <p>{t(rows.length ? 'ruleDb.empty' : 'ruleDb.emptyFile')}</p>
              {!!rows.length && <button type="button" className="btn-office" onClick={clearSearch}>{t('ruleDb.clear')}</button>}
            </>}
          </div>}
      </main>}
    </div>
  </>;
}
