import type { LineElement, Point } from '../../types';
import { resolveLinePoints } from '../../utils/lineReferences';
import { getLineRenderParams, getStrokeDasharray } from '../../utils/lineRender';
import type { ResolveContext } from '../../utils/pointResolver';

/** Read-only solver and trial overlays share the editor's reference resolution. */
export function OverlayLine({ line, context, color = line.color }: {
  line: LineElement; context: ResolveContext; color?: string;
}) {
  let from: Point, to: Point;
  if (line.isFree) {
    const { fromX, fromY, toX, toY } = line;
    if (fromX === undefined || fromY === undefined || toX === undefined || toY === undefined) return null;
    from = { x: fromX, y: fromY };
    to = { x: toX, y: toY };
  } else {
    const points = resolveLinePoints(line, context);
    if (!points) return null;
    [from, to] = [points[0].position, points[1].position];
  }
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || !length) return null;
  const double = line.style === 'double';
  const { strokeWidth, doubleGap } = getLineRenderParams(line.thickness, double);
  return <>{(double ? [-doubleGap/2, doubleGap/2] : [0]).map(d => {
    const x = -dy * d / length, y = dx * d / length;
    return <line key={d} x1={from.x+x} y1={from.y+y} x2={to.x+x} y2={to.y+y}
      stroke={color} strokeWidth={strokeWidth} strokeDasharray={getStrokeDasharray(line.style)} strokeLinecap="round" />;
  })}</>;
}
