import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { boundaryLabels, boundaryRunSymbol, readBoundaryRun, type BoundaryPoint } from '../constraints/helpers/boundaryRuns';
import type { ProgramSession } from '../rule-kit/session';

export function BoundaryRunTools({ session }: { session: ProgramSession }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const point = useBoard(s => s.toolSettings.symbolGridPoints?.[0] === 'vertex' ? 'vertex' : 'edge');
  const label = useBoard(s => readBoundaryRun(s.toolSettings.overrideSymbolType ?? '') ?? '1');

  const choose = useCallback((place: BoundaryPoint, value: string) => {
    const state = useBoard.getState();
    state.setToolSettings({ color: '#000000', overrideSymbolType: boundaryRunSymbol(value),
      symbolGridPoints: [place], symbolRotation: 0, symbolSize: 'large' });
    state.setTool('symbol-circle', 'symbol');
  }, [useBoard]);

  useEffect(() => {
    const state = useBoard.getState();
    if (state.activeLayer === 'problem') choose(point, label);
  }, [choose, useBoard, point, label]);

  return <>
    {(['edge', 'vertex'] as const).map(place =>
      <button key={place} type="button" className="btn-office" aria-pressed={point === place}
        onClick={() => choose(place, label)}>{t(place === 'edge' ? 'ruleDb.edgeRuns' : 'ruleDb.vertexRuns')}</button>)}
    <label data-run-picker className="inline-flex flex-wrap items-center justify-center gap-1">
      {t('ruleDb.runGroup')}
      <select value={label} onChange={e => choose(point, e.target.value)} className="border rounded px-2 py-1">
        {boundaryLabels.map(value => <option key={value} value={value}>{value.replaceAll(',', ' · ')}</option>)}
      </select>
    </label>
    <span>{t('ruleDb.pickBoundaryRun')}</span>
  </>;
}
