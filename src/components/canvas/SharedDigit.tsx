import type { Point } from '../../types';

interface Props {
  value: string;
  center: Point;
  cellSize: number;
  color: string;
  hint?: boolean;
}

/** Leave a separate line for the printed clue in both answer views. */
export function SharedDigit({ center, value, cellSize, color, hint }: Props) {
  const scale = Math.min(hint ? 0.26 : 0.48, 1.12 / value.length);
  return <text data-digit-part={hint ? 'hint' : 'answer'} x={center.x - (hint ? 0.41 : 0) * cellSize}
    y={center.y + (hint ? -0.29 : 0.14) * cellSize}
    fontSize={cellSize * scale} textAnchor={hint ? 'start' : 'middle'} dominantBaseline="central"
    fontFamily="Helvetica, Verdana, Arial, sans-serif" fontWeight={hint ? 'bold' : 'normal'}
    fill={color}>{value}</text>;
}
