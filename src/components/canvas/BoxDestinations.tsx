import { boxArrivals } from '../../constraints/validators/lines';
import type { LitsContext } from '../../constraints/helpers/litsBorders';
import { resolveBoardPoint } from '../../utils/lineReferences';

type BoxProps = Pick<LitsContext, 'grid' | 'topology' | 'puzzle'> & { useTopology: boolean; color: string };

export function BoxDestinations({ grid, topology, puzzle, useTopology, color }: BoxProps) {
  const context = { grid, topology, useTopology };
  const ends = boxArrivals({ ...context, puzzle, referenceMode: useTopology ? 'topology' : 'grid' });
  if (!ends?.size) return null;
  return <g className="box-arrivals" stroke={color} fill={color} strokeWidth={grid.cellSize * .065}>
    {Array.from(ends, ([id, moved]) => {
      if (!moved) return null;
      const point = resolveBoardPoint(id, 'cell', context)?.position;
      const side = grid.cellSize * .75;
      return point && <rect key={id} data-box="end" fillOpacity={.18}
        x={point.x - side/2} y={point.y - side/2} width={side} height={side} />;
    })}
  </g>;
}
