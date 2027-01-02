import { gridSides, sideKey, type Board, type Layer, type Point, type Segment } from './import';
import type { Settings, fonts } from './settings';
import { digitStyle } from './digits';
import { compassOffset, symbolItems } from './symbols';

export const pt = 72 / 25.4;
export type Item = { role: string; k: number; mark?: number; subgroups?: string[] } & (
  | { type: 'circle'; x: number; y: number; radius: number; outline: number; transparent: boolean }
  | { type: 'fill'; x: number; y: number; side: number }
  | {
      type: 'path';
      points: Point[];
      width: number;
      join?: 'miter' | 'round';
      roundCap?: boolean;
      moves?: Set<number>;
      dash?: number[];
      opacity?: number;
      closed?: boolean;
      filled?: boolean;
    }
  | {
      type: 'text';
      x: number;
      y: number;
      font: keyof typeof fonts;
      size: number;
      anchor: 'middle' | 'end' | 'start';
      text: string;
      outline?: number;
      spacing?: number;
      scaleX?: number;
    }
);
export interface Drawing {
  problemOnTop: boolean;
  pdfGrouping: Settings['pdfGrouping'];
  width: number;
  height: number;
  layers: { name: 'problem' | 'solution'; items: Item[] }[];
}

// Keep each hint in the problem exactly once. When a fill or line crosses a
// clue, paint the answer first so a circle can mask it with its own fill.
export function paintOrder(drawing: Drawing) {
  return drawing.problemOnTop ? [...drawing.layers].reverse() : drawing.layers;
}

// Shared by SVG groups and nested PDF forms. Map order preserves paint order
// (fills before grid, symbols before text). A path ends at a leaf of the tree.
export interface ItemGroup {
  groups: Map<string, ItemGroup>;
  items: Item[];
}

export function groupItems(items: Item[]): ItemGroup {
  const root: ItemGroup = { groups: new Map(), items: [] };
  for (const item of items) {
    let node = root;
    for (const key of [item.role, ...(item.subgroups ?? [])]) {
      if (!node.groups.has(key)) node.groups.set(key, { groups: new Map(), items: [] });
      node = node.groups.get(key)!;
    }
    node.items.push(item);
  }
  return root;
}

// The import table interns each endpoint. Walk through degree-two points only:
// at a branch each arm must remain independently editable.
export function paths(segments: Segment[]) {
  const neighbors = new Map<Point, Segment[]>();
  for (const segment of segments)
    for (const p of segment) {
      if (!neighbors.has(p)) neighbors.set(p, []);
      neighbors.get(p)!.push(segment);
    }
  const remaining = new Set(segments);
  const result: Point[][] = [];
  function walk(start: Point, edge: Segment) {
    const path = [start];
    let current = start;
    while (remaining.delete(edge)) {
      current = current === edge[0] ? edge[1] : edge[0];
      path.push(current);
      const next = neighbors.get(current)!;
      if (next.length !== 2) break;
      edge = next[0] === edge ? next[1] : next[0];
    }
    if (path.length > 1) result.push(path);
  }
  for (const [p, edges] of neighbors) if (edges.length !== 2) for (const edge of edges) walk(p, edge);
  for (const edge of remaining) walk(edge[0], edge);
  return result;
}

// Follow directed sides with the playable cell on the right. At a corner
// shared by two diagonal cells, turn left around the empty quadrant.
function perimeterLoops(sides: Segment[]): Point[][] {
  const outgoing = new Map<Point, Segment[]>();
  for (const side of sides) {
    if (!outgoing.has(side[0])) outgoing.set(side[0], []);
    outgoing.get(side[0])!.push(side);
  }
  const loops: Point[][] = [];
  const remaining = new Set(sides);
  for (const first of remaining) {
    let edge = first;
    const loop: Point[] = [];
    while (remaining.delete(edge)) {
      const [a, b] = edge;
      loop.push(a);
      const candidates = outgoing.get(b)!;
      edge =
        candidates.length === 1
          ? candidates[0]
          : candidates.find(([, c]) => c[0] - b[0] === b[1] - a[1] && c[1] - b[1] === a[0] - b[0])!;
    }
    loops.push(loop);
  }
  return loops;
}

// The board uses screen coordinates. On a clockwise perimeter a left
// normal points out of the grid, including at re-entrant corners and holes.
function offsetFrame(points: Point[], distance: number): Point[] {
  return points.map(([x, y], i) => {
    const prev = points[(i + points.length - 1) % points.length];
    const next = points[(i + 1) % points.length];
    return [x + Math.sign(next[1] - prev[1]) * distance, y - Math.sign(next[0] - prev[0]) * distance];
  });
}

