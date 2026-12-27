import type { Area } from './cellArea';

export function CellPaint({ area, size, ...paint }: {
  area: Area; size: number; fill: string; stroke?: string; opacity?: number; fillOpacity?: number;
}) {
  if (area.polygon) return <polygon points={area.polygon.map(p => p.x + ',' + p.y).join(' ')} {...paint} />;
  return <rect x={area.center.x - size/2} y={area.center.y - size/2} width={size} height={size} {...paint} />;
}
