import type { Point } from '../../types';
import { pencilTips } from '../../constraints/helpers/pencilMarks';

export function PencilTip({ shape, center, cellSize, color }: {
  shape: string; center: Point; cellSize: number; color: string;
}) {
  const tip = pencilTips.find(t => t.symbol === shape);
  if (!tip) return null;
  const transform = 'translate(' + center.x + ' ' + center.y + ') rotate(' + tip.angle + ') scale(' + cellSize + ')';
  return <g data-pencil-tip={tip.name} transform={transform} fill={color}>
    <path d="M0 0 L-.47 .5 H.47 Z" />
    <path d="M-.5 .5 H.5" stroke={color} strokeWidth=".055" />
  </g>;
}
