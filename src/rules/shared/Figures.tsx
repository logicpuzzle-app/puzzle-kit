import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deleteFigure, setFigures, type InputView } from '../../rule-kit/shared/actions';
import { encodeFigures, type Drawing, type Segment } from '../../rule-kit/shared/shapes';
import { chooseClue } from '../../rule-kit/shared/tools';
import type { CommonInputs } from './context';

type Props = { inputs: CommonInputs; view: InputView };

function Thumbnail({ figure }: { figure: Drawing }) {
  return <svg aria-hidden="true" width="30" height="30" viewBox={[0, 0, figure.w, figure.h].join(' ')}
    stroke="currentColor" strokeLinecap="round" strokeWidth=".24">
    {figure.segments.map(([[r, c], [y, x]], i) =>
      <line key={i} x1={c + .5} y1={r + .5} x2={x + .5} y2={y + .5} />)}
  </svg>;
}

function Sketch({ draft, change, en }: { draft: Drawing; change: (d: Drawing) => void; en: boolean }) {
  const { h, w, segments } = draft;
  const active = new Map(segments.map((line, i) => [JSON.stringify(line), i]));
  function edge(row: number, col: number, down: boolean) {
    const line: Segment = [[row, col], down ? [row + 1, col] : [row, col + 1]];
    const key = JSON.stringify(line);
    const index = active.get(key) ?? active.get(JSON.stringify([line[1], line[0]]));
    const direction = down ? (en ? 'Down' : '下') : (en ? 'Right' : '右');
    return <button key={key} type="button" aria-pressed={index !== undefined} data-down={down}
      aria-label={[direction, row + 1, col + 1].join(' ')}
      style={{ gridRow: 2 * row + (down ? 2 : 1), gridColumn: 2 * col + (down ? 1 : 2) }}
      onClick={() => change({ h, w, segments: index === undefined ? [...segments, line] : segments.filter((_, i) => i !== index) })}>
      <span aria-hidden="true" />
    </button>;
  }
  function size(axis: 'h' | 'w', label: string) {
    const pos = axis === 'h' ? 0 : 1;
    const min = 1 + Math.max(0, ...segments.flat().map(point => point[pos]));
    return <label>{label}
      <select className="input-office" value={draft[axis]} onChange={e => change({ ...draft, [axis]: Number(e.target.value) })}>
        {Array.from({ length: 51 - min }, (_, i) => <option key={i} value={min + i}>{min + i}</option>)}
      </select>
    </label>;
  }
  return <>
    <div className="kit-figure-sizes">
      {size('h', en ? 'Rows' : '行')}{size('w', en ? 'Columns' : '列')}
      <button type="button" className="btn-office" disabled={!segments.length}
        onClick={() => change({ ...draft, segments: [] })}>{en ? 'Clear lines' : '線を消去'}</button>
    </div>
    <div className="kit-figure-scroll">
      <div className="kit-sketch" style={{ gridTemplateColumns: 'repeat(' + (2 * w - 1) + ', 26px)' }}>
        {Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => [
          <span key={[r, c].join(',')} style={{ gridRow: 2 * r + 1, gridColumn: 2 * c + 1 }} />,
          c + 1 < w && edge(r, c, false), r + 1 < h && edge(r, c, true),
        ]))}
      </div>
    </div>
  </>;
}

type Edit = { source: InputView; index: number };

export function Figures({ inputs, view }: Props) {
  const { problem, preview, english: en, choice, erase, setChoice } = inputs;
  const [editor, open] = useState<Edit>();
  const figures = view.source.puzzle.problem.ruleParameters!.inputs!.figures ?? [];
  const editable = problem && !preview;
  const selected = choice.tool === 'number' && !erase ? Number(choice.values[0]) - 1 : -1;
  const title = en ? 'Figure' : '見本';
  const choose = (index: number) => setChoice({
    ...chooseClue(view, 'number'), values: [String(index + 1)],
  });
  return <span data-input-field="figures" className="kit-figures">
    <span className="kit-gallery">
      {figures.map((figure, i) => {
        const content = <>{i + 1}<Thumbnail figure={figure} /></>;
        return editable ? <button key={i} type="button" aria-label={title + ' ' + (i + 1)}
          className="btn-office" aria-pressed={selected === i} onClick={() => choose(i)}>{content}</button>
          : <span key={i} role="img" aria-label={title + ' ' + (i + 1)}>{content}</span>;
      })}
    </span>
    {editable && <>
      {figures[selected] && <button type="button" className="btn-office"
        onClick={() => open({ source: view, index: selected })}>{en ? 'Edit figure' : '見本を編集'}</button>}
      <button type="button" className="btn-office" disabled={figures.length >= 2500}
        onClick={() => open({ source: view, index: figures.length })}>{en ? 'Add figure' : '見本を追加'}</button>
      {editor?.source === view && <FigureDialog inputs={inputs} view={view} index={editor.index}
        figures={figures} done={index => {
          open(undefined);
          if (index !== undefined) choose(Math.max(0, index));
        }} />}
    </>}
  </span>;
}

function FigureDialog({ inputs, view, index, figures, done }: Props & {
  index: number; figures: Drawing[]; done: (index?: number) => void;
}) {
  const { session, english: en } = inputs;
  const [draft, change] = useState<Drawing>(figures[index] ?? { h: 4, w: 4, segments: [] });
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const valid = encodeFigures([draft]) !== null;
  const inUse = view.board.cells.includes(index + 1);
  const title = (en ? 'Figure ' : '見本 ') + (index + 1);
  function save() {
    const next = figures.slice();
    next[index] = draft;
    if (setFigures(session.store, view, next)) done(index);
    else setFailed(true);
  }
  return createPortal(<dialog className="kit-figure-dialog" ref={ref} aria-label={title}
    onCancel={() => done()} onKeyDown={e => e.stopPropagation()}>
    <h2>{title}</h2>
    <Sketch draft={draft} en={en} change={next => { change(next); setFailed(false); }} />
    <p role="status">{failed ? (en ? 'Cannot save the figure.' : '見本を保存できません。')
      : !draft.segments.length ? (en ? 'Select a line between two dots.' : '点と点の間を押して線を引きます。')
      : !valid ? (en ? 'Join all the lines.' : 'すべての線をつないでください。')
      : inUse ? (en ? 'Remove the clue from the board before deleting this figure.' : '盤面で使用中の見本は削除できません。')
      : null}</p>
    <div className="kit-figure-actions">
      {figures[index] && <button className="btn-office" type="button" disabled={inUse}
        onClick={() => {
          if (deleteFigure(session.store, view, index)) done(Math.min(index, figures.length - 2));
          else setFailed(true);
        }}>{en ? 'Delete figure' : '見本を削除'}</button>}
      <button className="btn-office" type="button" onClick={() => done()}>{en ? 'Cancel' : 'キャンセル'}</button>
      <button className="btn-office" type="button" disabled={!valid ||
        JSON.stringify(draft) === JSON.stringify(figures[index])} onClick={save}>{en ? 'Save figure' : '見本を保存'}</button>
    </div>
  </dialog>, document.body);
}
