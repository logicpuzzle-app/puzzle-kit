import { useState } from 'react';
import { setInputFields, type InputView } from '../../rule-kit/shared/actions';
import type { Parameter } from '../../rule-kit/shared/profile';
import { pieceRows, vertexOption, zukeiShapes } from '../../rule-kit/shared/shapes';
import { chooseClue } from '../../rule-kit/shared/tools';
import { Figures } from './Figures';
import type { CommonInputs } from './context';

const titles: Record<string, [string, string]> = {
  brickLayout: ['偶数行のれんが', 'Bricks in even rows'],
  sharedPinsOnly: ['2部屋以上に触れる点だけにピンを置く', 'Pins must touch at least two rooms'],
  visitAllCells: ['火のマスも含めてすべてのマスを通る', 'Visit all cells, including fire'],
  outsideShading: ['黒マスをすべて輪の外に置く', 'All shaded cells outside the loop'],
  grayClues: ['ヒントのマスを灰色で表示', 'Gray clue cells'],
  linkMode: ['結び方', 'Links'], pieceCount: ['ピースの数', 'Pieces'],
  shapeBank: ['ピース', 'Pieces'], areaRange: ['最小・最大', 'Min, max'],
  pieceCounts: ['駒の数（♔ ♕ ♖ ♗ ♘）', 'Counts (♔ ♕ ♖ ♗ ♘)'],
  areas: ['面積', 'Areas'], numbers: ['使う数字', 'Numbers'],
  alphabet: ['使う文字', 'Letters'], pieceSize: ['ピースのマス数', 'Cells per piece'],
  shape: ['切り方', 'Cuts'], visitIceFields: ['すべて通る場所', 'Visit all'],
};

function parse(field: string, draft: string) {
  const text = draft.trim().normalize('NFKC');
  if (field === 'alphabet') return text.toUpperCase();
  if (field === 'areas' && !text) return [];
  if (field === 'pieceSize' || field === 'pieceCount') return /^\d+$/u.test(text) ? Number(text) : undefined;
  const parts = text.split(/[、,\s]+/u);
  if (field === 'shapeBank') return parts;
  if (parts.some(n => !/^\d+$/u.test(n))) return;
  return parts.map(Number);
}

function Piece({ rows }: { rows: string[] }) {
  const width = Math.max(...rows.map(row => row.length));
  return <svg role="img" aria-label={rows.join('/')} viewBox={`0 0 ${width} ${rows.length}`}
    width={Math.min(52, 9 * width)} height={Math.min(40, 9 * rows.length)}>
    {rows.map((row, y) => Array.from(row, (cell, x) => cell === '#' &&
      <rect key={x} x={x + 0.03} y={y + 0.03} width=".94" height=".94" />))}
  </svg>;
}

function PieceList({ pieces }: { pieces: string[] }) {
  return <span className="kit-shapes">{pieces.map((piece, i) => <Piece key={i} rows={piece.split('/')} />)}</span>;
}

type Props = { inputs: CommonInputs; view: InputView; field: string };

export function InputFields(props: Props) {
  const { inputs, view, field } = props;
  const { english: en, choice, problem, preview, erase } = inputs;
  if (field === 'brickLayout') return <BrickLayout {...props} />;
  if (field === 'shape' && view.spec.genre === 'magic-shape') return <PieceField {...props} />;
  if (field === 'figures') return <Figures inputs={inputs} view={view} />;
  if (field === 'growthArrows') {
    const title = en ? 'Growth arrow' : '成長の矢印';
    if (!problem || preview) return null;
    const active = !erase && choice.tool === 'growth';
    return <>
      <button className="btn-office" type="button" data-input-field={field} aria-pressed={active}
        onClick={() => inputs.setChoice(chooseClue(view, 'growth'))}>{title}</button>
      {active && <small>{en ? 'Drag from start to tip, or press Enter, move with arrows and press Enter again.'
        : '始点から終点までドラッグ。キー操作はEnter、矢印キー、Enterの順。'}</small>}
    </>;
  }
  if (view.spec.fields?.includes('wordBank')) {
    if (field === 'wordBank') return null;
    if (field === 'alphabet') return <WordList {...props} />;
  }
  return <SingleField {...props} />;
}

function BrickLayout({ inputs, view, field }: Props) {
  const { english: en, session, problem, preview } = inputs;
  const original = view.source.puzzle.problem.ruleParameters!.inputs!.values;
  const value = original[field];
  const title = titles[field][en ? 1 : 0];
  const offsets = en ? ['Inset at both ends', 'Shift right', 'Shift left', 'Extend at both ends']
    : ['両端を短く', '右にずらす', '左にずらす', '両端を長く'];
  if (!problem || preview)
    return <span data-input-field={field}>{title} {offsets[Number(value ?? 3)]}</span>;
  return <div className="kit-fields" data-input-field={field}>
    <label>{title}
      <select className="input-office" value={String(value ?? '')} onChange={e => {
        const next = { ...original };
        if (e.target.value === '') delete next[field];
        else next[field] = Number(e.target.value);
        inputs.reject(!setInputFields(session.store, view, next));
      }}>
        <option value="">{en ? 'Default' : '既定'} ({offsets[3]})</option>
        {offsets.map((name, i) => <option key={i} value={i}>{name}</option>)}
      </select>
    </label>
    <small>{en ? 'Cells outside the new layout are cleared. Undo restores them.'
      : '盤外になるマスの入力は消えます。「元に戻す」で復元できます。'}</small>
  </div>;
}

