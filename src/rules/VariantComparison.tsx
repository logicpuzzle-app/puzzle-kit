import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { constraintLabel, structuralKey, type VariantTree } from '../lib/rule-kit';
import { variantChanges, type VariantField, type VariantSide } from './variantChanges';
import type { VariantRecord } from './variantStore';

const labels: Record<VariantField, string> = {
  name: 'branchName', kind: 'branchKind', parentId: 'branchParent', order: 'branchOrder',
  target: 'branchTarget', examples: 'branchExampleList', constraints: 'branchConstraintChanges',
  ja: 'branchNotes', en: 'branchNotes',
};

export function VariantComparison({ record, preview }: { record: VariantRecord; preview?: VariantTree }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const changes = useMemo(() => variantChanges(record, preview), [record, preview]);
  const title = t(preview ? 'ruleDb.branchComparePreview' : 'ruleDb.branchCompareDraft', { count: changes.length });

  function value(field: VariantField, item?: VariantSide, other?: VariantSide) {
    if (!item) return '—';
    if (field === 'kind') return t('ruleDb.branchKind.' + item.kind);
    if (field === 'parentId') {
      if (!item.parentId) return t('ruleDb.branchBase');
      return <>{item.parentName}{item.parentName === other?.parentName && <code> ({item.parentId})</code>}</>;
    }
    if (field === 'examples') return item.examples?.join(', ') ?? '—';
    if (field === 'constraints') {
      const shared = new Set(other?.constraints?.map(structuralKey));
      const unique = item.constraints?.filter(c => !shared.has(structuralKey(c)));
      if (!unique?.length) return '—';
      return unique.map(c => <details key={structuralKey(c)}>
        <summary>{c.type} · {constraintLabel(c)}</summary>
        <code>{JSON.stringify(c)}</code>
      </details>);
    }
    return item[field] ?? '—';
  }

  if (!changes.length) return <p className="rule-note">{t('ruleDb.branchNoChanges')}</p>;
  return <details className="variant-diff" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{title}</summary>
    {expanded && <div tabIndex={0} role="region" aria-label={title}>
      <table>
        <thead><tr>
          <th scope="col">{t('ruleDb.branchField')}</th>
          <th scope="col">{t(preview ? 'ruleDb.branchActiveTree' : 'ruleDb.branchOriginalTree')}</th>
          <th scope="col">{t(preview ? 'ruleDb.branchPreviewTree' : 'ruleDb.branchDraft')}</th>
        </tr></thead>
        {changes.map(({ id, before, after, fields }) => <tbody key={id}>
          <tr><th scope="rowgroup" colSpan={3}>
            <span>{t(!before ? 'ruleDb.branchAdded' : !after ? 'ruleDb.branchRemoved' : 'ruleDb.branchChanged')}</span>
            <bdi>{after?.name ?? before?.name}</bdi>
          </th></tr>
          {fields.map(field => {
            const language = field === 'ja' || field === 'en' ? field : undefined;
            return <tr key={field}>
              <th scope="row">{t('ruleDb.' + labels[field])}{language && ' (' + language.toUpperCase() + ')'}</th>
              <td lang={language}>{value(field, before, after)}</td>
              <td lang={language}>{value(field, after, before)}</td>
            </tr>;
          })}
        </tbody>)}
      </table>
    </div>}
  </details>;
}
