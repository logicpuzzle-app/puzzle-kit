import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { arrowDirections, symbolSet, type CellHint, type SymbolReading } from '../constraints/helpers/cellHints';
import { ArrowBSymbol } from '../components/canvas/symbols/ArrowSymbols';
import type { ProgramSession } from '../rule-kit/session';

function select(useBoard: ProgramSession['store'], hint: CellHint) {
  const state = useBoard.getState();
  state.setToolSettings({ color: '#000000', overrideSymbolType: hint.symbolType, symbolGridPoints: ['cell'],
    symbolSize: 'large', symbolRotation: hint.rotation });
  state.setTool('symbol-circle', 'symbol');
}

export function ArrowTools({ session, reading }: { session: ProgramSession; reading: SymbolReading }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const { marks } = symbolSet(reading);
  const active = useBoard(s => {
    const { currentTool, overrideSymbolType, symbolRotation } = s.toolSettings;
    return currentTool === 'symbol-circle' ? marks.find(mark =>
      mark.symbolType === overrideSymbolType && mark.rotation === symbolRotation) : undefined;
  });

  useEffect(() => {
    const state = useBoard.getState();
    if (state.activeLayer === 'problem' && state.toolSettings.currentTool === 'symbol-circle' && !active)
      select(useBoard, marks[0]);
  }, [useBoard, marks, active]);

  return <>
    {marks.filter(mark => mark.rotation === (active?.rotation ?? 0)).map(mark =>
      <button type="button" key={mark.token} className="btn-office" aria-pressed={active === mark}
        onClick={() => select(useBoard, mark)}>
        {t(mark.item.t === 'w' ? 'ruleDb.arrowWhite' : 'ruleDb.arrowBlack')}
      </button>)}
    {active && <div className="flex flex-wrap justify-center gap-0.5" role="group" aria-label={t('ruleDb.arrowClue')}>
      {marks.filter(mark => mark.symbolType === active.symbolType).map(mark =>
        <button type="button" key={mark.token} className="btn-office" aria-pressed={active === mark}
          aria-label={t('direction.' + arrowDirections[mark.item.v])} onClick={() => select(useBoard, mark)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <ArrowBSymbol x={12} y={12} size={22} color="currentColor" rotation={mark.rotation} />
          </svg>
        </button>)}
    </div>}
  </>;
}