function WordList({ inputs, view }: Props) {
  const { english: en, problem, preview, session } = inputs;
  const original = view.source.puzzle.problem.ruleParameters!.inputs!.values;
  const saved = String(original.alphabet ?? view.api.fresh(view.spec.genre, view.board.h, view.board.w).alphabet);
  const list = Array.isArray(original.wordBank) ? original.wordBank.join(', ') : '';
  const [letters, setLetters] = useState(saved);
  const [words, setWords] = useState(list);
  const alphabet = titles.alphabet[en ? 1 : 0], bank = en ? 'Words' : '単語';
  if (!problem || preview) return <>
    <span data-input-field="alphabet">{alphabet} {saved}</span>
    {list && <span data-input-field="wordBank">{bank} {list}</span>}
  </>;
  return <form className="kit-fields" onSubmit={e => {
    e.preventDefault();
    const values = { alphabet: letters.trim().normalize('NFKC').toUpperCase(),
      wordBank: words.normalize('NFKC').toUpperCase().split(/[、,\s]+/u).filter(Boolean) };
    if (values.alphabet === saved && values.wordBank.join(', ') === list) {
      setLetters(saved);
      setWords(list);
      inputs.reject(false);
    } else if (setInputFields(session.store, view, values)) {
      inputs.setChoice({ ...chooseClue(view, 'letter'), values: [values.alphabet[0]] });
    } else inputs.reject(true);
  }}>
    <label data-input-field="alphabet">{alphabet}
      <input className="input-office" maxLength={26} value={letters} onChange={e => setLetters(e.target.value)} />
    </label>
    <label data-input-field="wordBank">{bank}
      <textarea className="input-office" rows={2} value={words} placeholder="CAT, ACT"
        onChange={e => setWords(e.target.value)} />
    </label>
    <button type="submit" className="btn-office" disabled={words === list && letters === saved}>
      {en ? 'Apply' : '適用'}</button>
  </form>;
}

function PieceField({ inputs, view, field }: Props) {
  const { english: en, problem, preview, session } = inputs;
  const title = en ? 'Piece shape' : 'ピースの見本';
  const original = view.source.puzzle.problem.ruleParameters!.inputs!.values;
  const saved = String(original[field] ?? view.api.fresh(view.spec.genre, view.board.h, view.board.w).shape);
  const [draft, edit] = useState(saved);
  const next = draft.trim().normalize('NFKC');
  const editable = problem && !preview;
  const rows = pieceRows(editable ? next : saved);
  const piece = rows && <span className="kit-shapes"><Piece rows={rows} /></span>;
  if (!editable) return <span data-input-field={field}>{title} {piece}</span>;
  return <form className="kit-fields" data-input-field={field} onSubmit={e => {
    e.preventDefault();
    if (rows && next !== saved) inputs.reject(!setInputFields(session.store, view, { ...original, [field]: next }));
  }}>
    <label>{title}
      <input className="input-office w-28" value={draft} maxLength={155} spellCheck={false}
        aria-invalid={!rows} onChange={e => edit(e.target.value)} />
    </label>
    <button type="submit" className="btn-office" disabled={!rows || next === saved}>{en ? 'Apply' : '適用'}</button>
    {piece}
    <small>{en ? '# filled, . empty, / next row' : '# は塗り、. は空白、/ で改行'}</small>
    {!rows && <span role="alert">{en ? 'Use equal rows up to 12 × 12. Connect the filled cells by their sides.'
      : '各行の長さをそろえ、12行12列以内で塗ったマスを辺でつないでください。'}</span>}
  </form>;
}