export function draw(board: Board, s: Settings, includeSolution: boolean): Drawing {
  const cell = s.cell * pt;
  const outside = !s.gridFrame;
  const margin = Math.max(
    s.margin * pt,
    outside ? s.frame : 0,
    Math.max(s.grid, s.edge, s.border, s.center) / 2,
  );
  // Use a common canvas for both editions, including outside clues.
  let left = 0,
    top = 0,
    right = board.cols,
    bottom = board.rows;
  for (const layer of [board.problem, board.solution])
    for (const mark of layer.marks) {
      for (const [x, y] of 'points' in mark ? mark.points : [mark.at]) {
        const r =
          mark.kind === 'circle' ? mark.radius : mark.kind === 'symbol' && mark.name === 'piece' ? 0.225 : 0;
        left = Math.min(left, Math.floor(x - r));
        top = Math.min(top, Math.floor(y - r));
        right = Math.max(right, Math.ceil(x + r));
        bottom = Math.max(bottom, Math.ceil(y + r));
      }
    }
  const pos = ([x, y]: Point): Point => [margin + (x - left) * cell, margin + (y - top) * cell];
  const width = (right - left) * cell + 2 * margin,
    height = (bottom - top) * cell + 2 * margin;
  const problem: Item[] = [],
    solution: Item[] = [];
  const layers: Drawing['layers'] = [{ name: 'problem', items: problem }];
  let dash: number[] | undefined;
  if (s.dashed) {
    const periods = Math.max(1, Math.round(cell / (s.dash + s.gap)));
    const period = cell / periods;
    // At grid intersections both round caps count towards the visible dash.
    // Keep a positive path even when the requested dash is narrower than the pen.
    const length = Math.max(0.001, Math.min(s.dash, period * 0.95) - s.grid);
    dash = s.align ? [length, period - length, length / 2] : [s.dash, s.gap, 0];
  }
  function gridLine(a: Point, b: Point) {
    if (board.erased?.size && board.erased.has(sideKey(a, b))) return;
    const horizontal = a[1] === b[1];
    const subgroups = horizontal ? ['row', 'r' + (a[1] - 1)] : ['column', 'c' + (a[0] - 1)];
    // Continue an unaligned dash pattern across separately editable segments.
    const start = horizontal ? a[0] : a[1];
    const pattern = dash && !s.align ? [s.dash, s.gap, (start * cell) % (s.dash + s.gap)] : dash;
    problem.push({
      type: 'path',
      role: 'grid',
      roundCap: true,
      subgroups,
      k: s.gridK,
      points: [pos(a), pos(b)],
      width: s.grid,
      dash: pattern,
    });
  }
  const { rows, cols, missing } = board;
  const active = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < cols && y < rows && !missing?.has(y * cols + x);

  // A problem line along the perimeter is already painted by the frame.
  // Keep only the other spans, so no centred stroke intrudes into the cell.
  function addBorder(lines: Segment[], segment: Segment) {
    let start = segment[0];
    for (const [a, b] of gridSides(segment)) {
      const x = Math.min(a[0], b[0]),
        y = Math.min(a[1], b[1]);
      const adjacent = a[0] === b[0] ? active(x - 1, y) : active(x, y - 1);
      if (active(x, y) === adjacent) continue;
      if (start !== a) lines.push([start, a]);
      start = b;
    }
    if (start !== segment[1]) lines.push([start, segment[1]]);
  }
  function drawGrid() {
    const frame = (points: Point[]) => {
      const boundary = points.map(pos);
      if (outside) {
        // The inner stroke uses the grid pen but belongs to the frame.
        // Keep both strokes together so hiding the frame removes its entire rim.
        problem.push({
          type: 'path',
          role: 'frame',
          roundCap: true,
          width: s.grid,
          k: s.gridK,
          closed: true,
          points: boundary,
        });
      }
      problem.push({
        type: 'path',
        role: 'frame',
        roundCap: true,
        join: 'miter',
        width: s.gridFrame ? s.grid : s.frame,
        k: s.gridFrame ? s.gridK : s.frameK,
        dash: s.gridFrame ? dash : undefined,
        closed: true,
        points: outside ? offsetFrame(boundary, s.frame / 2) : boundary,
      });
    };
    if (!missing?.size) {
      for (let y = 1; y < rows; y++) for (let x = 0; x < cols; x++) gridLine([x, y], [x + 1, y]);
      for (let x = 1; x < cols; x++) for (let y = 0; y < rows; y++) gridLine([x, y], [x, y + 1]);
      frame([
        [0, 0],
        [cols, 0],
        [cols, rows],
        [0, rows],
      ]);
      return;
    }
    // Each edge touching exactly one playable cell belongs to the perimeter.
    const corners = Array.from({ length: rows + 1 }, (_, y) =>
      Array.from({ length: cols + 1 }, (_, x): Point => [x, y]),
    );
    const boundary: Segment[] = [];
    function side(a: Point, b: Point, inside: boolean, adjacent: boolean) {
      if (inside && adjacent) gridLine(a, b);
      else if (inside !== adjacent) {
        const reverse = a[0] === b[0] ? inside : adjacent;
        boundary.push(reverse ? [b, a] : [a, b]);
      }
    }
    for (let y = 0; y <= rows; y++)
      for (let x = 0; x <= cols; x++) {
        const a = corners[y][x],
          inside = active(x, y);
        if (x < cols) side(a, corners[y][x + 1], inside, active(x, y - 1));
        if (y < rows) side(a, corners[y + 1][x], inside, active(x - 1, y));
      }
    for (const loop of perimeterLoops(boundary)) frame(loop);
  }
  const problemCircles = new Set<string>();
  const problemText = new Set<Point>();
  const compass = new Map<string, Map<number, number>>();
  let problemOnTop = false;

  // Leave a gap in the answer stroke where it crosses a compass digit.
  // Each gap is a move in the same editable path, with no white rectangles.
  function centerPath(path: Point[]) {
    const points: Point[] = [pos(path[0])];
    const moves = new Set<number>();
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      // Free lines can cross several cells. Look up intermediate positions
      // by coordinates because only the original endpoints are interned.
      for (const [u, v] of gridSides([a, b])) {
        if (problemCircles.has(String(u)) || problemCircles.has(String(v))) problemOnTop = true;
        if (!compass.size) continue;
        const [x, y] = pos(u);
        const dx = v[0] - u[0],
          dy = v[1] - u[1];
        const direction = dx ? (dx > 0 ? 1 : 2) : dy > 0 ? 3 : 0;
        const gap = (d: number, half?: number) => {
          if (!half) return;
          const along = (distance: number): Point => [x + dx * distance, y + dy * distance];
          points.push(along(d - half));
          moves.add(points.length);
          points.push(along(d + half));
        };
        gap(compassOffset * cell, compass.get(String(u))?.get(direction));
        gap((1 - compassOffset) * cell, compass.get(String(v))?.get(3 - direction));
      }
      points.push(pos(b));
    }
    // Start a broken loop after its first gap, so the original start keeps
    // its join even when that vertex is a right angle.
    if (moves.size && path[0] === path.at(-1)) {
      const start = moves.values().next().value!;
      return {
        points: points.slice(start).concat(points.slice(1, start)),
        moves: new Set([...moves].slice(1).map((i) => i - start)),
        broken: true,
      };
    }
    return { points, moves, broken: moves.size > 0 };
  }
  function paint(layer: Layer, items: Item[], answer: boolean) {
    const textStyle = answer
      ? { size: s.solutionSize, font: s.solutionFont, k: s.solutionK }
      : { size: s.clueSize, font: s.clueFont, k: s.clueK };
    const edge: Segment[] = [],
      center: Segment[] = [];
    const circles: Item[] = [],
      labels: Item[] = [];
    const radii = new Map<Point, number>();
    for (const m of layer.marks) if (m.kind === 'circle') radii.set(m.at, m.radius);
    let arrow = 0;
    layer.marks.forEach((m, mark) => {
      if ('points' in m) {
        if (m.kind === 'center') center.push(m.points);
        else if (answer || s.gridFrame) edge.push(m.points);
        else addBorder(edge, m.points);
        return;
      }
      const [x, y] = pos(m.at);
      if (m.kind === 'symbol' || m.kind === 'specialNumber' || m.kind === 'arrow') {
        const shapes = symbolItems(m, [x, y], cell, s, textStyle);
        if (m.kind === 'symbol') circles.push(...shapes);
        else {
          if (m.kind === 'arrow') {
            const strokes = ['arrows', 'arrow' + arrow++];
            for (const shape of shapes) shape.subgroups = shape.type === 'text' ? ['digits'] : strokes;
            if (!answer) problemText.add(m.at);
          }
          labels.push(...shapes);
          if (!answer && m.kind === 'specialNumber' && m.layout === 'compass') {
            const digit = shapes[0];
            if (digit.type === 'text') {
              if (!compass.has(String(m.at))) compass.set(String(m.at), new Map());
              // The round cap extends half a line width past the path endpoint.
              const half = (digit.size + (digit.outline ?? 0) + s.center) / 2;
              compass
                .get(String(m.at))!
                .set(m.direction ?? 0, Math.min((0.5 - compassOffset - 0.005) * cell, half));
            }
          }
        }
      } else if (m.kind === 'circle') {
        const k = [2, 12].includes(m.style) ? 100 : [3, 5, 9].includes(m.style) ? s.writeInK : 0;
        const outline = [2, 3, 12].includes(m.style) ? 0 : [8, 9].includes(m.style) ? 1.2 : 0.6;
        const circle: Item = {
          type: 'circle',
          role: 'circles',
          x,
          y,
          k,
          radius: m.radius * cell,
          outline,
          transparent: m.style === 13,
        };
        circles.push(circle);
        if (!answer) problemCircles.add(String(m.at));
      } else if ('text' in m) {
        const corner = m.kind === 'label' ? (m.corner ?? 3) : undefined;
        const radius = radii.get(m.at);
        const digits = /^\d+$/.test(m.text);
        let size =
          corner === undefined ? textStyle.size : m.white ? Math.min(s.labelSize, 0.32 * cell) : s.labelSize;
        if (corner === undefined && digits && radius) {
          // Use the same height as a single digit, even for a longer clue.
          size = Math.min(size, (radius * cell * 1.68) / Math.hypot(0.74, 0.63));
        }
        // The full-width glyph has roughly 0.2 em of side bearing.
        const shift = cell / 2 - s.inset * pt;
        const cornerShift = shift + (digits && s.fullWidthDigits ? 0.2 * size : 0);
        const { offset = 0, ...style } = digitStyle(
          m.text,
          size,
          s,
          radius ? 'circle' : corner !== undefined && m.white ? 'corner' : 'normal',
          corner === undefined ? cell * (radius ? 1.65 * radius : 0.88) : undefined,
        );
        const baseline = digits && s.fullWidthDigits ? 0.4 : 0.36;
        const label: Item = {
          type: 'text',
          role:
            corner === undefined
              ? digits
                ? 'clue'
                : 'letters'
              : m.white && digits
                ? 'corner-digits'
                : 'label',
          mark,
          ...style,
          size,
          font: corner === undefined ? textStyle.font : s.labelFont,
          k: m.white ? 0 : corner === undefined ? textStyle.k : s.labelK,
          anchor: corner === undefined ? 'middle' : corner % 2 ? 'end' : 'start',
          x: corner === undefined ? x + offset : x + (corner % 2 ? cornerShift : -cornerShift),
          y:
            corner === undefined
              ? y + size * baseline
              : y + (corner < 2 ? -shift + size * 0.8 : shift - size * 0.1),
        };
        labels.push(label);
        if (!answer) problemText.add(m.at);
      } else {
        const k = answer ? s.shadeK : m.kind === 'writeIn' ? s.writeInK : s.problemK;
        const side = answer ? cell - s.grid : cell;
        items.push({ type: 'fill', role: m.kind, k, x: x - side / 2, y: y - side / 2, side, mark });
        if (answer && (problemCircles.has(String(m.at)) || problemText.has(m.at))) problemOnTop = true;
      }
    });
    if (!answer) drawGrid();
    else if (center.some(([a, b]) => problemCircles.has(String(a)) || problemCircles.has(String(b))))
      problemOnTop = true;
    for (const [role, lines] of [
      ['edge', edge],
      ['center', center],
    ] as const) {
      for (const path of s.joinLines ? paths(lines) : lines.map((line) => [...line])) {
        const stroke =
          answer && role === 'center' && (compass.size || problemCircles.size)
            ? centerPath(path)
            : { points: path.map(pos), moves: undefined, broken: false };
        const closed = path[0] === path.at(-1) && !stroke.broken;
        if (closed) stroke.points.pop();
        items.push({
          type: 'path',
          role,
          roundCap: true,
          closed,
          points: stroke.points,
          moves: stroke.moves,
          width: answer ? s[role] : s.border,
          k: answer ? s[role === 'edge' ? 'edgeK' : 'centerK'] : s.borderK,
          opacity: answer && role === 'center' ? s.opacity : 100,
        });
      }
    }
    items.push(...circles, ...labels);
  }
  paint(board.problem, problem, false);
  if (includeSolution && board.solution.marks.length) {
    paint(board.solution, solution, true);
    layers.push({ name: 'solution', items: solution });
  }
  return { width, height, layers, problemOnTop, pdfGrouping: s.pdfGrouping };
}
