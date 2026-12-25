import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RuleKitChange } from '../lib/rule-kit';
import { filters, searchable, type RuleRow } from './database';
import { coverageOf, type CoverageItem, type CoverageKind } from './ruleCoverage';
import { drawingKinds } from '../rule-kit/catalog';
import { comparisonKind, comparisonKinds, type SourceComparisons } from './sourceComparisons';

type Kind = RuleKitChange['kind'];
const kinds: Kind[] = ['tool', 'solver', 'validation', 'binding', 'program', 'manual'];
const key = (change: RuleKitChange) => JSON.stringify([change.kind, change.tool, change.pid]);

function Change({ change }: { change: RuleKitChange }) {
  const { t } = useTranslation();
  const details = [change.pid, change.tool, ...change.checks ?? []].filter(Boolean);
  const standard = t('ruleDb.reason.' + change.kind);
  return <div className="rule-change">
    <div>
      <strong>{t('ruleDb.change.' + change.kind)}</strong>
      {details.length > 0 && <code>{details.join(' / ')}</code>}
    </div>
    <p>{change.pid ? t('ruleDb.reason.' + change.kind + '.' + change.pid, standard) : standard}</p>
    <span>{change.areas.map(area => t('ruleDb.area.' + area)).join(' · ')}</span>
  </div>;
}

function Requirements({ items }: { items: CoverageItem[] }) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return <div className="rule-requirements">
    {items.map(({ kind, values }) => <div key={kind}>
      <span>{t('ruleDb.coverage.' + kind)}</span>
      {values.length > 0 && <code>{values.join(' · ')}</code>}
    </div>)}
  </div>;
}

export function RuleChangeSummary({ row }: { row: RuleRow }) {
  const { t } = useTranslation();
  const { changes } = row;
  if (!changes.length) return null;
  const labels = [...new Set(changes.map(change => t('ruleDb.change.' + change.kind)))];
  return <details className="rule-change-summary">
    <summary>{t('ruleDb.changeTitle')} <span>{labels.join(' / ')}</span></summary>
    <Requirements items={coverageOf(row)} />
    {changes.map(change => <Change key={key(change)} change={change} />)}
  </details>;
}

interface ReportProps {
  rows: RuleRow[];
  comparisons: SourceComparisons;
  title: (row: RuleRow) => string;
  onSelect: (row: RuleRow) => void;
}

