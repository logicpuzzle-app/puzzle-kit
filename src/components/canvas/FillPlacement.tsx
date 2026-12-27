import { StarSymbol, TriangleSymbol } from './symbols/BasicSymbols';
import type { FillClue } from '../../constraints/types';

export function FillPlacement({ clue, center, size, color }: {
  clue: FillClue; center: { x: number; y: number }; size: number; color?: string;
}) {
  const { x, y } = center;
  if (clue === 'growth') return <rect data-placement={clue} x={x - size * .27} y={y - size * .27}
    width={size * .54} height={size * .54} fill={color ?? '#147047'} />;
  if (clue === 'water') return <rect data-placement={clue} x={x - size / 2} y={y - size / 2}
    width={size} height={size} fill={color ?? '#64b5ed'} fillOpacity={color ? 0.65 : 0.92} />;
  const ink = color ?? (clue === 'stars' ? '#171717' : '#a64410');
  const Mark = clue === 'stars' ? StarSymbol : TriangleSymbol;
  return <g data-placement={clue}>
    <Mark x={x} y={y} size={size} color={ink} fillColor={ink} rotation={0} />
  </g>;
}
