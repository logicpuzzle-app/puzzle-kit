import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProgramSession } from '../rule-kit/session';
import { allowedSides, edgeRange, leadingSide, outsideMinimum, sideAxis, type PerimeterSide } from '../constraints/helpers/perimeter';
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

/** Row and column numbers in these inputs are display positions, never map keys. */
export function OutsideCount({ session }: Props) {
  const { t } = useTranslation();
  const { store: useBoard, plan } = session;
  const kind = plan.runCount ?? 'outside-number-zero';
  const choices = allowedSides(kind);
  const [side, setSide] = useState<PerimeterSide>('top');
  const axis = sideAxis(side);
  const minimum = outsideMinimum(kind);
  const label = plan.runCount ? t('ruleDb.rim.' + plan.runCount) : t('ruleDb.rimCount');
  const labels = { top: 'ruleDb.rimColumns', left: 'ruleDb.rimRows', right: 'ruleDb.rimRight', bottom: 'ruleDb.rimBottom' };
  const [position, setPosition] = useState(0);
  const { rows, cols } = useBoard(s => s.grid);
  const { count: size, length: limit } = edgeRange(rows, cols, side);
  const index = Math.min(position, size - 1);
  const clues = useBoard(s => axis === 'row' ? s.puzzle.problem.rowClues : s.puzzle.problem.colClues);
  const entries = Object.values(clues ?? {}).filter(clue => clue?.[axis] === index && (clue.side ?? leadingSide(axis)) === side);
  const value = entries[0]?.values[0] ?? '';
  return <div role="group" aria-label={plan.runCount ? label : t('ruleDb.tool.outside-number-zero')} className="flex flex-wrap items-center gap-1">
    <select className="input-office" aria-label={t('ruleDb.rimAxis')} value={side}
      onChange={e => {
        const next = choices.find(s => s === e.target.value);
        if (!next) return;
        if (sideAxis(next) !== axis) setPosition(0);
        setSide(next);
      }}>
      {choices.map(option => <option key={option} value={option}>{t(labels[option])}</option>)}
    </select>
    <select className="input-office" aria-label={t('ruleDb.rimIndex')} value={index}
      onChange={e => setPosition(Number(e.target.value))}>
      {Array.from({ length: size }, (_, i) => <option key={i} value={i}>{i+1}</option>)}
    </select>
    <label className="flex items-center gap-1">{label}
      <select className="input-office" aria-label={label} value={value} disabled={entries.length > 1}
        onChange={e => useBoard.getState().setOutsideClue(axis, index, e.target.value, side)}>
        <option value="">{t('ruleDb.rimEmpty')}</option>
        {Array.from({ length: limit + 1 - minimum }, (_, i) => <option key={i}>{i + minimum}</option>)}
      </select>
    </label>
  </div>;
}
