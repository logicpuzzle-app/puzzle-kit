import { Eraser } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { compassCounts, compassDirections, emptyCompass } from '../../../constraints/helpers/compassClues';
import { divisionAlphabet } from '../../../constraints/helpers/divisionClues';

interface Props {
  kind: 'letter' | 'compass';
  disabled: boolean;
  current: string | null;
  write: (value: string) => void;
}

const directions = ['↑', '→', '↓', '←'];

// NIKOJI compares letter case. A single selector also keeps the full board
// visible on short screens. A compass and its four counts are one clue.
export function DivisionInput({ kind, current, disabled, write }: Props) {
  const { t } = useTranslation();
  const clear = <button type="button" disabled={disabled || !current} className="btn-office w-9 justify-center"
    aria-label={t('action.clear')} onClick={() => write('')}><Eraser size={15} /></button>;
  if (kind === 'letter') return <div className="flex items-center justify-center gap-2">
    <select className="rounded border border-office-border bg-white px-3 py-1 text-base"
      aria-label={t('inputMode.room-letter')} disabled={disabled} value={current ?? ''}
      onChange={e => write(e.target.value)}>
      <option value="" disabled>{t('inputMode.room-letter')}</option>
      {[...divisionAlphabet].map(letter => <option key={letter} value={letter}>{letter}</option>)}
    </select>
    {clear}
  </div>;
  const fields = (current ?? emptyCompass).split(',');
  return <div className="flex items-center justify-center gap-1" role="group" aria-label={t('inputMode.compass')}>
    <button type="button" className="btn-office w-8 justify-center" aria-label={t('inputMode.compass')}
      disabled={disabled || !!current} onClick={() => write(emptyCompass)}>╳</button>
    {compassDirections.map((side, index) => <label key={side} className="flex items-center gap-0.5 text-xs">
      <span aria-hidden>{directions[index]}</span>
      <input className="w-9 rounded border border-office-border bg-white text-center text-base disabled:bg-transparent"
        aria-label={t('direction.' + side)} inputMode="numeric" maxLength={4} disabled={disabled} placeholder="–"
        value={fields[index] === '?' ? '' : fields[index]} onFocus={e => e.target.select()}
        onChange={e => {
          const next = fields.map((s, i) => i === index ? e.target.value || '?' : s).join(',');
          if (compassCounts(next)) write(next);
        }} />
    </label>)}
    {clear}
  </div>;
}
