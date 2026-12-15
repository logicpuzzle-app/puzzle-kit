import { useTranslation } from 'react-i18next';
import type { RuleKitChange } from '../lib/rule-kit';
import type { RuleRow } from './database';

function Change({ change }: { change: RuleKitChange }) {
  const { t } = useTranslation();
  return <div className="rule-change">
    <div>
      <strong>{t('ruleDb.change.' + change.kind)}</strong>
      <code>{change.pid}{change.tool && ' / ' + change.tool}</code>
    </div>
    <p>{t('ruleDb.reason.' + change.kind + '.' + change.pid, t('ruleDb.reason.' + change.kind))}</p>
    <span>{change.areas.map(area => t('ruleDb.area.' + area)).join(' · ')}</span>
  </div>;
}

export function RuleChangeSummary({ changes }: { changes: RuleKitChange[] }) {
  const { t } = useTranslation();
  if (!changes.length) return null;
  return <details className="rule-change-summary">
    <summary>
      {t('ruleDb.changeTitle')} <span>{changes.map(c => t('ruleDb.change.' + c.kind)).join(' / ')}</span>
    </summary>
    {changes.map(change => <Change key={change.kind} change={change} />)}
  </details>;
}

interface ReportProps {
  rows: RuleRow[];
  title: (row: RuleRow) => string;
  onSelect: (row: RuleRow) => void;
}

export function RuleChangeReport({ rows, title, onSelect }: ReportProps) {
  const { t } = useTranslation();
  const items = rows.flatMap(row => row.changes.map(change => ({ row, change })));
  const known = new Set(items.map(item => item.row.key));
  return <main className="rule-report">
    <div>
      <h2>{t('ruleDb.changeTitle')}</h2>
      <p>{t('ruleDb.scope', { total: rows.length, genres: known.size, count: items.length })}</p>
      {(['tools', 'solver', 'register'] as const).map(group => {
        const entries = items.filter(({ change }) => group === 'tools' ? !!change.tool : change.kind === group);
        if (!entries.length) return null;
        return <section key={group} data-report={group}>
          <h3>{t('ruleDb.report.' + group)} ({entries.length})</h3>
          <ul>
            {entries.map(({ row, change }) =>
              <li key={row.key + change.kind}>
                <div>
                  <button type="button" onClick={() => onSelect(row)}>{title(row)}</button>
                  <code>{row.key}</code>
                </div>
                <Change change={change} />
              </li>)}
          </ul>
        </section>;
      })}
    </div>
  </main>;
}
