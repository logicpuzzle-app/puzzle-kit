import type { PuzzleElements } from '../../types';
import { resolveBoardPoint } from '../../utils/lineReferences';
import type { ResolveContext } from '../../utils/pointResolver';

// The first endpoint of a stored pair is its pillow. Keep that order
// even if the foot lies above or to the left of the pillow.
export function Futons({ answer, color, ...context }: ResolveContext & {
  answer: PuzzleElements; color?: string;
}) {
  const s = context.grid.cellSize;
  const inset = s * .41;
  return <g className="futons" pointerEvents="none">
    {Object.values(answer.lines).map(pair => {
      if (pair.from === undefined || pair.to === undefined || pair.lineTarget !== 'cell' ||
          pair.fromType && pair.fromType !== 'cell' || pair.toType && pair.toType !== 'cell') return null;
      const a = resolveBoardPoint(pair.from, 'cell', context)?.position;
      const b = resolveBoardPoint(pair.to, 'cell', context)?.position;
      if (!a || !b) return null;
      const vertical = a.x === b.x;
      const ink = color ?? pair.color;
      return <g key={pair.id} data-futon={vertical ? 'vertical' : 'horizontal'} stroke={ink} strokeWidth={s * .055}>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#edf7f3" strokeWidth={2*inset} strokeLinecap="square" />
        <rect x={Math.min(a.x,b.x) - inset} y={Math.min(a.y,b.y) - inset}
          width={Math.abs(b.x - a.x) + 2*inset} height={Math.abs(b.y - a.y) + 2*inset} rx={s*.08} fill="none" />
        <rect x={a.x - s * .24} y={a.y - s * .24} width={s * .48} height={s * .48} rx={s * .09} fill="white" />
      </g>;
    })}
  </g>;
}
