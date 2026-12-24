import { grayClueColor } from '../constraints/helpers/cellBackground';
import { lattice } from '../constraints/helpers/lattice';
import { ZoomIn } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProgramSession } from '../rule-kit/session';
import { cornerAt, copySheets, validDestinations, sheetLabels, sheetModes, validSheetDigitGroup, validSheets,
  type ClueSheet, type SheetMode } from '../constraints/helpers/clueSheets';
import { TilePicker } from './TilePicker';
import { PieceShape } from './PieceShape';
import './ClueSheets.css';

interface Props { session: ProgramSession; mode: SheetMode }
type Site = [number, number];

function marked(positions: Site[] | undefined, y: number, x: number) {
  return positions?.some(([r, c]) => r === y && c === x) ?? false;
}

function valueAt(sheet: ClueSheet, n: number, y: number, x: number) {
  if (sheet.corner && sheet.corner === cornerAt(n, y, x)) return '★';
  return sheet.clues.find(c => c[0] === y && c[1] === x)?.[2] ?? '';
}

/** Each diagram has its own local coordinates. Its digits are not entries
 * in the answer layer and need not line up with the final clue positions. */
function Diagram({ sheet, title, n, selected, choose }: {
  sheet: ClueSheet; title: string; n: number; selected?: Site; choose?: (pos: Site) => void;
}) {
  const { t } = useTranslation();
  const labels: string[] = [];
  const rows = sheet.mask?.length ?? n;
  const cols = sheet.mask?.[0].length ?? n;
  const cells = Array.from({ length: rows * cols }, (_, i) => {
    const y = Math.floor(i / cols), x = i % cols;
    const outside = sheet.mask?.[y][x] === false;
    const shaded = marked(sheet.black, y, x), hole = marked(sheet.holes, y, x);
    const text = valueAt(sheet, n, y, x);
    const label = t('ruleDb.diagramCell', { title, y: y + 1, x: x + 1,
      value: hole ? t('ruleDb.sheetHole') : shaded ? t('ruleDb.tileBlack') : outside ? t('ruleDb.outsidePiece') : text || t('ruleDb.diagramBlank') });
    if (text || outside || shaded || hole) labels.push(label);
    const value = <b data-hole={hole || undefined} data-ink={shaded || undefined} data-outside={outside || undefined} data-length={text.length}>{text}</b>;
    return choose ? <button type="button" key={i} aria-label={label}
      aria-pressed={selected?.[0] === y && selected[1] === x} onClick={() => choose([y, x])}>{value}</button>
      : <i key={i}>{value}</i>;
  });
  return <span className="rule-diagram" role={choose ? 'group' : 'img'}
    aria-label={choose ? title : [title, ...labels].join(' · ')}
    style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>{cells}</span>;
}

interface Diagrams { n: number; sheets: ClueSheet[]; labels: readonly string[] }

