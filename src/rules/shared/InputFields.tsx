import { useState } from 'react';
import { setInputFields, type InputView } from '../../rule-kit/shared/actions';
import type { Parameter } from '../../rule-kit/shared/profile';
import type { CommonInputs } from './context';

const titles: Record<string, [string, string]> = {
  shapeBank: ['ピース', 'Pieces'], areaRange: ['最小・最大', 'Min, max'],
  pieceCounts: ['駒の数（♔ ♕ ♖ ♗ ♘）', 'Counts (♔ ♕ ♖ ♗ ♘)'],
  areas: ['面積', 'Areas'], numbers: ['使う数字', 'Numbers'],
  alphabet: ['使う文字', 'Letters'], pieceSize: ['ピースのマス数', 'Cells per piece'],
  shape: ['切り方', 'Cuts'], visitIceFields: ['すべて通る場所', 'Visit all'],
};

function parse(field: string, draft: string) {
  const text = draft.trim().normalize('NFKC');
  if (field === 'alphabet') return text.toUpperCase();
  const parts = text.split(/[、,\s]+/u);
  if (field === 'shapeBank') return parts;
  if (parts.some(n => !/^\d+$/u.test(n))) return;
  return parts.map(Number);
}

function PieceList({ pieces }: { pieces: string[] }) {
  return <span className="kit-shapes">{pieces.map((piece, i) => {
    const rows = piece.split('/');
    const width = Math.max(...rows.map(row => row.length));
    return <svg key={i} role="img" aria-label={piece} viewBox={`0 0 ${width} ${rows.length}`}
      width={Math.min(52, 9 * width)} height={Math.min(40, 9 * rows.length)}>
      {rows.map((row, y) => Array.from(row, (cell, x) => cell === '#' &&
        <rect key={x} x={x + 0.03} y={y + 0.03} width=".94" height=".94" />))}
    </svg>;
  })}</span>;
}

type Props = { inputs: CommonInputs; view: InputView; field: string };

export function InputFields({ inputs, view, field }: Props) {
  const { english: en, session, preview, problem } = inputs;
  const original = view.source.puzzle.problem.ruleParameters!.inputs!.values;
  const value = original[field];
  const title = titles[field][en ? 1 : 0];
  const pieces = field === 'shapeBank';
  const saved = Array.isArray(value) ? value.join(pieces ? '\n' : ', ') : String(value ?? '');
  const [draft, edit] = useState(saved);
  const options: Record<string, string> | undefined = field === 'pieceSize' ? { '4': '4', '5': '5' } :
    field === 'shape' ? { new: en ? 'Can turn' : '曲がれる', classic: en ? 'Straight only' : '直線のみ' } :
    field === 'visitIceFields' ? { false: en ? 'Regular cells' : '通常マス', true: en ? 'Ice' : '氷原' } : undefined;
  const suggested = field === 'pieceSize' && value === undefined
    ? view.api.fresh(view.spec.genre, view.board.h, view.board.w).pieceSize ?? 5 : undefined;
  const selected = String(value ?? suggested ?? (field === 'shape' ? 'new' : false));
  const auto = field === 'numbers' ? (en ? 'Automatic' : '自動') : undefined;

  function apply(next?: Parameter) {
    const values = { ...original };
    if (next === undefined) delete values[field];
    else values[field] = next;
    if (JSON.stringify(original[field]) === JSON.stringify(next)) {
      edit(saved);
      inputs.reject(false);
    } else inputs.reject(!setInputFields(session.store, view, values));
  }
  const stock = pieces && Array.isArray(value) && <PieceList pieces={value as string[]} />;
  if (!problem || preview) {
    const text = options ? options[selected] : stock || saved || auto;
    return <span data-input-field={field}>{title} {text}</span>;
  }
  if (options) return <label data-input-field={field}>{title}
    <select className="input-office" value={selected} onChange={({ target: { value: v } }) =>
      apply(field === 'pieceSize' ? Number(v) : field === 'shape' ? v : v === 'true' ? true : undefined)}>
      {Object.entries(options).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
    </select></label>;
  return <form className="kit-fields" data-input-field={field} onSubmit={e => {
    e.preventDefault();
    if (auto && !draft.trim()) return apply(undefined);
    const next = parse(field, draft);
    if (next === undefined) inputs.reject(true);
    else apply(next);
  }}>
    <label>{title}{pieces
      ? <textarea className="input-office" rows={2} value={draft} placeholder={'###\n##/.#'}
        onChange={e => edit(e.target.value)} />
      : <input className="input-office" placeholder={auto} value={draft} onChange={e => edit(e.target.value)} />}
    </label>
    <button type="submit" className="btn-office" disabled={draft === saved}>{en ? 'Apply' : '適用'}</button>
    {stock}
    {pieces && <small>{en ? 'One per line · # filled · . empty · / next row' : '1行に1ピース（# はマス、. は空白、/ は改行）'}</small>}
  </form>;
}
