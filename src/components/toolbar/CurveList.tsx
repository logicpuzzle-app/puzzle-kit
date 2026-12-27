import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { curveFrame, curveModels, draftCurve, type CurveFigure, type Segment } from '../../constraints/helpers/curves';

const action = 'min-h-9 px-2 text-sm rounded-sm border border-office-border bg-white hover:bg-office-ribbon-hover disabled:opacity-45';
const empty: CurveFigure = { h:1, w:1, edges:[] };
type Model = NonNullable<ReturnType<typeof draftCurve>>;

function Diagram({ model: { figure, strokes }, large = false }: { model:Model; large?:boolean }) {
  const span = Math.max(figure.w, figure.h);
  return <svg aria-hidden="true" className={large ? 'mx-auto w-56 max-w-full my-3' : 'size-8'}
    viewBox={[(figure.w-span-1)/2, (figure.h-span-1)/2, span, span].join(' ')}
    fill="none" stroke="currentColor" strokeWidth={large ? .11 : .21} strokeLinecap="round">
    {strokes.map(([x,y,u,v],i) => <line key={i} x1={x} y1={y} x2={u} y2={v} />)}
  </svg>;
}

interface Selection {
  source?: CurveFigure[];
  at:number;
  model?:Model;
}

function DotGrid({ size, sites, edges, change }: {
  size:number; sites:Segment[]; edges:number[]; change:(edges:number[]) => void;
}) {
  const { t } = useTranslation();
  const stroke = useRef<{pointer:number; add:boolean} | null>(null);
  const selected = new Set(edges);
  function draw(i:number, add:boolean) {
    if (selected.has(i) === add) return;
    change(add ? [...edges,i] : edges.filter(e => e !== i));
  }
  // A button covers the midpoint of each possible segment. Labels describe
  // the dots of the drawing, independently of the board's numbering.
  return <div className="max-h-[47dvh] overflow-auto">
    <div className="relative mx-auto aspect-square touch-none select-none bg-white"
      style={{ width:Math.max(240, size*44), backgroundImage:'radial-gradient(circle,#475569 2.5px,transparent 3px)',
        backgroundSize:(100/size)+'% '+(100/size)+'%' }}
      onLostPointerCapture={() => { stroke.current = null; }}
      onPointerMove={e => {
        const active = stroke.current;
        if (!active || active.pointer !== e.pointerId) return;
        const b = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('[data-curve-edge]');
        if (b && e.currentTarget.contains(b)) draw(Number(b.dataset.curveEdge),active.add);
      }}>
      {sites.map(([x,y,u,v],i) => {
        const on = selected.has(i);
        const horizontal = y === v;
        return <button key={i} type="button" data-curve-edge={i} aria-pressed={on}
          aria-label={t(horizontal ? 'curves.right' : 'curves.down', { row:y+1,col:x+1 })}
          className="absolute rounded-sm hover:bg-sky-100 focus-visible:z-10 focus-visible:outline-blue-600"
          style={{ left:((x+u+1)*50/size)+'%', top:((y+v+1)*50/size)+'%',
            transform:'translate(-50%,-50%)', width:(50/size)+'%', height:(50/size)+'%' }}
          onPointerDown={e => {
            if (e.button !== 0 || !e.isPrimary) return;
            stroke.current = { pointer:e.pointerId,add:!on };
            e.currentTarget.setPointerCapture(e.pointerId);
            draw(i,!on);
          }}
          onClick={e => { if (e.detail === 0) draw(i,!on); }}>
          <span aria-hidden className={`absolute pointer-events-none rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${on ? 'bg-blue-800' : 'bg-slate-300'}`}
            style={horizontal ? { width:'200%',height:on?5:1 } : { height:'200%',width:on?5:1 }} />
        </button>;
      })}
    </div>
  </div>;
}

function fresh(figure = empty, size = 5) {
  return curveFrame(figure,Math.max(size,figure.h,figure.w));
}

