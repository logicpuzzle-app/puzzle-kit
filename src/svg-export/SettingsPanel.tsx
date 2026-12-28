import { useTranslation } from 'react-i18next';
import { download } from './save';
import { useRef, useState } from 'react';
import { ArrowLeftRight, FileDown, FileUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { arrowGeometry } from './symbols';
import { fields, fonts, parseSettings, presetChanges, presets, type Field, type Settings } from './settings';

interface Props {
  value: Settings;
  update: (patch: Partial<Settings>) => void;
  notify: (message: string) => void;
  reset: () => void;
}

function Numeric({
  field,
  label,
  value,
  update,
}: Omit<Props, 'notify' | 'reset'> & { field: Field; label: string }) {
  const [, min, max, step, unit] = fields[field];
  const [draft, setDraft] = useState<string>();
  return (
    <span className="sx-field input-office">
      {unit === '%' && field !== 'opacity' && (
        <span className="sx-ink" style={{ backgroundColor: 'hsl(0 0% ' + (100 - value[field]) + '%)' }} />
      )}
      <input
        type="number"
        aria-label={label}
        value={draft ?? value[field]}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          setDraft(e.target.value);
          if (Number.isFinite(n) && n >= min && n <= max) update({ [field]: n });
        }}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n)) update({ [field]: Math.max(min, Math.min(max, n)) });
          setDraft(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <span>{unit}</span>
    </span>
  );
}

