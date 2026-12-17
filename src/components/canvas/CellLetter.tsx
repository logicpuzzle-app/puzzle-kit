import type { Point } from '../../types';
import type { LetterSide } from '../../constraints/helpers/cellLetters';

interface Props {
  side: LetterSide;
  value: string;
  center: Point;
  cellSize: number;
  given?: boolean;
}

// Zero marks the opposite color to a letter. A question mark fixes only
// the color. The solver and the player use the same representation.
export function CellLetter({ side, value, center: { x, y }, cellSize, given }: Props) {
  const black = (side === 'black') === (value !== '0');
  const size = cellSize * 0.95;
  return <g data-wall-letter={given ? undefined : value} data-cell-glyph={given ? value : undefined}
    data-letter-background={black ? 'black' : 'white'}>
    {black && <rect x={x - size / 2} y={y - size / 2} width={size} height={size} fill="#171717" />}
    {!black && value === '0' && <circle cx={x} cy={y} r={cellSize * 0.09} fill="#303030" />}
    {value !== '0' && <text x={x} y={y} dominantBaseline="central" textAnchor="middle"
      fill={given ? '#ffe08a' : black ? '#ffffff' : '#1155aa'} fontSize={cellSize * 0.60}
      fontWeight={given ? 800 : 600}>{value}</text>}
  </g>;
}
