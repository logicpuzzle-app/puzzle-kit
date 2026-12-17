import type { Point, PuzzleElements } from '../../types';

type Cell = { center: Point; cellSize: number };

export function circledCells(problem: PuzzleElements) {
  return new Set(Object.values(problem.numbers).filter(n => n.position === 'center').map(n => n.cellId));
}

// The clue and the player's digit occupy different parts of the same
// cell. Keep repeated lengths visible even after a solution is applied.
export function CircleClue({ text, center: { x, y }, cellSize: s }: Cell & { text: string }) {
  const digits = text === '○' ? [] : text.split(',');
  const size = Math.min(0.32, 1.2 / digits.length);
  return <g data-circle-lengths={text}>
    <circle cx={x} cy={y + 0.15 * s} r={s * 0.27} stroke="currentColor" strokeWidth={s * 0.029} fill="none" />
    {digits.map((digit, i) => <text key={i} textAnchor="middle" dominantBaseline="central"
      fontWeight={600} fontSize={s * size} y={y - 0.284 * s}
      x={x + (i - (digits.length - 1) / 2) * 0.23 * s}>{digit}</text>)}
  </g>;
}

export function WhiteDigit({ value, circle, center: { x, y }, cellSize: s }: Cell & { value: string; circle: boolean }) {
  return <g data-white-digit={value} data-in-circle={circle}>
    {value === '0'
      ? <rect x={x - s * 0.475} y={y - s * 0.475} width={s * 0.95} height={s * 0.95} fill="#171717" />
      : <text x={x} y={y + (circle ? 0.15 : 0) * s} textAnchor="middle" dominantBaseline="central"
        fontWeight={600} fill="#1155aa" fontSize={s * (circle ? 0.42 : 0.60)}>{value}</text>}
  </g>;
}
