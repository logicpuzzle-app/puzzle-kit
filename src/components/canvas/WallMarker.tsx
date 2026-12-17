import type { BoardCount } from '../../constraints/helpers/boardCounts';
import { lineMarker } from '../../constraints/helpers/wallColors';
import type { Point } from '../../types';
import { renderSymbol } from './symbols/renderSymbol';

interface Props {
  count: BoardCount;
  center: Point;
  cellSize: number;
  shape: string;
}

/** Render the single stored symbol as its shade and optional mark.
 * Use the same geometry for an answer and for the solver overlay. */
export function WallMarker({ count, center, cellSize, shape }: Props) {
  const marker = lineMarker(count);
  if (!marker) return null;
  const { x, y } = center;
  const [white, plain, marked] = marker.symbols;
  if (shape === white) return <g data-wall-marker="white">
    {renderSymbol('cross', { x, y, rotation: 0, color: '#333333', size: cellSize * 0.46 })}
  </g>;
  if (shape !== plain && shape !== marked) return null;
  const side = cellSize * 0.95;
  return <g data-wall-marker={shape === plain ? 'wall' : marker.kind}>
    <rect x={x - side / 2} y={y - side / 2} width={side} height={side} fill="#171717" />
    {shape === marked && (marker.kind === 'star'
      ? renderSymbol('star-filled', { x, y, rotation: 0, color: '#ffffff', size: cellSize * 0.68 })
      : <text x={x} y={y} fill="#ffffff" fontWeight={650} fontSize={cellSize * 0.60}
          textAnchor="middle" dominantBaseline="central">H</text>)}
  </g>;
}
