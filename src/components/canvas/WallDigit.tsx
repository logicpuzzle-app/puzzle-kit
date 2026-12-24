import type { Point } from '../../types';

// A digit implies shading. Drawing the two together avoids mismatched
// records when deleting, undoing or switching between editor and player.
export function WallDigit({ value, center, cellSize }: { value: string; center: Point; cellSize: number }) {
  const { x, y } = center;
  if (value === '0') return <circle data-wall-digit={value} cx={x} cy={y} r={cellSize * 0.09} fill="#303030" />;
  const side = cellSize * 0.95;
  return <g data-wall-digit={value}>
    <rect x={x - side / 2} y={y - side / 2} width={side} height={side} fill="#171717" />
    <text x={x} y={y} dominantBaseline="central" textAnchor="middle" fill="#ffffff"
      fontSize={cellSize * 0.60} fontWeight={600}>{value}</text>
  </g>;
}
