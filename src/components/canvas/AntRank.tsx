import type { Point } from '../../types';

/** Draw the printed start over a stroke and the destination over its end.
 * A blank circle is a printed unnumbered ant. Its final rank stays editable. */
export function AntRank({ point, size, text, color, start = false }: {
  point: Point; size: number; text: string; color: string; start?: boolean;
}) {
  const { x, y } = point;
  return <g data-ant={start ? 'start' : 'end'} data-rank={text} pointerEvents="none">
    <circle cx={x} cy={y} r={size * (start ? .37 : .31)} strokeWidth={size * .035}
      stroke={start ? '#171717' : color} fill="white" />
    {(!start || text !== '?') && <text x={x} y={y} textAnchor="middle" dominantBaseline="central"
      fontWeight="bold" fontSize={size * Math.min(start ? .53 : .47, .86 / text.length)}
      fill={color}>{text}</text>}
  </g>;
}
