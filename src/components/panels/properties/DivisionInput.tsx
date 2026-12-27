import { Delete, Eraser } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { compassCounts, compassDirections, emptyCompass } from '../../../constraints/helpers/compassClues';
import { directionClues, directionNames, goal, roomArrows, roomDirection } from '../../../constraints/helpers/roomDirections';
import { pairedSigns, roomSigns, signNames, roomSign } from '../../../constraints/helpers/roomSigns';
import { RoomSignIcon } from '../../canvas/RoomSignIcon';
import { nextDigit } from '../../../constraints/helpers/numberSpec';
import { divisionAlphabet, divisionDomain, pieceLetters } from '../../../constraints/helpers/divisionClues';

interface Props {
  kind: 'sign' | 'signClue' | 'signAnswer' | 'directionClue' | 'directionAnswer' | 'letter' | 'compass' | 'tetra' | 'penta' | 'lengths';
  disabled: boolean;
  current: string | null;
  write: (value: string) => void;
}

const directions = ['↑', '→', '↓', '←'];

// NIKOJI compares letter case. A single selector also keeps the full board
// visible on short screens. A compass and its four counts are one clue.
export function DivisionInput({ kind, current, disabled, write }: Props) {
  const { t } = useTranslation();
  const clear = <button type="button" disabled={disabled || !current}
    className={'btn-office flex w-9 items-center justify-center !px-0' + (kind === 'penta' ? ' col-start-7 row-start-1 row-span-2' : '')}
    aria-label={t('action.clear')} onClick={() => write('')}><Eraser size={15} /></button>;
  const arrows = kind === 'directionClue' ? directionClues : kind === 'directionAnswer' ? roomArrows : undefined;
  const signs = arrows ?? (kind === 'sign' ? [...roomSigns, '?'] : kind === 'signClue' ? [...pairedSigns, '?'] :
    kind === 'signAnswer' ? pairedSigns : undefined);
  if (signs) return <div className="flex flex-wrap justify-center gap-1" role="group" aria-label={t(arrows ? 'inputMode.room-arrow' : 'inputMode.room-sign')}>
    {signs.map(mark => {
      const label = arrows ? (mark === goal ? t('roomDirection.goal') : mark === '?' ? t('roomDirection.question')
        : t('direction.' + directionNames[roomDirection(mark) - 1])) : t('roomSign.' + (signNames[roomSign(mark) - 1] ?? 'question'));
      return <button key={mark} type="button" disabled={disabled} title={label}
        className="btn-office flex w-9 !px-0 items-center justify-center aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-pressed={current === mark} aria-label={label} onClick={() => write(mark)}>
        <svg width={23} height={23} viewBox="-50 -50 100 100" aria-hidden="true"><RoomSignIcon value={mark} /></svg>
      </button>;
    })}
    {clear}
  </div>;
  if (kind === 'tetra' || kind === 'penta' || kind === 'lengths') {
    const list = kind === 'lengths';
    const domain = divisionDomain(kind);
    const keys = list ? '123456789?' : pieceLetters(kind);
    const columns = kind === 'penta' ? 'grid-cols-7' : 'grid-cols-6';
    return <div className={'grid gap-1 sm:flex sm:flex-wrap sm:justify-center ' + columns}
      role="group" aria-label={t(list ? 'inputMode.lengths' : 'inputMode.piece')}>
      {[...keys].map(key => {
        const next = list ? nextDigit(domain, current, key) : key;
        return <button type="button" key={key} disabled={disabled || !next}
          className="btn-office w-9 justify-center font-semibold aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
          aria-pressed={list ? undefined : current === key} onClick={() => next && write(next)}>{key}</button>;
      })}
      {list && <button type="button" disabled={disabled || !current} className="btn-office w-9 justify-center"
        aria-label={t('action.backspace')} onClick={() => current && write(current.slice(0, -1))}><Delete size={15} /></button>}
      {clear}
    </div>;
  }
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
