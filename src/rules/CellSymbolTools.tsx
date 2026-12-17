import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { arrowDirections, pieces, symbolSet, type CellHint, type SymbolReading } from '../constraints/helpers/cellHints';
import { ArrowBSymbol } from '../components/canvas/symbols/ArrowSymbols';
import type { ProgramSession } from '../rule-kit/session';

function select(useBoard: ProgramSession['store'], hint: CellHint) {
  const state = useBoard.getState();
  state.setToolSettings({ color: '#000000', overrideSymbolType: hint.symbolType, symbolGridPoints: ['cell'],
    symbolSize: 'large', symbolRotation: hint.rotation });
  state.setTool('symbol-circle', 'symbol');
}

export function CellSymbolTools({ session, reading }: { session: ProgramSession; reading: SymbolReading }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const { marks, tool } = symbolSet(reading);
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

  if (tool === 'circle') return <>
    {marks.map(mark => <button type="button" key={mark.token} className="btn-office" aria-pressed={active === mark}
      onClick={() => select(useBoard, mark)}>
      {t(mark.item.v ? 'ruleDb.tool.black' : 'ruleDb.tool.white')}
    </button>)}
    {active && <span>{t('ruleDb.pickFixed')}</span>}
  </>;

  if (tool === 'piece' || tool === 'letter') {
    const chosen = active ?? marks[0];
    const chess = tool === 'piece';
    return <div className="inline-flex items-center gap-1">
      <button type="button" className="btn-office" aria-pressed={!!active} onClick={() => select(useBoard, chosen)}>
        {t(chess ? 'ruleDb.chessPiece' : 'ruleDb.letter')}
      </button>
      <select className="input-office min-h-8" aria-label={t(chess ? 'ruleDb.choosePiece' : 'ruleDb.chooseLetter')}
        value={chosen.item.t} onChange={event => {
          const next = marks.find(mark => mark.item.t === event.target.value);
          if (next) select(useBoard, next);
        }}>
        {marks.map(mark => {
          const kind = chess && pieces.find(([c]) => c === mark.item.t)?.[1];
          return <option key={mark.token} value={mark.item.t}>
            {kind ? mark.item.t + ' ' + t('ruleDb.piece.' + kind) : mark.item.t}
          </option>;
        })}
      </select>
    </div>;
  }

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
