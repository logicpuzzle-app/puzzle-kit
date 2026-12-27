import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { draftPiece } from '../../constraints/helpers/shapeBank';

// These are temporary drawing coordinates within a single piece. They
// never refer to the cells, numbering or dimensions of the puzzle.
function frame(picture = '', side = 5) {
  const rows = picture.split('/');
  const size = Math.max(side, rows.length, rows[0].length);
  const y = Math.floor((size - rows.length) / 2);
  const x = Math.floor((size - rows[0].length) / 2);
  return Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) =>
    rows[r-y]?.[c-x] === '#' ? '#' : '.').join(''));
}

function Preview({ picture, units }: { picture: string; units: number }) {
  const rows = picture.split('/');
  return <svg aria-hidden="true" viewBox={`${(rows[0].length-units)/2} ${(rows.length-units)/2} ${units} ${units}`}
    className="size-7" fill="currentColor">
    {rows.flatMap((row, r) => [...row].map((v, c) => v === '#' &&
      <rect key={r * rows[0].length + c} x={c + .025} y={r + .025} width=".95" height=".95" />))}
  </svg>;
}

interface Selection {
  source: string[] | undefined;
  at: number;
}

const action = 'min-h-9 px-2 text-sm rounded-sm border border-office-border bg-white hover:bg-office-ribbon-hover disabled:opacity-45';

function PieceEditor({ selection: { source, at }, close }: { selection: Selection; close: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  const store = usePuzzleStoreApi();
  const current = source?.[at];
  const [rows, setRows] = useState(() => frame(current));
  const picture = rows.join('/');
  const info = draftPiece(picture);
  const drag = useRef<{ pointer: number; mark: string } | null>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function commit(how: 'save' | 'copy' | 'delete') {
    const state = store.getState();
    if (state.puzzle.problem.ruleParameters?.shapeBank !== source) { close(); return; }
    const next = [...(source ?? [])];
    if (how === 'delete') next.splice(at,1);
    else if (how === 'copy' && current) next.splice(at+1,0,current);
    else if (info) next[at] = info.picture;
    else return;
    if (state.setShapeBank(next)) close();
  }
  function paint(r: number, c: number, value: string) {
    setRows(before => {
      if (before[r][c] === value) return before;
      const after = [...before];
      after[r] = before[r].slice(0,c) + value + before[r].slice(c+1);
      return after;
    });
  }
  const index = at + 1;
  return <dialog ref={ref} aria-labelledby={title} onCancel={close} onKeyDown={e => e.stopPropagation()}
    className="fixed m-auto max-w-[calc(100vw-20px)] w-96 max-h-[92dvh] overflow-auto border border-office-border rounded bg-white p-3 text-office-text shadow-lg backdrop:bg-black/35">
    <div className="flex items-center justify-between gap-2">
      <h3 id={title} className="font-bold">{current ? t('pieces.change', { index }) : t('pieces.add')}</h3>
      <button type="button" onClick={close} className={action}>{t('pieces.cancel')}</button>
    </div>
    <p className="text-sm my-2 whitespace-normal">{t('pieces.draw')}</p>
    <div className="overflow-auto max-h-[47dvh]">
      <div className="grid mx-auto touch-none select-none border-t border-l border-gray-400 bg-white"
        style={{ gridTemplateColumns: 'repeat(' + rows.length + ',1fr)', width: Math.min(256, rows.length * 44),
          minWidth: rows.length * 24 }}
        onLostPointerCapture={() => { drag.current = null; }}
        onPointerMove={e => {
          const stroke = drag.current;
          if (!stroke || e.pointerId !== stroke.pointer) return;
          const b = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('[data-piece-cell]');
          if (b && e.currentTarget.contains(b)) paint(Number(b.dataset.r),Number(b.dataset.c),stroke.mark);
        }}>
        {rows.map((row,r) => [...row].map((v,c) => {
          const mark = v === '#' ? '.' : '#';
          return <button key={r * rows.length + c} type="button" data-piece-cell="" data-r={r} data-c={c}
            className={`block aspect-square border-b border-r border-gray-400 ${v === '#' ? 'bg-slate-800' : 'bg-white hover:bg-sky-100'}`}
            aria-pressed={v === '#'} aria-label={t('pieces.tile', { row:r+1, col:c+1 })}
            onPointerDown={e => {
              if (e.button !== 0 || !e.isPrimary) return;
              drag.current = { pointer: e.pointerId, mark };
              e.currentTarget.setPointerCapture(e.pointerId);
              paint(r,c,mark);
            }}
            onClick={e => { if (!e.detail) paint(r,c,mark); }} />;
        }))}
      </div>
    </div>
    <p role="status" className="text-sm mt-1 min-h-5 text-center whitespace-normal">
      {info ? info.area === 1 ? t('pieces.one') : t('pieces.count', { size: info.area }) :
        picture.includes('#') && <span className="text-red-700">{t('pieces.invalid')}</span>}
    </p>
    <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
      <button type="button" className={action} disabled={rows.length >= 35}
        onClick={() => setRows(frame(picture, Math.min(35,rows.length + 2)))}>{t('pieces.larger')}</button>
      <button type="button" className={action} onClick={() => setRows(frame())}>{t('pieces.clear')}</button>
    </div>
    <div className="mt-3 border-t pt-3 flex flex-wrap gap-1.5 items-center justify-end">
      {current && <>
        <button type="button" className={action + ' text-red-700'} onClick={() => commit('delete')}>{t('pieces.delete')}</button>
        <button type="button" className={action} disabled={info?.picture !== current}
          onClick={() => commit('copy')}>{t('pieces.copy')}</button>
      </>}
      <button type="button" disabled={!info} className="rounded-sm min-h-9 px-2 text-sm bg-blue-600 text-white disabled:opacity-45"
        onClick={() => commit('save')}>{t(current ? 'pieces.apply' : 'pieces.add')}</button>
    </div>
  </dialog>;
}

export function PieceList({ edit }: { edit: boolean }) {
  const { t } = useTranslation();
  const source = usePuzzleStore(s => s.puzzle.problem.ruleParameters?.shapeBank);
  const [selection, select] = useState<Selection>();
  const bank = Array.isArray(source) && source.every(p => typeof p === 'string' && p.length) ? source : [];
  const units = bank.reduce((size, picture) => {
    const rows = picture.split('/');
    return Math.max(size,rows.length,rows[0].length);
  },3);
  return <div role="group" aria-label={t('pieces.list')}
    className="inline-flex items-center gap-1 max-w-[calc(100vw-2rem)] flex-wrap" data-piece-list="">
    <span className="text-sm">{bank.length === 1 ? t('pieces.totalOne') : t('pieces.total', { index:bank.length })}</span>
    {bank.map((picture, at) => {
      const index = at + 1;
      const mini = <Preview picture={picture} units={units} />;
      return edit ? <button key={at} type="button" aria-label={t('pieces.change', { index })}
        title={t('pieces.change', { index })} onClick={() => select({ source,at })}
        className="p-1 border border-office-border rounded-sm hover:bg-office-ribbon-hover bg-white">{mini}</button> :
        <span key={at} role="img" aria-label={t('pieces.n', { index })} className="p-0.5">{mini}</span>;
    })}
    {edit && <button className={action} type="button"
      onClick={() => select({ source, at:bank.length })}>{t('pieces.add')}</button>}
    {edit && selection && source === selection.source && <PieceEditor selection={selection} close={() => select(undefined)} />}
  </div>;
}
