import type { GridConfig } from '../../../types';
import type { GridTopology } from '../../../utils/topology/types';
import { pairWindows, panelAt } from '../../../constraints/helpers/gridWindows';

export function WindowLines({ grid, topology, background }: { background?: boolean; grid: GridConfig; topology?: GridTopology | null }) {
  const { rows, cols, outerPadding, cellSize, marginLeft = 0, marginTop = 0 } = grid;
  const windows = pairWindows(rows, cols);
  const inner: string[] = [], frame: string[] = [];
  if (topology) {
    const active = new Set<string>();
    for (const [id, cell] of topology.cells) {
      if (!cell.index || cell.outboard) continue;
      const [r, c] = cell.index;
      if (r != null && c != null && panelAt(windows, r - marginTop, c - marginLeft) >= 0) active.add(id);
    }
    if (background) return <g className="topology-grid-background" fill={grid.backgroundColor}>
      {[...active].map(id => {
        const vertices = topology.cells.get(id)?.boundaryVertices.map(v => topology.vertices.get(v)?.position);
        if (!vertices || vertices.some(v => !v)) return null;
        return <polygon key={id} points={vertices.map(v => [v!.x, v!.y].join(',')).join(' ')} />;
      })}
    </g>;
    for (const edge of topology.edges.values()) {
      const count = edge.adjacentCells.filter(id => active.has(id)).length;
      if (!count) continue;
      const a = topology.vertices.get(edge.startVertex), b = topology.vertices.get(edge.endVertex);
      if (!a || !b) return null;
      const group = count === 1 ? frame : inner;
      group.push(`M${a.position.x} ${a.position.y} L${b.position.x} ${b.position.y}`);
    }
  } else {
    for (const { top, left, height, width } of windows) {
      const x = outerPadding + (left + marginLeft) * cellSize;
      const y = outerPadding + (top + marginTop) * cellSize;
      const right = x + width * cellSize, bottom = y + height * cellSize;
      frame.push(`M${x} ${y} H${right} V${bottom} H${x} Z`);
      for (let r = 1; r < height; r++) inner.push(`M${x} ${y + r * cellSize} H${right}`);
      for (let c = 1; c < width; c++) inner.push(`M${x + c * cellSize} ${y} V${bottom}`);
    }
  }
  if (background) return <path fill={grid.backgroundColor} d={frame.join(' ')} />;
  return <g data-pair-grid="" className={topology ? 'topology-grid-lines' : 'square-grid-lines'} fill="none" pointerEvents="none">
    {grid.showGrid && <path d={inner.join(' ')} stroke={grid.gridColor} strokeWidth={1} />}
    <path d={frame.join(' ')} stroke={grid.frameColor} strokeWidth={grid.frameStyle === 'thick' ? 4 : 2} strokeLinecap="square" />
  </g>;
}
