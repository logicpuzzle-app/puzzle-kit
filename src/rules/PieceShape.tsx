import { useTranslation } from 'react-i18next';
import { resizedMask, type ClueSheet } from '../constraints/helpers/clueSheets';

interface Props {
  sheet: ClueSheet;
  side: number;
  y: number;
  x: number;
  apply: (mask: boolean[][]) => void;
}

export function PieceShape({ sheet, side, y, x, apply }: Props) {
  const { t } = useTranslation();
  const { mask } = sheet;
  if (!mask) return null;
  const rows = mask.length, cols = mask[0].length;
  const inside = mask[y][x];
  const forbidden = inside && (sheet.clues.some(([r, c]) => r === y && c === x) ||
    mask.flat().filter(Boolean).length === 1);

  const dimension = (height: boolean) => {
    const change = (length: number) =>
      resizedMask(sheet, height ? length : rows, height ? cols : length, side);
    return <label>
      {t(height ? 'ruleDb.pieceRows' : 'ruleDb.pieceCols')}
      <select className="input-office" value={height ? rows : cols} onChange={e => {
        const next = change(Number(e.target.value));
        if (next) apply(next);
      }}>
        {Array.from({ length: side }, (_, i) => <option value={i + 1} key={i}
          disabled={!change(i + 1)}>{i + 1}</option>)}
      </select>
    </label>;
  };
  return <>
    <div className="rule-piece-size">
      {dimension(true)}
      {dimension(false)}
    </div>
    <button type="button" className="btn-office" disabled={forbidden} onClick={() => {
      const next = mask.map(row => [...row]);
      next[y][x] = !inside;
      apply(next);
    }}>
      {t(inside ? 'ruleDb.leavePiece' : 'ruleDb.joinPiece')}
    </button>
  </>;
}
