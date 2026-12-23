import { hasFace, isFaceFormat } from '../../../constraints/helpers/faceMesh.js';
import { isPolygon } from '../../../constraints/helpers/polygonBoards.js';
import { onPanel } from '../../../constraints/helpers/gridWindows.js';
import { cellQuadrant } from '../../../constraints/helpers/quadrantHints';
import { SegmentEntry } from './SegmentEntry';
import { ConcentricEntry } from './ConcentricEntry';
import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore } from '../../../store/puzzleStoreContext';
import { useCellFinder } from '../../../hooks/useCellFinder';
import { outsideKind, usesRingClues } from '../../../constraints/inputProfile';
import { lattice } from '../../../constraints/helpers/lattice';
import { directionFormats, isDirectionFormat, wallCaptionKeys } from '../../../constraints/helpers/runValues';
import { letterSet } from '../../../constraints/helpers/cellLetters';
import { isWritten, writtenReadings } from '../../../constraints/helpers/writtenClues';
import { storedRings } from '../../../constraints/helpers/runClues';

function Entry({ label, value, submit, sum, format, invalid = false }: {
  label: string; value: string; submit: (text: string) => boolean; sum?: boolean;
  format?: { keys: string; example: string; numeric?: boolean }; invalid?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const [error, setError] = useState(invalid);
  const ref = useRef<HTMLInputElement>(null);
  const insert = (key: string) => {
    const input = ref.current;
    if (!input) return;
    const { selectionStart: start, selectionEnd: end } = input;
    if (start === null || end === null || input.value.length - (end - start) + key.length > input.maxLength) return;
    // Replace and move the caret together. A later frame may already
    // belong to the next keystroke or selection.
    input.focus();
    input.setRangeText(key, start, end, 'end');
    setText(input.value);
    setError(false);
  };
  return <form className="space-y-1" onSubmit={e => {
    e.preventDefault();
    setError((invalid && !text.trim()) || !submit(text));
  }}>
    <label className="block">{label}
      <input ref={ref} type="text" className="input-office w-full" inputMode={sum || format?.numeric ? 'numeric' : 'text'} maxLength={512}
        value={text} placeholder={format?.example ?? (sum ? '1 – 45' : '1, 2')} aria-invalid={error}
        onChange={e => { setText(e.target.value); setError(false); }} />
    </label>
    {format && <div className="flex flex-wrap gap-1">
      {[...format.keys].map(key => <button type="button" className="btn-office min-w-8 min-h-8" key={key}
        onMouseDown={e => e.preventDefault()} onClick={() => insert(key)}>{key}</button>)}
    </div>}
    {error && <p role="alert">{format ? t('ruleDb.writtenExample', { example: format.example }) : t('ruleDb.invalidClue')}</p>}
    <div className="flex gap-2">
      <button type="submit" className="btn-office" aria-label={t('kakuro.apply') + ' ' + label}>{t('kakuro.apply')}</button>
      <button type="button" className="btn-office" disabled={!value && !invalid} aria-label={t('common.delete') + ' ' + label}
        onClick={() => { if (submit('')) setText(''); }}>{t('common.delete')}</button>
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
  const format = s.currentSchemaId === null ? s.workspaceRing : undefined;
  const written = isWritten(format) ? format : undefined;
  const directed = isDirectionFormat(format) ? directionFormats[format] : undefined;
  const ring = !!format || usesRingClues(s.currentSchemaId);
  const kind = outsideKind(s.currentSchemaId);
  if (!ring && !kind) return null;
  const board = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' });
  const id = s.numberSelection && resolveSelection(s.numberSelection);
  const cell = id && board?.cells.get(id);
  if (format === 'printed-runs' && (!cell ||
      Object.values(s.puzzle.problem.cages).some(pair => pair.cells.includes(cell.id))))
    return <div ref={ref}>{t('ruleDb.plateSingle')}</div>;
  if (!cell || !board || (isFaceFormat(format) && !hasFace(format, board, cell.id)) ||
      (format === 'inner-board-runs' && !onPanel(board, cell.id))) return <div ref={ref}>{kind === 'outside-sum' ? null :
    t(format && s.workspaceOutside ? 'ruleDb.pickClue' : 'ruleDb.selectHintCell')}</div>;
  const problem = s.puzzle.problem;
  const letters = format === 'latin-letters' && letterSet(problem.ruleParameters?.lineLetters ?? 0);
  const number = Object.values(problem.numbers).find(n => n.cellId === cell.id && n.position === 'center');
  const quadrant = format === 'quadrant-hints' ? cellQuadrant(board, cell.id) : undefined;
  const stored = ring ? storedRings(problem).get(cell.id) : undefined;
  const text = stored?.values?.join(',') ?? number?.value ?? '';
  return <div ref={ref} data-quadrant={quadrant?.name} data-area-entry={format === 'subdivided-squares' ? '' : undefined}
    className="space-y-2 text-sm">
    {ring && (stored === null ? <p role="alert">{t('ruleDb.invalidClue')}</p> :
      format === 'missing-segments' ?
        <SegmentEntry key={JSON.stringify([cell.id, text])} value={text} submit={value => s.setRingClue(cell.id, value)} /> :
      format === 'concentric-runs' ?
        <ConcentricEntry key={JSON.stringify([cell.id, text])} value={text} submit={value => s.setRingClue(cell.id, value)} /> :
      <Entry key={JSON.stringify([cell.id, stored?.key, text, letters, quadrant?.name])}
        format={quadrant ?? (format === 'paired-walls' ? { keys: wallCaptionKeys, example: '1, 2, ②' } :
          format === 'circle-lengths' ? { keys: '○,', example: '1,2' } :
          format === 'subdivided-squares' ? { keys: '.,', example: '0.11, 1.25', numeric: true } :
          letters ? { keys: letters + '·–', example: letters + '·' + letters[0] } :
          written ? writtenReadings[written] : directed)}
        label={quadrant ? t(quadrant.label) : directed ? t(directed.arrowFirst ? 'ruleDb.directionEntry' : 'ruleDb.sideEntry') :
          format === 'printed-runs' ? t('ruleDb.plateClue') :
          format === 'circle-lengths' ? t('ruleDb.circleLengths') :
          format === 'weighted-holes' ? t('ruleDb.reading.weighted-holes') :
          format === 'domino-values' ? t('ruleDb.reading.domino-values') :
          format === 'line-digits' ? t('ruleDb.reading.line-digits') :
          format === 'weighted-shades' ? t('ruleDb.reading.weighted-shades') :
          format === 'paired-walls' ? t('ruleDb.reading.paired-walls') :
          format === 'circle-counts' ? t('ruleDb.reading.circle-counts') :
          written ? t('ruleDb.written.' + written) : format === 'candidates' ? t('ruleDb.candidateInput') :
          s.workspaceCluePair === 'adjacent-grids' ? t('ruleDb.sharedRuns') :
          format === 'hex-runs' ? t('ruleDb.sixRuns') :
          format === 'subdivided-squares' ? t('ruleDb.areaRuns') :
          format === 'stacked-cubes' ? t('ruleDb.cubeGroups') :
          format === 'irregular-tiling' ? t('ruleDb.touchGroups') :
          format === 'rhombuses' ? t('ruleDb.rhombusGroups') :
          isPolygon(format) ? t('ruleDb.polygonRuns') :
          format === 'inner-board-runs' ? t('ruleDb.overlayDigits') :
          format === 'optional-runs' ? t('ruleDb.coveredRuns') : format === 'digits' ? t('ruleDb.clueEntries') : t('ruleDb.ringClue')}
        value={text} invalid={stored?.values === null} submit={value => s.setRingClue(cell.id, value)} />)}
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