function DiagramDialog({ selection:{source,at,model},edit,close }: {
  selection:Selection; edit:boolean; close:()=>void;
}) {
  const { t } = useTranslation();
  const title = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const store = usePuzzleStoreApi();
  const inUse = usePuzzleStore(s => Object.values(s.puzzle.problem.numbers).some(n => n.value === String(at+1)));
  const [frame,setFrame] = useState(() => edit ? fresh(model?.figure) : null);
  const [failed,setFailed] = useState(false);
  const next = frame && draftCurve(frame.figure);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  },[]);
  function commit(remove:boolean) {
    const s = store.getState();
    if (s.puzzle.problem.ruleParameters?.curves !== source) { close(); return; }
    if (remove) {
      if (s.removeCurveFigure(at)) close();
      else setFailed(true);
      return;
    }
    if (!next) return;
    const curves = [...(source ?? [])];
    curves[at] = next.figure;
    if (s.setCurveFigures(curves)) close();
    else setFailed(true);
  }
  return <dialog ref={ref} aria-labelledby={title} onCancel={close} onKeyDown={e => e.stopPropagation()}
    className="fixed m-auto max-w-[calc(100vw-20px)] w-96 max-h-[94dvh] overflow-auto rounded bg-white p-3 text-office-text shadow-lg backdrop:bg-black/35">
    <div className="flex items-center justify-between gap-1">
      <h3 id={title} className="font-bold">{t('curves.name',{ index:at+1 })}</h3>
      <button type="button" onClick={close} className={action}>{t(edit ? 'pieces.cancel' : 'action.close')}</button>
    </div>
    {!edit && model && <Diagram model={model} large />}
    {edit && frame && <>
      <p className="my-2 whitespace-normal text-sm">{t('curves.draw')}</p>
      <DotGrid size={frame.figure.w} sites={frame.sites} edges={frame.figure.edges}
        change={edges => { setFailed(false); setFrame({ ...frame, figure:{ ...frame.figure, edges } }); }} />
      <p role="status" className="text-sm text-center min-h-5 whitespace-normal">
        {failed ? t('curves.failed') : frame.figure.edges.length > 0 && !next ?
          <span className="text-red-700">{t('curves.invalid')}</span> :
          inUse ? t('curves.inUse') : null}
      </p>
      <div className="flex justify-center gap-2 mt-2">
        <button type="button" className={action} disabled={frame.figure.w >= 200}
          onClick={() => setFrame(fresh(frame.figure,Math.min(200,frame.figure.w+2)))}>{t('pieces.larger')}</button>
        <button type="button" className={action} onClick={() => setFrame(fresh())}>{t('pieces.clear')}</button>
      </div>
      <div className="flex items-center justify-end gap-2 border-t mt-3 pt-3">
        {model && <button type="button" className={action+' text-red-700'} disabled={inUse}
          onClick={() => commit(true)}>{t('pieces.delete')}</button>}
        <button type="button" className="rounded-sm min-h-9 px-2 text-sm bg-blue-600 text-white disabled:opacity-45"
          disabled={!next} onClick={() => commit(false)}>{t(model ? 'pieces.apply' : 'curves.add')}</button>
      </div>
    </>}
  </dialog>;
}

export function CurveList({ edit }: {edit:boolean}) {
  const { t } = useTranslation();
  const source = usePuzzleStore(s => s.puzzle.problem.ruleParameters?.curves);
  const list = useMemo(() => curveModels(source ? {curves:source} : undefined) ?? [],[source]);
  const [selection,select] = useState<Selection>();
  if (!edit && !list.length) return null;
  return <div role="group" aria-label={t('curves.list')} data-curve-list=""
    className="flex flex-wrap items-center gap-1 max-w-[calc(100vw-2rem)]">
    {!!list.length && <div className="flex items-center gap-1 overflow-x-auto">
      {list.map((model,at) => {
        const label = t(edit ? 'curves.change':'curves.name',{index:at+1});
        return <button type="button" title={label} key={at} aria-label={label} onClick={() => select({source,at,model})}
          className="flex shrink-0 items-center gap-1 p-1 bg-white border border-office-border text-slate-950 hover:bg-office-ribbon-hover rounded-sm">
          <span className="text-xs font-bold text-blue-800">{at+1}</span>
          <Diagram model={model} />
        </button>;
      })}
    </div>}
    {edit && <button type="button" className={action} onClick={() => select({ source,at:list.length })}>{t('curves.add')}</button>}
    {selection && selection.source === source && <DiagramDialog selection={selection} edit={edit} close={() => select(undefined)} />}
  </div>;
}
