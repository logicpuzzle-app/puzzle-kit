import { useTranslation } from 'react-i18next';
import { angleGlyph } from '../components/canvas/symbols/GeometrySymbols';
import type { ProgramSession } from '../rule-kit/session';
import { segmentLabel, turnCount, vertexSymbol, type VertexClue } from '../utils/vertexClueSymbols';

type Props = { session: ProgramSession };

export function VertexTools({ session, select }: Props & { select: (clue: VertexClue) => void }) {
  const { t } = useTranslation();
  const { store: useBoard, plan } = session;
  const chosen = useBoard(s => s.toolSettings.currentTool === 'symbol-circle' && s.toolSettings.overrideSymbolType);
  const keys = plan.vertices.map(value => <button key={value} type="button" className="btn-office"
    aria-label={segmentLabel(value)} aria-pressed={chosen === vertexSymbol(value)} onClick={() => select(value)}>
    {(value === 'acute' || value === 'right-angle' || value === 'obtuse' || value === 'question') &&
      <svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true">
        {angleGlyph(value, { x: 10, y: 10, size: 26, color: '#171717' })}
      </svg>}
    {value === 'question' && plan.vertices.includes(0) ? t('ruleDb.cornerUnknown') :
      typeof value === 'number' ? value : turnCount(value) ?? segmentLabel(value)?.replaceAll(',', '·') ?? t('ruleDb.tool.vertex-' + value)}
  </button>);
  if (plan.nodeMode === 'vertex-connections') return <>
    <span>{t('ruleDb.pointGroups')}</span>
    <div className="inline-flex flex-wrap gap-1" role="group" aria-label={t('ruleDb.pointGroups')}>{keys}</div>
  </>;
  if (plan.nodeMode === 'corner-count') return <>
    <span>{t('ruleDb.turnCount')}</span>
    <div className="inline-flex gap-1" role="group" aria-label={t('ruleDb.turnCount')}>{keys}</div>
  </>;
  return <>
    {typeof plan.vertices[0] === 'number' && <span>{t('ruleDb.tool.vertex-side-count')}</span>}
    {keys}
  </>;
}