function SingleField({ inputs, view, field }: Props) {
  const { english: en, session, preview, problem } = inputs;
  const original = view.source.puzzle.problem.ruleParameters!.inputs!.values;
  const value = original[field];
  const numeric = field === 'pieceCount' || (field === 'pieceSize' && view.spec.fields?.includes('pieceCount'));
  const shape = field === 'shape' && view.spec.genre === 'zukei';
  const title = shape ? (en ? 'Shape to find' : '探す図形') : view.spec.genre === 'the-convoy' && numeric
    ? (field === 'pieceCount' ? (en ? 'Ships' : '船の数') : (en ? 'Cells per ship' : '船のマス数'))
    : view.spec.genre === 'starry-knights' && field === 'pieceCount'
      ? (en ? 'Stars per row and column' : '各行・各列の星の数')
      : titles[field][en ? 1 : 0];
  const pieces = field === 'shapeBank';
  // Five Cells and Pentominous omit the default size. Respect explicit defaults such as Tet Color's four.
  const suggested = (field === 'pieceSize' || numeric) && value === undefined
    ? view.api.fresh(view.spec.genre, view.board.h, view.board.w)[field] ?? (field === 'pieceSize' ? 5 : undefined)
    : undefined;
  const saved = Array.isArray(value) ? value.join(pieces ? '\n' : ', ') : String(value ?? suggested ?? '');
  const [draft, edit] = useState(saved);
  const options: Record<string, string> | undefined = field === 'pieceSize' && !numeric ? { '4': '4', '5': '5' } :
    field === 'linkMode' ? { '': en ? 'Normal' : '通常', magnetic: en ? 'Magnetic' : '磁石（同数禁止）',
      crossing: en ? 'Crossings allowed' : '交差あり' } :
    shape ? Object.fromEntries(Object.entries(zukeiShapes).map(([key, label]) => [key, label[en ? 1 : 0]])) :
    field === 'shape' ? { new: en ? 'Can turn' : '曲がれる', classic: en ? 'Straight only' : '直線のみ' } :
    field === 'visitIceFields' ? { false: en ? 'Regular cells' : '通常マス', true: en ? 'Ice' : '氷原' } : undefined;
  const selected = String(value ?? suggested ?? (shape ? 'square' : field === 'shape' ? 'new' : field === 'linkMode' ? '' : false));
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
  if (field === 'numbers' && view.spec.genre === 'japanese-sums') {
    const max = view.answer.layers.find(l => l.layer === 'value')!.max;
    if (!problem || preview) return <span data-input-field={field}>{title} 1–{max}</span>;
    return <label data-input-field={field}>{title}
      <select className="input-office" value={value === undefined ? '' : max}
        onChange={e => apply(e.target.value ? Array.from({ length: Number(e.target.value) }, (_, i) => i + 1) : undefined)}>
        <option value="">{auto} (1–4)</option>
        {Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>1–{i + 1}</option>)}
      </select>
    </label>;
  }
  const vertexMode = vertexOption(view.spec.genre);
  if (field === 'shape' && vertexMode) {
    const label = vertexMode === 'allow-no-centers' ?
      (en ? 'Allow an empty answer when there are no circles' : '丸がないときは線なしも可') :
      vertexMode === 'allow-empty-loop' ?
      (en ? 'Allow no lines if every region is valid' : '区画条件を満たせば線なしも可') :
      (en ? 'Visit every vertex' : '全格子点を通る');
    if (!problem || preview) return value === vertexMode ? <span data-input-field={field}>{label}</span> : null;
    return <label data-input-field={field}>
      <input type="checkbox" checked={value === vertexMode} onChange={e => apply(e.target.checked ? vertexMode : undefined)} />
      {label}
    </label>;
  }
  if (field === 'shape' && (view.spec.genre === 'la-paz' || view.spec.genre === 'balloon-box')) {
    const balloons = view.spec.genre === 'balloon-box';
    const mode = balloons ? 'separate-string' : 'liar';
    const label = balloons ? (en ? 'Join adjacent cells of the same string outside balloons' :
      '灰マスの外で同じひものマスが辺で接したら結ぶ') :
      en ? 'Clue cells may be shaded. Ignore numbers in shaded cells.' : 'ヒントのマスも黒く塗れる（黒く塗った数字は無視）';
    if (!problem || preview) return value === mode ? <span data-input-field={field}>{label}</span> : null;
    return <label data-input-field={field}>
      <input type="checkbox" checked={value === mode} onChange={e => apply(e.target.checked ? mode : undefined)} />
      {label}
    </label>;
  }
  if (field === 'sharedPinsOnly' || field === 'outsideShading' || field === 'grayClues' || field === 'visitAllCells') {
    if (!problem || preview) return value ? <span data-input-field={field}>{title}</span> : null;
    return <label data-input-field={field}>
      <input type="checkbox" checked={value === true} onChange={e => apply(e.target.checked || undefined)} />
      {title}
    </label>;
  }
  const stock = pieces && Array.isArray(value) && <PieceList pieces={value as string[]} />;
  if (!problem || preview) {
    const text = options ? options[selected] : stock || saved || auto;
    return <span data-input-field={field}>{title} {text}</span>;
  }
  if (options) return <label data-input-field={field}>{title}
    <select className="input-office" value={selected} onChange={({ target: { value: v } }) =>
      apply(field === 'pieceSize' ? Number(v) : field === 'visitIceFields' ? v === 'true' ? true : undefined : v || undefined)}>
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
      : numeric ? <input className="input-office w-20" type="number" inputMode="numeric" min={1} max={144}
        required value={draft} onChange={e => edit(e.target.value)} />
      : <input className="input-office" placeholder={auto} value={draft} onChange={e => edit(e.target.value)} />}
    </label>
    <button type="submit" className="btn-office" disabled={draft === saved}>{en ? 'Apply' : '適用'}</button>
    {stock}
    {pieces && <small>{en ? 'One per line · # filled · . empty · / next row' : '1行に1ピース（# はマス、. は空白、/ は改行）'}</small>}
  </form>;
}