export function RuleChangeReport({ rows, comparisons, title, onSelect }: ReportProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Kind>();
  const [filter, setFilter] = useState('');
  const [comparison, setComparison] = useState('');
  const [limit, setLimit] = useState(40);
  const report = useMemo(() => {
    const groups = new Map<Kind, { row: RuleRow; change: RuleKitChange; requirements: CoverageItem[] }[]>();
    const counts = new Map<CoverageKind, number>();
    const reviews = { shared: 0, different: 0, unmatched: 0 };
    const tools = new Set<string>();
    for (const row of rows) for (const change of row.changes) {
      const items = groups.get(change.kind) ?? [];
      const requirements = change.kind === 'program' || change.kind === 'manual' ? coverageOf(row) : [];
      items.push({ row, change, requirements });
      if (change.kind === 'manual') reviews[comparisonKind(comparisons.get(row))]++;
      for (const { kind } of requirements) counts.set(kind, (counts.get(kind) ?? 0) + 1);
      groups.set(change.kind, items);
      if (change.tool) tools.add(change.tool);
    }
    return { groups, tools, counts, reviews };
  }, [rows, comparisons]);
  const active = chosen && report.groups.has(chosen) ? chosen : kinds.find(k => report.groups.has(k));
  const choices: CoverageKind[] = active === 'program' ? ['layout', 'inputs', 'layers', 'mapping'] :
    active === 'manual' ? [...drawingKinds, 'unspecified'] : [];
  const options = choices.filter(kind => report.counts.has(kind));
  const selected = options.find(kind => kind === filter);
  const reviewOptions = active === 'manual' && comparisons.size ?
    comparisonKinds.filter(kind => report.reviews[kind]) : [];
  const review = reviewOptions.find(kind => kind === comparison);
  const words = searchable(query).split(/\s+/).filter(Boolean);
  const entries = active ? report.groups.get(active)!.filter(({ row, change, requirements }) => {
    if (selected && !requirements.some(item => item.kind === selected)) return false;
    const matches = comparisons.get(row);
    if (review && comparisonKind(matches) !== review) return false;
    if (!words.length) return true;
    const text = searchable([title(row), row.key, row.id, change.pid, change.tool,
      ...matches?.flatMap(line => [line.text, ...line.groups.flatMap(group =>
        group.sources.flatMap(source => [source.key, source.name]))]) ?? [],
      ...requirements.flatMap(item => [t('ruleDb.coverage.' + item.kind), ...item.values]),
      ...(change.checks ?? []), ...(change.tool ? [] : row.doc?.editor?.tools ?? [])].join(' '));
    return words.every(word => text.includes(word));
  }) : [];
  const native = rows.filter(filters.builtin);
  const available = native.filter(row => row.binding?.solver || row.board);
  return <main className="rule-report">
    <div>
      <h2>{t('ruleDb.changeTitle')}</h2>
      <p>{t('ruleDb.scope', { total: rows.length, native: native.length, solvers: available.length,
        embedded: rows.filter(row => row.program && !filters.builtin(row)).length })}</p>
      <div className="rule-gap-tabs" role="group" aria-label={t('ruleDb.filter')}>
        {kinds.map(group => {
          const list = report.groups.get(group);
          return list && <button key={group} type="button" aria-pressed={group === active}
            onClick={() => { setChosen(group); setQuery(''); setFilter(''); setComparison(''); setLimit(40); }}>
            {t('ruleDb.report.' + group)} <span>{group === 'tool' ? report.tools.size : list.length}</span>
          </button>;
        })}
      </div>
      {!active ? <p>{t('ruleDb.gapsNone')}</p> : <>
        <div className="rule-gap-search">
          {options.length > 1 && <select aria-label={t('ruleDb.coverage.group.' + active)}
            value={selected ?? ''} onChange={e => { setFilter(e.target.value); setLimit(40); }}>
            <option value="">{t('ruleDb.coverage.all.' + active)}</option>
            {options.map(kind => <option key={kind} value={kind}>
              {t('ruleDb.coverage.' + kind)} ({report.counts.get(kind)})
            </option>)}
          </select>}
          {reviewOptions.length > 1 && <select aria-label={t('ruleDb.comparison.filter')}
            value={review ?? ''} onChange={e => { setComparison(e.target.value); setLimit(40); }}>
            <option value="">{t('ruleDb.comparison.all')}</option>
            {reviewOptions.map(kind => <option key={kind} value={kind}>
              {t('ruleDb.comparison.' + kind)} ({report.reviews[kind]})
            </option>)}
          </select>}
          <input type="search" value={query} aria-label={t('ruleDb.gapSearch')} placeholder={t('ruleDb.gapPrompt')}
            onChange={e => { setQuery(e.target.value); setLimit(40); }} />
          <span aria-live="polite">{t('ruleDb.gapCount', { count: entries.length })}</span>
        </div>
        <section data-kind={active}>
          <h3>{t('ruleDb.report.' + active)}</h3>
          <p className="rule-note">{t(active === 'program' ? 'ruleDb.coverage.note' : 'ruleDb.reason.' + active)}</p>
          <ul>
            {entries.slice(0, limit).map(({ row, change, requirements }) =>
              <li key={JSON.stringify([row.key, key(change)])}>
                <div>
                  <button type="button" onClick={() => onSelect(row)}>{title(row)}</button>
                  <code>{row.key}</code>
                  {comparisons.has(row) && <span className="rule-comparison-label">
                    {t('ruleDb.comparison.' + comparisonKind(comparisons.get(row)))}
                  </span>}
                </div>
                {requirements.length ? <Requirements items={requirements} /> :
                  active === 'solver' || active === 'validation' ? <Change change={change} /> :
                  <div className="rule-gap-details">
                    {change.tool && <code>{change.tool}</code>}
                    {!change.tool && row.doc?.editor?.tools?.length ? <code>{row.doc.editor.tools.join(' · ')}</code> : null}
                    <span>{t(row.program ? 'ruleDb.gapEmbedded' : row.binding ? 'ruleDb.gapNative' : 'ruleDb.gapManual')}</span>
                  </div>}
              </li>)}
          </ul>
          {entries.length > limit && <button className="rule-gap-more" type="button" onClick={() => setLimit(n => n + 40)}>
            {t('ruleDb.gapMore', { count: Math.min(40, entries.length - limit) })}
          </button>}
        </section>
      </>}
    </div>
  </main>;
}
