import { centerStrokes, gridGeometry, paths } from './geometry';
import { sideKey, type Board, type Layer, type Point, type Segment } from './import';
import type { Settings, fonts } from './settings';
import { digitStyle, fullWidthAdvance } from './digits';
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

export { paths } from './geometry';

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
    const length = Math.min(s.dash, period * 0.95);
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
      subgroups,
      k: s.gridK,
      points: [pos(a), pos(b)],
      width: s.grid,
      dash: pattern,
    });
  }
  const scale = { cell, margin, origin: [left, top] as Point };
  function drawGrid() {
    const { lines, frames } = gridGeometry(board, outside ? s.frame / 2 : undefined);
    for (const [x, y, right, down] of lines) {
      for (let i = 0; i < right; i++) gridLine([x + i, y], [x + i + 1, y]);
      for (let i = 0; i < down; i++) gridLine([x, y + i], [x, y + i + 1]);
    }
    for (const frame of frames) {
      const boundary = frame.map(([x, y]) => pos([x, y]));
      if (outside) {
        // The inner stroke uses the grid pen but belongs to the frame.
        // Keep both strokes together so hiding the frame removes its entire rim.
        problem.push({
          type: 'path',
          role: 'frame',
          width: s.grid,
          k: s.gridK,
          closed: true,
          points: boundary,
        });
      }
      problem.push({
        type: 'path',
        role: 'frame',
        join: 'miter',
        width: s.gridFrame ? s.grid : s.frame,
        k: s.gridFrame ? s.gridK : s.frameK,
        dash: s.gridFrame ? dash : undefined,
        closed: true,
        points: outside
          ? boundary.map(([x, y], i): Point => [x + frame[i][2], y + frame[i][3]])
          : boundary,
      });
    }
  }
  const problemCircles = new Map<string, Point>();
  const problemText = new Set<Point>();
  const compass: [Point, number, number][] = [];
  let problemOnTop = false;

  function paint(layer: Layer, items: Item[], answer: boolean) {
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
        else edge.push(m.points);
        return;
      }
      const [x, y] = pos(m.at);
      if (m.kind === 'symbol' || m.kind === 'specialNumber') {
        const shapes = symbolItems(m, [x, y], cell, s);
        if (m.kind === 'symbol') circles.push(...shapes);
        else {
          if (m.layout === 'arrow') {
            const strokes = ['arrows', 'arrow' + arrow++];
            for (const shape of shapes) shape.subgroups = shape.type === 'text' ? ['digits'] : strokes;
          }
          labels.push(...shapes);
          if (!answer && m.layout === 'compass') {
            const digit = shapes[0];
            if (digit.type === 'text') {
              const half = (digit.size * (m.value.length > 1 ? 1.45 : 1) + (digit.outline ?? 0)) / 2;
              compass.push([m.at, m.direction ?? 0, Math.min((0.5 - compassOffset - 0.005) * cell, half)]);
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
        if (!answer) problemCircles.set(String(m.at), m.at);
      } else if ('text' in m) {
        const corner = m.kind === 'label' ? (m.corner ?? 3) : undefined;
        const radius = radii.get(m.at);
        const digits = /^\d+$/.test(m.text);
        let size =
          corner === undefined ? s.clueSize : m.white ? Math.min(s.labelSize, 0.32 * cell) : s.labelSize;
        if (corner === undefined && digits) {
          const advance = s.fullWidthDigits && m.text.length > 1 ? fullWidthAdvance : 0.63;
          const width = advance * m.text.length;
          if (m.text.length > 1) size = Math.min(size, (0.88 * cell) / width);
          if (radius) size = Math.min(size, (radius * cell * 1.68) / Math.hypot(0.74, width));
        }
        // The full-width glyph has roughly 0.2 em of side bearing.
        const shift = cell / 2 - s.inset * pt;
        const cornerShift = shift + (digits && s.fullWidthDigits ? 0.2 * size : 0);
        const style = digitStyle(
          m.text,
          size,
          s,
          radius ? 'circle' : corner !== undefined && m.white ? 'corner' : 'normal',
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
          font: corner === undefined ? s.clueFont : s.labelFont,
          k: m.white ? 0 : corner === undefined ? s.clueK : s.labelK,
          anchor: corner === undefined ? 'middle' : corner % 2 ? 'end' : 'start',
          x: corner === undefined ? x : x + (corner % 2 ? cornerShift : -cornerShift),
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
    for (const [role, lines] of [
      ['edge', edge],
      ['center', center],
    ] as const) {
      const trim = role === 'edge' && !answer && !s.gridFrame;
      const joined = paths(lines, s.joinLines, trim ? board : undefined);
      const centers = joined.length && answer && role === 'center' && (compass.length || problemCircles.size)
        ? centerStrokes(joined, scale, problemCircles.values(), compass, compassOffset)
        : undefined;
      if (centers?.overlap) problemOnTop = true;
      for (const [i, path] of joined.entries()) {
        const stroke = centers?.strokes[i] ?? { points: path.map(pos), moves: undefined, broken: false };
        const closed = path[0] === path.at(-1) && !stroke.broken;
        if (closed) stroke.points.pop();
        items.push({
          type: 'path',
          role,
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
