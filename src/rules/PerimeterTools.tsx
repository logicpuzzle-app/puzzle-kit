import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { usePuzzleStoreApi } from '../store/puzzleStoreScope';
import { allowedSides, edgeRange, usesOutsideList, leadingSide, orderedRuns, poleSign, outsideMinimum, outsideLimit, outsidePositions, perimeterReading, sideAxis,
  type OutsideSymbol, type PerimeterSide, type PerimeterPlan } from '../constraints/helpers/perimeter';
import { readRuns } from '../constraints/helpers/runValues';
import { readOutsideSymbol } from '../constraints/helpers/outsideSymbol';
import { lineExpressions, maxSuggestedLength } from '../constraints/helpers/lineExpressions';

type BoardStore = ReturnType<typeof usePuzzleStoreApi>;
type Props = { session: { store: BoardStore; plan: PerimeterPlan } };

function Pivot({ session }: Props) {
  const { t } = useTranslation();
  const { store: useBoard } = session;
  const cols = useBoard(s => s.grid.cols);
  const clues = useBoard(s => s.puzzle.problem.colClues);
  const pivots = Object.values(clues ?? {});
  const active = pivots[0]?.col;
  return <label className="flex items-center gap-1">
    {t('ruleDb.rim.balanced-counts')}
    <select className="input-office" value={active ?? ''} disabled={pivots.length > 1}
      aria-label={t('ruleDb.rim.balanced-counts')} onChange={e => {
        const { value } = e.target;
        if (value) useBoard.getState().setOutsideClue('col', Number(value), '▲', 'bottom');
        else if (active !== undefined) useBoard.getState().setOutsideClue('col', active, '', 'bottom');
      }}>
      <option value="">{t('ruleDb.rimMidpoint')}</option>
      {Array.from({ length: cols }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
    </select>
  </label>;
}

// Avoid thousands of options on long lines. Never carry uncommitted input
// into a different position or a board that was resized underneath it.
function TextHint({ initial, length, apply, label, kind, side }: {
  initial: string; length: number; apply: (value: string) => void;
  label: string; kind: OutsideSymbol | 'outside-runs'; side: PerimeterSide;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const runs = kind === 'outside-runs';
  const streams = kind === 'stream-runs';
  const grouped = runs || usesOutsideList(kind);
  const lengths = runs ? readRuns(text, kind, length) : null;
  const normalized = !text.trim() ? '' : runs
    ? lengths && !lengths.includes('?') ? lengths.join(',') : null
    : readOutsideSymbol(kind, text, length, side);
  return <form className="flex flex-wrap items-center gap-1" onSubmit={e => {
    e.preventDefault();
    if (normalized !== null) apply(normalized);
  }}>
    <label>{label}{' '}
      <input className="input-office w-24" value={text} placeholder={streams ? '1,?,*' : kind === 'sum-runs' ? '3,?,5' : grouped ? '1,2' : '÷3/2'} maxLength={grouped ? 100 : 48}
        title={streams ? t('fill.streamHelp') : runs ? t('fill.runsHelp') : undefined}
        aria-invalid={normalized === null} onChange={e => setText(e.target.value)} />
    </label>
    <button className="btn-office" disabled={normalized === null}>{t('ruleDb.apply')}</button>
    {normalized === null && <span role="alert">{t(streams ? 'fill.streamInvalid' : kind === 'sum-runs' ? 'ruleDb.sumInvalid' : kind === 'white-run-sums' ? 'ruleDb.whiteSumInvalid' : grouped ? 'ruleDb.rimGroupInvalid' : 'ruleDb.rimInvalid')}</span>}
  </form>;
}

export function PerimeterTools({ session }: Props) {
  if (session.plan.outsideSymbol === 'balanced-counts') return <Pivot session={session} />;
  return <LineHint store={session.store} reading={perimeterReading(session.plan)} />;
}

export function LineHint({ store: useBoard, reading, countLabel, letters, runs = false }: {
  store: BoardStore; reading?: ReturnType<typeof perimeterReading>; countLabel?: string; letters?: string; runs?: boolean;
}) {
  const { t } = useTranslation();
  const kind = reading ?? 'outside-number-zero';
  const { rows, cols } = useBoard(s => s.grid);
  const range = (side: PerimeterSide) => edgeRange(rows, cols, side);
  const choices = allowedSides(kind).filter(s => outsidePositions(kind, range(s).count) > 0);
  const [selected, setSide] = useState<PerimeterSide>(choices[0] ?? 'top');
  const side = choices.includes(selected) ? selected : choices[0] ?? 'top';
  const axis = sideAxis(side);
  const minimum = outsideMinimum(kind);
  const sign = kind === 'pole-counts' ? poleSign(side) : undefined;
  const label = runs ? t('fill.runs') : countLabel ?? (sign ? t(sign === '+' ? 'ruleDb.polePositive' : 'ruleDb.poleNegative') :
    kind === 'sum-runs' ? t('ruleDb.sumRuns') : kind === 'white-run-sums' ? t('ruleDb.rim.white-run-sums') : orderedRuns(kind, side) ? t('ruleDb.rimOrdered') :
    reading ? t('ruleDb.rim.' + reading) : t('ruleDb.rimCount'));
  const labels = { top: 'ruleDb.rimColumns', left: 'ruleDb.rimRows', right: 'ruleDb.rimRight', bottom: 'ruleDb.rimBottom' };
  const [position, setPosition] = useState(0);
  const { count, length } = range(side);
  const limit = outsideLimit(kind, length, count);
  const size = outsidePositions(kind, count);
  const index = Math.min(position, size - 1);
  const clues = useBoard(s => axis === 'row' ? s.puzzle.problem.rowClues : s.puzzle.problem.colClues);
  if (!choices.length) return <span>{t('ruleDb.rimNoPair')}</span>;
  const entries = Object.values(clues ?? {}).filter(clue => clue?.[axis] === index && (clue.side ?? leadingSide(axis)) === side);
  const value = runs ? entries[0]?.values.join(',') ?? '' : entries[0]?.text ?? entries[0]?.values[0] ?? '';
  const opposite = kind === 'line-count' ? Object.values(clues ?? {}).find(clue =>
    clue?.[axis] === index && (clue.side ?? leadingSide(axis)) !== side)?.values[0] : undefined;
  const comparison = kind === 'line-comparison';
  const apply = (text: string) => useBoard.getState().setOutsideClue(axis, index, text, side);
  const textKind = runs ? 'outside-runs' : usesOutsideList(kind) ||
    (kind === 'run-arithmetic' && limit > maxSuggestedLength) ? kind : undefined;
  const options = kind === 'first-letter' ? [...(letters ?? '')] :
    opposite !== undefined ? [String(opposite)] : sign ? Array.from({ length: Math.ceil(limit / 2) + 1 }, (_, i) => sign + i) :
    runs || usesOutsideList(kind) ? [] : comparison ? ['<', '=', '>'] : kind === 'run-arithmetic' ? lineExpressions(limit) :
    Array.from({ length: limit + 1 - minimum }, (_, i) => String(i + minimum));
  return <div role="group" aria-label={reading || runs ? label : t('ruleDb.tool.outside-number-zero')} className="flex flex-wrap items-center gap-1">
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
      {Array.from({ length: size }, (_, i) => <option key={i} value={i}>{comparison ? (i + 1) + ' · ' + (i + 2) : i + 1}</option>)}
    </select>
    {textKind ?
      <TextHint key={[side, index, limit, value].join('/')} kind={textKind} label={label} side={side}
        initial={String(value)} length={limit} apply={apply} /> :
      <label className="flex items-center gap-1">{label}
        <select className="input-office" aria-label={label} value={value} disabled={entries.length > 1 || !options.length}
          onChange={e => apply(e.target.value)}>
          <option value="">{t('ruleDb.rimEmpty')}</option>
          {options.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>}
  </div>;
}