function SheetEditor({ session, mode, n, sheets, labels }: Props & Diagrams) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [picked, choose] = useState<Site>([0, 0]);
  const sheet = sheets[index];
  const site: Site = sheet.mask && sheet.mask[picked[0]]?.[picked[1]] === undefined ? [0, 0] : picked;
  const [y, x] = site;
  const outside = sheet.mask?.[y][x] === false;
  const shaded = marked(sheet.black, y, x), hole = marked(sheet.holes, y, x);
  const current = valueAt(sheet, n, y, x);
  const corner = cornerAt(n, y, x);
  const save = (next: ClueSheet[]) => session.store.getState().setRuleSheets(next);
  const toggle = (layer: 'holes' | 'black') => {
    const marks = sheet[layer];
    if (!marks || current) return;
    const next = copySheets(sheets);
    const cells = marks.filter(([r, c]) => r !== y || c !== x);
    if (cells.length === marks.length) cells.push([y, x]);
    next[index][layer] = cells.sort(([r, c], [a, b]) => r - a || c - b);
    save(next);
  };
  const moveStar = () => {
    if (!corner || current) return;
    const next = copySheets(sheets);
    for (const item of next) delete item.corner;
    next[index].corner = corner;
    save(next);
  };
  const put = (value: string) => {
    if (outside || shaded || hole || current === '★') return false;
    const digits = Array.from(value.normalize('NFKC').trim()).sort().join('');
    if (digits && !validSheetDigitGroup(digits, mode, n, y, x)) return false;
    const next = copySheets(sheets);
    const entries = next[index].clues.filter(c => c[0] !== y || c[1] !== x);
    if (digits) entries.push([y, x, digits]);
    next[index].clues = entries.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return save(next);
  };
  return <div className="rule-sheet-editor" data-cols={n}>
    <Diagram sheet={sheet} title={labels[index]} n={n} selected={site} choose={choose} />
    <div>
      {sheet.black ? <div className="rule-tile-actions">
        <TilePicker labels={labels} index={index} choose={setIndex} />
        <button type="button" className="btn-office" disabled={!!current} onClick={() => toggle('black')}>
          {t(shaded ? 'ruleDb.tileUnink' : 'ruleDb.tileInk')}
        </button>
      </div> : labels.length > 1 && <div className="flex flex-wrap gap-1">
        {labels.map((title, i) => <button type="button" className="btn-office" key={title}
          aria-pressed={index === i} onClick={() => { setIndex(i); if (sheet.mask) choose([0, 0]); }}>{title}{sheets[i].corner && ' ★'}</button>)}
      </div>}
      {sheet.holes && <div className="rule-sheet-order">
        <select className="rule-tile-picker" aria-label={t('ruleDb.sheetRank')} value={sheet.rank ?? ''}
          onChange={event => {
            const next = copySheets(sheets), rank = event.currentTarget.value;
            if (rank) next[index].rank = Number(rank);
            else delete next[index].rank;
            save(next);
          }}>
          <option value="">{t('ruleDb.noSheetRank')}</option>
          {sheets.map((_, i) => <option key={i} value={i + 1}
            disabled={sheets.some((s, j) => j !== index && s.rank === i + 1)}>
            {t('ruleDb.rankCaption', { rank: i + 1 })}
          </option>)}
        </select>
        <button type="button" className="btn-office" disabled={!!current} onClick={() => toggle('holes')}>
          {t(hole ? 'ruleDb.mendSheet' : 'ruleDb.punchSheet')}
        </button>
      </div>}
      {!outside && !shaded && !hole && <DigitField key={[index, y, x, current].join('-')}
        label={t('ruleDb.diagramEntry', { title: labels[index], y: y + 1, x: x + 1 })}
        problem={t(mode === 'shift-hints' ? 'ruleDb.moveDigitsError' : 'ruleDb.diagramInvalid')}
        value={current} put={put} />}
      {sheet.mask && <PieceShape sheet={sheet} side={n} y={y} x={x} apply={mask => {
        const next = copySheets(sheets);
        next[index].mask = mask;
        save(next);
      }} />}
      {sheetModes[mode].corner && <button type="button" className="btn-office"
        disabled={!corner || !!current} onClick={moveStar}>{t('ruleDb.diagramStar')}</button>}
    </div>
  </div>;
}

function DigitField({ label, problem, value, put }: { label: string; problem: string; value: string; put: (digits: string) => boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  const submit = (s: string) => {
    if (!put(s)) setInvalid(true);
    else setDraft(Array.from(s.normalize('NFKC').trim()).sort().join(''));
  };
  return <>
    <label htmlFor={id}>{label}</label>
    <div className="flex flex-wrap gap-1">
      <input id={id} inputMode="numeric" value={draft} maxLength={4} disabled={value === '★'}
        className="w-14 min-w-0 rounded border border-slate-400 px-1 text-base"
        aria-invalid={invalid} onChange={e => { setDraft(e.target.value); setInvalid(false); }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); submit(draft); } }} />
      <button type="button" className="btn-office" disabled={value === '★' || draft === value}
        onClick={() => submit(draft)}>{t('ruleDb.diagramSave')}</button>
      <button type="button" className="btn-office" disabled={!value || value === '★'}
        onClick={() => submit('')}>{t('ruleDb.diagramClear')}</button>
    </div>
    {invalid && <small role="alert">{problem}</small>}
  </>;
}

