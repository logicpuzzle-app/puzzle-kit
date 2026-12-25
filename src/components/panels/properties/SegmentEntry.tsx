import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { maxSegmentPatterns, readSegmentGroup, segmentDigits } from '../../../constraints/helpers/segmentClues';
import { SegmentDigit } from '../../canvas/SegmentDigit';

function Digit({ mask }: { mask: number }) {
  return <svg width="16" height="24" viewBox="0 0 16 24" aria-hidden="true">
    <SegmentDigit mask={mask} x={8} y={12} height={19} />
  </svg>;
}

export function SegmentLegend({ choose }: { choose?: (mask: number) => void }) {
  const { t } = useTranslation();
  return <div data-board-list="segmentMasks" role="group" aria-label={t('ruleDb.originalDigits')}
    className="flex max-w-full flex-wrap items-center justify-center gap-1">
    {!choose && <span>{t('ruleDb.originalDigits')}</span>}
    {segmentDigits.map((mask, digit) => choose ?
      <button key={digit} type="button" className="btn-office" onClick={() => choose(mask)}
        aria-label={t('ruleDb.useDigit', { digit })}><Digit mask={mask} /></button> :
      <div key={digit} className="flex flex-col items-center text-xs"><Digit mask={mask} />{digit}</div>)}
  </div>;
}

const switches = [
  ['top', 2, 1], ['upperRight', 3, 2], ['lowerRight', 3, 4], ['bottom', 2, 5],
  ['lowerLeft', 1, 4], ['upperLeft', 1, 2], ['middle', 2, 3],
] as const;

export function SegmentEntry({ value, submit }: { value: string; submit: (next: string) => boolean }) {
  const { t } = useTranslation();
  const [masks, setMasks] = useState(() => readSegmentGroup(value) ?? [0]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(false);
  const mask = masks[index];
  const replace = (next: number) => { setMasks(masks.map((v, i) => i === index ? next : v)); setError(false); };
  const apply = (text: string) => setError(!submit(text));
  return <div className="segment-entry" data-segment-editor="">
    <SegmentLegend choose={replace} />
    <div className="flex flex-wrap items-center justify-center gap-2">
      <div role="group" aria-label={t('ruleDb.remainingSegments')} className="segment-switches">
        {switches.map(([side, gridColumn, gridRow], bit) =>
          <button key={side} type="button" data-axis={gridColumn === 2 ? 'horizontal' : 'vertical'} style={{ gridColumn, gridRow }}
            aria-label={t('ruleDb.segment.' + side)} aria-pressed={!!(mask & (1 << bit))}
            onClick={() => replace(mask ^ (1 << bit))} />)}
      </div>
      <div className="segment-actions grid min-w-0 gap-1">
        <div className="flex flex-wrap justify-center gap-1" role="group" aria-label={t('ruleDb.restoreSegments')}>
          {masks.map((m, i) => <button key={i} type="button" className="btn-office" aria-pressed={i === index}
            aria-label={t('ruleDb.digitPosition', { position: i + 1 })} onClick={() => setIndex(i)}><Digit mask={m} /></button>)}
        </div>
        <div className="flex flex-wrap justify-center gap-1">
          <button type="button" className="btn-office" aria-label={t('ruleDb.addDigit')} disabled={masks.length >= 4} onClick={() => {
            setMasks([...masks, 0]); setIndex(masks.length);
          }}>{t('ruleDb.segmentAdd')}</button>
          <button type="button" className="btn-office" aria-label={t('ruleDb.dropDigit')} disabled={masks.length === 1} onClick={() => {
            setMasks(masks.filter((_, i) => i !== index)); setIndex(Math.max(0, index - 1));
          }}>{t('ruleDb.segmentDrop')}</button>
        </div>
        <div className="flex flex-wrap justify-center gap-1">
          <button className="btn-office" type="button" aria-label={t('ruleDb.applySegments')} onClick={() => apply(masks.join(','))}>{t('ruleDb.segmentApply')}</button>
          <button className="btn-office" type="button" aria-label={t('ruleDb.removeSegments')} disabled={!value} onClick={() => apply('')}>{t('ruleDb.segmentErase')}</button>
        </div>
      </div>
    </div>
    {error && <p role="alert">{t('ruleDb.segmentLimit', { count: maxSegmentPatterns })}</p>}
  </div>;
}