const tabs = ['print.tab.basic', 'print.tab.lines', 'print.tab.text'];
export function SettingsPanel({ value: s, update, notify, reset }: Props) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(0);
  const arrow = arrowGeometry(s.arrowStyle);
  const nextArrow = s.arrowStyle === 'short' ? 'long' : 'short';
  const switchArrow = t(nextArrow === 'long' ? 'print.switchToLongArrow' : 'print.switchToShortArrow');
  const input = useRef<HTMLInputElement>(null);
  const number = (field: Field, label: string) => (
    <Numeric key={field} field={field} label={label} value={s} update={update} />
  );
  const row = (label: string, field: Field, k?: Field) => (
    <div className="sx-row">
      <span>{label}</span>
      {number(field, k ? t('print.width', { label }) : label)}
      {k && number(k, t('print.ink', { label }))}
    </div>
  );
  const font = (field: 'labelFont' | 'clueFont', label: string) => (
    <label className="sx-row">
      <span>{t('print.font')}</span>
      <select
        className="select-office"
        aria-label={t('print.fontLabel', { label })}
        value={s[field]}
        onChange={(e) => update({ [field]: e.target.value })}
      >
        {Object.entries(fonts).map(([id, f]) => (
          <option value={id} key={id}>
            {t(f.labelKey)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <aside className="sx-options">
      <div className="sx-option-head panel-header">
        <SlidersHorizontal size={17} />
        <h2>{t('print.settings')}</h2>
        <button
          className="sx-link"
          onClick={() => {
            reset();
            notify(t('print.resetDone'));
          }}
        >
          <RotateCcw size={14} />
          {t('print.reset')}
        </button>
      </div>
      <div className="sx-tabs">
        {tabs.map((key, i) => (
          <button
            className={i === tab ? 'ribbon-tab active' : 'ribbon-tab'}
            key={key}
            aria-pressed={i === tab}
            onClick={() => setTab(i)}
          >
            {t(key)}
          </button>
        ))}
      </div>
      <div className="sx-fields" key={tab}>
        {tab === 0 && (
          <>
            <section>
              <h3>{t('print.cellSize')}</h3>
              <div className="sx-sizes">
                {[t('print.base'), t('print.digitsKana'), t('print.kanji')].map((label, i) => (
                  <button
                    key={label}
                    className={s.cell === 8 + i * 2 ? 'btn-office-primary' : 'btn-office'}
                    aria-pressed={s.cell === 8 + i * 2}
                    onClick={() => update({ cell: 8 + i * 2 })}
                  >
                    <b>
                      {8 + i * 2} <small>mm</small>
                    </b>
                    {label}
                  </button>
                ))}
              </div>
              {row(t('print.cell'), 'cell')}
              {row(t('print.margin'), 'margin')}
            </section>
            <section>
              <h3>{t('print.style')}</h3>
              <select
                className="select-office w-full"
                aria-label={t('print.style')}
                value={s.preset}
                onChange={(e) => update(presetChanges(e.target.value as Settings['preset']))}
              >
                {Object.entries(presets).map(([id, key]) => (
                  <option key={id} value={id}>
                    {t(key)}
                  </option>
                ))}
              </select>
              <p>{t('print.styleHint')}</p>
            </section>
            <section>
              <h3>{t('print.gridStyle')}</h3>
              <div className="sx-line-choice">
                {[false, true].map((dashed) => (
                  <button
                    key={String(dashed)}
                    className={s.dashed === dashed ? 'btn-office-primary' : 'btn-office'}
                    aria-pressed={s.dashed === dashed}
                    onClick={() => update({ dashed, gridK: dashed ? 60 : 80 })}
                  >
                    <span style={{ borderTopStyle: dashed ? 'dashed' : 'solid' }} />
                    {dashed ? t('print.dashed') : t('print.solid')}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3>{t('print.grouping')}</h3>
              <select
                className="select-office w-full"
                aria-label={t('print.grouping')}
                value={s.pdfGrouping}
                onChange={(e) => update({ pdfGrouping: e.target.value as Settings['pdfGrouping'] })}
              >
                <option value="nested">{t('print.nested')}</option>
                <option value="layers">{t('print.layers')}</option>
                <option value="none">{t('print.none')}</option>
              </select>
              <p>{t('print.groupingHint')}</p>
            </section>
          </>
        )}
        {tab === 1 && (
          <>
            <section>
              <h3>{t('print.arrowStyle')}</h3>
              <button
                type="button"
                className="btn-office w-full min-h-9"
                title={switchArrow}
                aria-label={switchArrow}
                onClick={() => update({ arrowStyle: nextArrow })}
              >
                <svg width="48" height="20" viewBox="-0.5 -0.2 1 0.4" aria-hidden="true">
                  <path
                    d={`M${arrow.shaft.join(' L')}`}
                    stroke="currentColor"
                    strokeWidth={arrow.stroke}
                    strokeLinecap={arrow.round ? 'round' : 'butt'}
                  />
                  <polygon points={arrow.head.join(' ')} fill="currentColor" />
                </svg>
                <ArrowLeftRight size={15} aria-hidden="true" />
              </button>
            </section>
            <section>
              <h3>
                {t('print.puzzleLines')} <small>{t('print.widthInk')}</small>
              </h3>
              <label className="sx-check">
                <input
                  type="checkbox"
                  checked={s.gridFrame}
                  onChange={(e) => update({ gridFrame: e.target.checked })}
                />
                {t('print.sameFrame')}
              </label>
              {!s.gridFrame && (
                <>
                  {row(t('print.frame'), 'frame', 'frameK')}
                  <p>{t('print.frameHint')}</p>
                </>
              )}
              {row(t('print.grid'), 'grid', 'gridK')}
              {row(t('print.border'), 'border', 'borderK')}
              {s.dashed && (
                <>
                  {row(t('print.dash'), 'dash')}
                  {row(t('print.gap'), 'gap')}
                  <label className="sx-check">
                    <input
                      type="checkbox"
                      checked={s.align}
                      onChange={(e) => update({ align: e.target.checked })}
                    />
                    {t('print.align')}
                  </label>
                </>
              )}
            </section>
            <section>
              <h3>
                {t('print.fills')} <small>{t('print.black')}</small>
              </h3>
              {row(t('print.writeInK'), 'writeInK')}
              {row(t('print.problemK'), 'problemK')}
              {row(t('print.shadeK'), 'shadeK')}
            </section>
            <section>
              <h3>
                {t('print.solutionLines')} <small>{t('print.widthInk')}</small>
              </h3>
              <label className="sx-check">
                <input
                  type="checkbox"
                  checked={s.joinLines}
                  onChange={(e) => update({ joinLines: e.target.checked })}
                />
                {t('print.join')}
              </label>
              {row(t('print.edge'), 'edge', 'edgeK')}
              {row(t('print.center'), 'center', 'centerK')}
              {row(t('print.opacity'), 'opacity')}
            </section>
          </>
        )}
        {tab === 2 && (
          <>
            <section>
              <h3>{t('print.clueText')}</h3>
              {font('clueFont', t('print.clue'))}
              {row(t('print.clueSize'), 'clueSize')}
              {row(t('print.clueK'), 'clueK')}
              <p>{t('print.sizeHint')}</p>
            </section>
            <section>
              <h3>{t('print.digits')}</h3>
              <label className="sx-check w-full">
                <input
                  type="checkbox"
                  checked={s.fullWidthDigits}
                  onChange={(e) => update({ fullWidthDigits: e.target.checked })}
                />
                {t('print.fullWidth')}
              </label>
              <label className="sx-check">
                <input
                  type="checkbox"
                  checked={s.autoDigitOutline}
                  onChange={(e) => update({ autoDigitOutline: e.target.checked })}
                />
                {t('print.autoOutline')}
              </label>
              {s.autoDigitOutline ? (
                <p>{t('print.outlineHint', { width: s.digitOutline.toFixed(2) })}</p>
              ) : (
                <>
                  {row(t('print.digitOutline'), 'digitOutline')}
                  <p>{t('print.manualHint')}</p>
                </>
              )}
            </section>
            <section>
              <h3>{t('print.label')}</h3>
              {font('labelFont', t('print.label'))}
              {row(t('print.labelSize'), 'labelSize')}
              {row(t('print.labelK'), 'labelK')}
              {row(t('print.inset'), 'inset')}
              <p>{t('print.labelHint')}</p>
            </section>
            <section>
              <p>{t('print.fontHint')}</p>
            </section>
          </>
        )}
      </div>
      <div className="sx-config">
        <button className="btn-office" onClick={() => input.current?.click()}>
          <FileUp size={16} />
          {t('print.loadSettings')}
        </button>
        <button
          className="btn-office"
          onClick={() =>
            download(
              new Blob([JSON.stringify({ version: 1, settings: s }, null, 2)], { type: 'application/json' }),
              'puzzle-print.json',
            )
          }
        >
          <FileDown size={16} />
          {t('print.saveSettings')}
        </button>
        <input
          ref={input}
          hidden
          type="file"
          accept=".json"
          aria-label={t('print.json')}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              update(parseSettings(await file.text()));
              notify(t('print.loaded'));
            } catch {
              notify(t('print.invalidSettings'));
            }
          }}
        />
      </div>
    </aside>
  );
}