function SheetStrip({ sheets, n, labels }: Diagrams) {
  const { t } = useTranslation();
  const description = (index: number) => {
    const rank = sheets[index].rank;
    return rank ? t('ruleDb.rankHint', { sheet: labels[index], rank }) : labels[index];
  };
  const overlay = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<number>();
  return <div className="rule-sheet-row" data-cols={n} data-count={sheets.length}>
    {sheets.map((sheet, i) => <button type="button" key={i} className="rule-sheet-thumb"
      aria-label={t('ruleDb.diagramZoom', { title: description(i) })} aria-haspopup="dialog"
      onClick={() => { setActive(i); overlay.current?.showModal(); }}>
      <strong>{labels[i]}{sheet.rank && <span className="rule-sheet-rank">↓{sheet.rank}</span>} <ZoomIn size={12} aria-hidden="true" /></strong>
      <Diagram sheet={sheet} n={n} title={labels[i]} />
    </button>)}
    <dialog ref={overlay} onClose={() => setActive(undefined)}
      aria-label={t('ruleDb.enlargedDiagram')} className="rule-sheet-large">
      {active !== undefined && <>
        <div className="flex flex-wrap justify-center gap-1">
          {sheets[active].black
            ? <TilePicker labels={labels} index={active} choose={setActive} />
            : sheets.length > 1 && sheets.map((_, i) => <button type="button" key={i} className="btn-office"
            aria-pressed={active === i} onClick={() => setActive(i)}>{labels[i]}</button>)}
          <button type="button" className="btn-office" onClick={() => overlay.current?.close()}>
            {t('ruleDb.closeDiagram')}
          </button>
        </div>
        {sheets[active].rank && <p>{description(active)}</p>}
        <Diagram sheet={sheets[active]} n={n} title={labels[active]} />
      </>}
    </dialog>
  </div>;
}

function DestinationNotice({ session }: Pick<Props, 'session'>) {
  const { t } = useTranslation();
  const valid = session.store(state => {
    const problem = state.puzzle.problem;
    const refs = new Set(Object.values(problem.surfaces)
      .filter(s => s.color.toLowerCase() === grayClueColor).map(s => s.cellId));
    if (!refs.size) return true;
    const current = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
    if (!current) return false;
    const mask = current.rows.flat().map(id => refs.delete(id));
    return !refs.size && validDestinations(current.h, problem.ruleParameters?.sheets, mask);
  });
  return valid ? null : <p role="alert">{t('ruleDb.badDestination')}</p>;
}

export function ClueSheets({ session, mode }: Props) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const sheets = useBoard(s => s.puzzle.problem.ruleParameters?.sheets);
  const side = useBoard(s => s.grid.rows);
  const editing = useBoard(s => s.activeLayer === 'problem' && !s.isSolving && !s.isSolverMode);
  const format = sheetModes[mode], n = format.extent(side);
  if (!validSheets(mode, sheets, side)) return <small role="alert">{t('ruleDb.diagramInvalid')}</small>;
  const labels = mode === 'restore-photo' || mode === 'assemble-tiles'
    ? sheets.map((_, i) => t(mode === 'restore-photo' ? 'ruleDb.photoNumber' : 'ruleDb.tileNumber', { number: i + 1 }))
    : sheets.length === 1 ? [t(format.label)] : sheetLabels(mode, side);
  return <section className="rule-sheets" data-sheets={mode} aria-label={t(format.label)}>
    {editing ? <>
      <SheetEditor session={session} mode={mode} labels={labels} sheets={sheets} n={n} key={side} />
      {sheets[0].mask && <p className="rule-piece-count">{t('ruleDb.pieceCells', {
        used: sheets.reduce((sum, s) => sum + (s.mask?.flat().filter(Boolean).length ?? 0), 0),
        total: side * side,
      })}</p>}
      {mode === 'distribute-hints' && <DestinationNotice session={session} />}
      <p>{t(format.hint)}</p>
    </> : <>
      <SheetStrip labels={labels} sheets={sheets} n={n} key={side} />
      {sheets.some(sheet => sheet.rank) && <p className="rule-rank-summary">{sheets.flatMap(({ rank }, i) =>
        rank ? [t('ruleDb.rankHint', { sheet: labels[i], rank })] : []).join(' · ')}</p>}
    </>}
  </section>;
}
