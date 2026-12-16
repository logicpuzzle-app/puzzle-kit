import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RuleKitChange } from '../lib/rule-kit';
import { filters, searchable, type RuleRow } from './database';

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

export function RuleChangeSummary({ changes }: { changes: RuleKitChange[] }) {
  const { t } = useTranslation();
  if (!changes.length) return null;
  const labels = [...new Set(changes.map(change => t('ruleDb.change.' + change.kind)))];
  return <details className="rule-change-summary">
    <summary>{t('ruleDb.changeTitle')} <span>{labels.join(' / ')}</span></summary>
    {changes.map(change => <Change key={key(change)} change={change} />)}
  </details>;
}

interface ReportProps {
  rows: RuleRow[];
  title: (row: RuleRow) => string;
  onSelect: (row: RuleRow) => void;
}

export function RuleChangeReport({ rows, title, onSelect }: ReportProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Kind>();
  const [limit, setLimit] = useState(40);
  const report = useMemo(() => {
    const groups = new Map<Kind, { row: RuleRow; change: RuleKitChange }[]>();
    const tools = new Set<string>();
    for (const row of rows) for (const change of row.changes) {
      const items = groups.get(change.kind) ?? [];
      items.push({ row, change });
      groups.set(change.kind, items);
      if (change.tool) tools.add(change.tool);
    }
    return { groups, tools };
  }, [rows]);
  const active = chosen && report.groups.has(chosen) ? chosen : kinds.find(k => report.groups.has(k));
  const words = searchable(query).split(/\s+/).filter(Boolean);
  const entries = active ? report.groups.get(active)!.filter(({ row, change }) => {
    if (!words.length) return true;
    const text = searchable([title(row), row.key, row.id, change.pid, change.tool,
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
            onClick={() => { setChosen(group); setQuery(''); setLimit(40); }}>
            {t('ruleDb.report.' + group)} <span>{group === 'tool' ? report.tools.size : list.length}</span>
          </button>;
        })}
      </div>
      {!active ? <p>{t('ruleDb.gapsNone')}</p> : <>
        <div className="rule-gap-search">
          <input type="search" value={query} aria-label={t('ruleDb.gapSearch')} placeholder={t('ruleDb.gapSearch')}
            onChange={e => { setQuery(e.target.value); setLimit(40); }} />
          <span aria-live="polite">{t('ruleDb.gapCount', { count: entries.length })}</span>
        </div>
        <section data-kind={active}>
          <h3>{t('ruleDb.report.' + active)}</h3>
          <p className="rule-note">{t('ruleDb.reason.' + active)}</p>
          <ul>
            {entries.slice(0, limit).map(({ row, change }) =>
              <li key={JSON.stringify([row.key, key(change)])}>
                <div>
                  <button type="button" onClick={() => onSelect(row)}>{title(row)}</button>
                  <code>{row.key}</code>
                </div>
                {active === 'solver' || active === 'validation' ? <Change change={change} /> :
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
