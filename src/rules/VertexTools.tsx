import { useTranslation } from 'react-i18next';
import type { ProgramSession } from '../rule-kit/session';
import { vertexSymbol, type VertexClue } from '../utils/vertexClueSymbols';

type Props = { session: ProgramSession };

export function VertexTools({ session, select }: Props & { select: (clue: VertexClue) => void }) {
  const { t } = useTranslation();
  const { store: useBoard, plan } = session;
  const chosen = useBoard(s => s.toolSettings.currentTool === 'symbol-circle' && s.toolSettings.overrideSymbolType);
  return <>
    {typeof plan.vertices[0] === 'number' && <span>{t('ruleDb.tool.vertex-side-count')}</span>}
    {plan.vertices.map(value => <button key={value} type="button" className="btn-office"
      aria-pressed={chosen === vertexSymbol(value)} onClick={() => select(value)}>
      {typeof value === 'number' ? value : t('ruleDb.tool.vertex-' + value)}
    </button>)}
  </>;
}
