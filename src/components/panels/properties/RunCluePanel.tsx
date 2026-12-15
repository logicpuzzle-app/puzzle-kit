import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore } from '../../../store/puzzleStoreContext';
import { useCellFinder } from '../../../hooks/useCellFinder';
import { outsideKind, usesRingClues } from '../../../constraints/inputProfile';
import { lattice } from '../../../constraints/helpers/lattice';
import { readRuns } from '../../../constraints/helpers/runClues';

function Entry({ label, value, submit, sum }: {
  label: string; value: string; submit: (text: string) => boolean; sum?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const [error, setError] = useState(false);
  return <form className="space-y-1" onSubmit={e => {
    e.preventDefault();
    setError(!submit(text));
  }}>
    <label className="block">{label}
      <input type="text" className="input-office w-full" inputMode={sum ? 'numeric' : 'text'} maxLength={512}
        value={text} placeholder={sum ? '1 – 45' : '1, 2'} aria-invalid={error}
        onChange={e => { setText(e.target.value); setError(false); }} />
    </label>
    {error && <p role="alert">{t('ruleDb.invalidClue')}</p>}
    <div className="flex gap-2">
      <button type="submit" className="btn-office" aria-label={t('kakuro.apply') + ' ' + label}>{t('kakuro.apply')}</button>
      <button type="button" className="btn-office" disabled={!value} aria-label={t('kakuro.remove') + ' ' + label}
        onClick={() => { if (submit('')) setText(''); }}>{t('kakuro.remove')}</button>
    </div>
  </form>;
}

export function RunCluePanel({ onLayoutChange }: { onLayoutChange?: (height: number) => void }) {
  const { t } = useTranslation();
  const s = usePuzzleStore();
  const { resolveSelection } = useCellFinder();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current || !onLayoutChange) return;
    const observer = new ResizeObserver(() => onLayoutChange(ref.current!.getBoundingClientRect().height));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [onLayoutChange]);
  const ring = usesRingClues(s.currentSchemaId);
  const kind = outsideKind(s.currentSchemaId);
  if (!ring && !kind) return null;
  const board = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' });
  const id = s.numberSelection && resolveSelection(s.numberSelection);
  const cell = id && board?.cells.get(id);
  if (!cell || !board) return <div ref={ref}>{kind === 'outside-sum' ? null : t('kakuro.selectCell')}</div>;
  const problem = s.puzzle.problem;
  const number = Object.values(problem.numbers).find(n => n.cellId === cell.id && n.position === 'center');
  const submitRing = (text: string) => {
    const parts = readRuns(text, 'ring-runs', 8);
    if (!parts && text.trim()) return false;
    if (!parts) { if (number) s.removeNumber(number.id); return true; }
    const value = parts.join(',');
    if (number) s.updateNumber(number.id, value);
    else return !!s.addNumber({ cellId: cell.id, value, position: 'center', size: 'medium', layer: 'problem', color: '#000000' });
    return true;
  };
  return <div ref={ref} className="space-y-2 text-sm">
    {ring && <Entry key={JSON.stringify([cell.id, number?.value])} label={t('ruleDb.ringClue')}
      value={number?.value ?? ''} submit={submitRing} />}
    {kind && (['row', 'col'] as const).map(axis => {
      const index = axis === 'row' ? cell.row - board.top : cell.col - board.left;
      const list = axis === 'row' ? problem.rowClues : problem.colClues;
      const values = Object.values(list ?? {}).find(v => v?.[axis] === index)?.values;
      const value = Array.isArray(values) ? values.join(', ') : '';
      const sum = kind === 'outside-sum';
      const label = t('ruleDb.' + (sum ? 'externalSum' : 'externalRuns') + '.' + axis, { n: index + 1 });
      return <Entry key={JSON.stringify([axis, index, value])} label={label} value={value} sum={sum}
        submit={text => s.setOutsideClue(axis, index, text)} />;
    })}
  </div>;
}
