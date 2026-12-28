import { ExportError, type ExportErrorKey } from './errors';
import { readPenpaPayload } from '../utils/penpaCompat';
import { PenpaColors, SurfaceColorPalette } from '../constants/colors';
import { BATTLESHIP_SYMBOLS } from '../utils/battleshipSymbols';

export type Point = [number, number];
// Penpa+ stores compass positions in up, right, left, down order.
export const directions: Point[] = [
  [0, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
];
// Penpa+ arrow symbols are numbered clockwise from the left, starting at 1.
const arrowGlyphs = '←↖↑↗→↘↓↙';
const diagonal = Math.SQRT1_2;
const arrowVectors: Point[] = [
  [-1, 0], [-diagonal, -diagonal], [0, -1], [diagonal, -diagonal],
  [1, 0], [diagonal, diagonal], [0, 1], [-diagonal, diagonal],
];
type SymbolName = (typeof BATTLESHIP_SYMBOLS)[number] | 'star' | 'piece' | 'compass' | 'kakuro' | 'triangle';
export type Segment = [Point, Point];
export type Mark =
  | { kind: 'arrow'; at: Point; vector: Point; value?: string; white?: boolean }
  | { kind: 'symbol'; at: Point; name: SymbolName; direction?: number }
  | {
      kind: 'specialNumber';
      at: Point;
      layout: 'compass' | 'tapa';
      value: string;
      direction?: number;
    }
  | { kind: 'circle'; at: Point; radius: number; style: number }
  | { kind: 'shade' | 'writeIn'; at: Point }
  | { kind: 'clue' | 'label'; at: Point; text: string; white?: boolean; corner?: number }
  | { kind: 'edge' | 'center'; points: Segment };
export interface Layer {
  marks: Mark[];
  issues: { name: string; count: number }[];
}
export interface Board {
  cols: number;
  rows: number;
  missing?: Set<number>;
  erased?: Set<string>;
  problem: Layer;
  solution: Layer;
}
type RecordData = Record<string, unknown>;
function requireData(ok: unknown, message: ExportErrorKey = 'print.error.incomplete'): asserts ok {
  if (!ok) throw new ExportError(message);
}
function record(value: unknown): RecordData {
  requireData(value && typeof value === 'object' && !Array.isArray(value));
  return value as RecordData;
}

// Twice the midpoint identifies a unit grid side in either direction.
export function sideKey([x, y]: Point, [u, v]: Point) {
  return x + u + ',' + (y + v);
}

// A free edge can straddle the rim of a cut-out and an internal divider.
export function* gridSides([a, b]: Segment): Generator<Segment> {
  const dx = Math.sign(b[0] - a[0]),
    dy = Math.sign(b[1] - a[1]);
  if (dx && dy) return;
  const length = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
  let start = a;
  for (let i = 1; i <= length; i++) {
    const end: Point = i === length ? b : [a[0] + i * dx, a[1] + i * dy];
    yield [start, end];
    start = end;
  }
}

// Penpa+ "枠消" stores erased sides, unlike a board edit which removes cells.
// Only regions connected through erased sides to the exterior are cut-outs.
function traceCutouts(cols: number, rows: number, missing: Set<number>, erased: Set<string>) {
  const pending: Point[] = [];
  for (let x = 0; x < cols; x++) pending.push([x, -1], [x, rows]);
  for (let y = 0; y < rows; y++) pending.push([-1, y], [cols, y]);
  for (const i of missing) pending.push([i % cols, Math.floor(i / cols)]);
  while (pending.length) {
    const [x, y] = pending.pop()!;
    for (const [dx, dy] of directions) {
      const u = x + dx,
        v = y + dy;
      if (u < 0 || v < 0 || u >= cols || v >= rows || missing.has(v * cols + u)) continue;
      // Midpoint between adjacent cell centres, in half-cell units.
      if (!erased.has(x + u + 1 + ',' + (y + v + 1))) continue;
      missing.add(v * cols + u);
      pending.push([u, v]);
    }
  }
  requireData(missing.size < cols * rows, 'print.error.empty');
}

function unpack(input: string) {
  let text;
  try {
    if (input.length <= 1_000_000) text = readPenpaPayload(input.trim(), 4_000_000);
  } catch {
    /* report only a safe, user-facing message */
  }
  requireData(text, 'print.error.url');
  if (text.startsWith('{')) return { raw: record(JSON.parse(text)), legacyJson: true };
  const [header, space, , question, answer, centers] = text.split(/\r?\n/);
  requireData(question && answer !== undefined);
  const [gridtype, nx, ny, , angle, horizontal, vertical] = header.split(',');
  return {
    raw: {
      gridtype,
      nx: Number(nx),
      ny: Number(ny),
      theta: Number(angle),
      reflect: [Number(horizontal), Number(vertical)],
      space: JSON.parse(space),
      pu_q: JSON.parse(question),
      pu_a: answer ? JSON.parse(answer) : {},
      centerlist: centers ? JSON.parse(centers) : undefined,
    } as RecordData,
    legacyJson: false,
  };
}

export function importBoard(input: string): Board {
  try {
    return parseBoard(input);
  } catch (error) {
    if (error instanceof SyntaxError) throw new ExportError('print.error.decode');
    throw error;
  }
}

function parseBoard(input: string): Board {
  const { raw, legacyJson } = unpack(input);
  const width = Number(raw.nx),
    height = Number(raw.ny);
  requireData(raw.gridtype === 'square' || raw.gridtype === 'sudoku', 'print.error.grid');
  requireData(
    [width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 100),
    'print.error.dimensions',
  );
  requireData(
    !Number(raw.theta) && (!raw.reflect || (Array.isArray(raw.reflect) && raw.reflect.every((n) => n === 1))),
    'print.error.transform',
  );
  const space = raw.space ?? [0, 0, 0, 0];
  requireData(
    Array.isArray(space) && space.length === 4 && space.every((n) => Number.isInteger(n) && n >= 0),
  );
  const [top, bottom, left, right] = space;
  const cols = width - left - right,
    rows = height - top - bottom;
  requireData(cols > 0 && rows > 0);

  // Penpa+ square point tables have two padding rows/columns on all sides.
  // Positions here are local to this import; no Puzzle Kit ID is constructed.
  const stride = width + 4,
    count = stride * (height + 4);
  const cells = new Map<number, Point>(),
    vertices = new Map<number, Point>();
  const playable = new Set<number>();
  for (let y = -top - 1; y <= rows + bottom; y++) {
    for (let x = -left - 1; x <= cols + right; x++) {
      const slot = (y + top + 2) * stride + x + left + 2;
      cells.set(slot, [x + 0.5, y + 0.5]);
      if (x >= 0 && x < cols && y >= 0 && y < rows) playable.add(slot);
      // Puzzle Kit's JSON exporter numbers corners differently from native Penpa+.
      if (!legacyJson || (x >= 0 && x <= cols && y >= 0 && y <= rows))
        vertices.set(legacyJson ? slot : count + slot - stride - 1, [x, y]);
    }
  }
  const missing = new Set<number>();
  if (!legacyJson && raw.centerlist !== undefined) {
    requireData(Array.isArray(raw.centerlist));
    let position = 0;
    for (const delta of raw.centerlist) {
      requireData(Number.isInteger(delta) && playable.delete((position += delta)), 'print.error.position');
    }
    requireData(raw.centerlist.length > 0);
    for (const slot of playable) {
      const [x, y] = cells.get(slot)!;
      missing.add(Math.floor(y) * cols + Math.floor(x));
    }
  }

  function symbolPoint(slot: number): Point | undefined {
    const point = cells.get(slot) ?? vertices.get(slot);
    if (legacyJson || point) return point;
    const mid = cells.get(slot % count);
    if (!mid) return;
    if (Math.floor(slot / count) === 2) return [mid[0], mid[1] + 0.5];
    if (Math.floor(slot / count) === 3) return [mid[0] + 0.5, mid[1]];
  }

  function compassCell(slot: number) {
    return legacyJson ? undefined : cells.get(Math.floor(slot / 4) - 2 * count);
  }

  const radii = new Map([
    ['circle_L', 0.43],
    ['circle_M', 0.35],
    ['circle_S', 0.22],
    ['circle_SS', 0.13],
  ]);
  const erased = new Set<string>();
  function layer(data: RecordData, solution: boolean): Layer {
    const marks: Mark[] = [];
    const issues: Layer['issues'] = [];
    for (const [name, entries] of Object.entries(data)) {
      if (name.startsWith('command_') || entries == null) continue;
      requireData(typeof entries === 'object');
      let skipped = 0;
      for (const [key, value] of Object.entries(entries)) {
        const before = marks.length;
        const slot = /^\d+$/.test(key) ? Number(key) : NaN;
        const at = cells.get(slot);
        if (name === 'deletelineE' && !solution && value === 1 && /^\d+,\d+$/.test(key)) {
          const [a, b] = key.split(',').map((n) => vertices.get(Number(n)));
          if (a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1) {
            erased.add(sideKey(a, b));
            continue;
          }
        } else if (name === 'surface' && at && typeof value === 'number' && SurfaceColorPalette[value]) {
          const color = SurfaceColorPalette[value];
          if (value === 0) continue;
          if (color !== PenpaColors.WHITE) {
            const dark = color === PenpaColors.BLACK || color === PenpaColors.GREY_DARK_VERY;
            marks.push({ kind: dark || solution ? 'shade' : 'writeIn', at });
          }
        } else if (name === 'symbol' && Array.isArray(value)) {
          const [variant, type] = value;
          const radius = radii.get(type);
          const point = symbolPoint(slot);
          const compass = compassCell(slot);
          const triangle = ['triup_SS', 'triright_SS', 'trileft_SS', 'tridown_SS'].indexOf(type);
          if (radius && point && [1, 2, 3, 5, 8, 9, 12, 13].includes(variant)) {
            marks.push({ kind: 'circle', at: point, radius, style: variant });
          } else if (
            point && ['arrow_S', 'arrow_N_B', 'arrow_B_B'].includes(type) &&
            Number.isInteger(variant) && variant >= 1 && variant <= 8
          ) {
            marks.push({ kind: 'arrow', at: point, vector: arrowVectors[variant - 1] });
          } else if (compass && triangle >= 0 && variant === 2) {
            const [dx, dy] = directions[slot % 4];
            marks.push({
              kind: 'symbol',
              name: 'triangle',
              at: [compass[0] + dx * 0.34, compass[1] + dy * 0.34],
              direction: triangle,
            });
          } else if (point) {
            let name: SymbolName | undefined;
            if (type === 'battleship_B' && Number.isInteger(variant)) name = BATTLESHIP_SYMBOLS[variant - 1];
            if (type === 'square_S' && variant === 2) name = 'piece';
            if (type === 'star' && variant === 2) name = 'star';
            if (type === 'kakuro' && variant === 1) name = 'kakuro';
            if (type === 'compass' && variant === 2) name = 'compass';
            if (name) marks.push({ kind: 'symbol', name, at: point });
          }
        } else if ((name === 'number' || name === 'numberS') && Array.isArray(value)) {
          const small = name === 'numberS';
          const point = small ? cells.get(Math.floor(slot / 4) - count) : at;
          // Normalize only digits so full-width input also works in special number modes.
          const text =
            typeof value[0] === 'string'
              ? value[0].replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
              : value[0];
          const compass = small && compassCell(slot);
          const mode = String(value[2] ?? 1);
          if (compass && /^\d{1,2}$/.test(String(text))) {
            marks.push({
              kind: 'specialNumber',
              layout: 'compass',
              at: compass,
              value: String(text),
              direction: slot % 4,
            });
          } else if (!small && point && mode === '4' && /^[0-9?]{1,4}$/.test(String(text))) {
            marks.push({ kind: 'specialNumber', layout: 'tapa', at: point, value: String(text) });
          } else if (!small && point && mode === '2' && /^\d{1,2}_[0-3]$/.test(String(text))) {
            marks.push({
              kind: 'arrow',
              at: point,
              value: String(text).slice(0, -2),
              vector: directions[[0, 2, 1, 3][Number(String(text).slice(-1))]],
            });
          } else if (
            !small && point && (mode === '1' || mode === '10') &&
            typeof text === 'string' && text.length === 1 && arrowGlyphs.includes(text)
          ) {
            marks.push({
              kind: 'arrow', at: point, vector: arrowVectors[arrowGlyphs.indexOf(text)],
              white: value[1] === 4 || value[1] === 11,
            });
          } else if (
            point &&
            (typeof text === 'number' || typeof text === 'string') &&
            String(text).trim() &&
            String(text).length <= 32 &&
            !/[\p{Cc}\p{Cs}]/u.test(String(text)) &&
            (small || ['1', '10'].includes(String(value[2] ?? 1)))
          ) {
            marks.push({
              kind: small ? 'label' : 'clue',
              at: point,
              text: String(text),
              white: value[1] === 4 || value[1] === 11,
              corner: small ? slot % 4 : undefined,
            });
          }
        } else if (
          ['line', 'freeline', 'lineE', 'freelineE'].includes(name) &&
          /^\d+,\d+$/.test(key) &&
          typeof value === 'number'
        ) {
          const edge = name.endsWith('E');
          const slots = edge ? vertices : cells;
          const [a, b] = key.split(',').map((n) => slots.get(Number(n)));
          if (a && b && a !== b && value !== 98)
            marks.push({ kind: edge ? 'edge' : 'center', points: [a, b] });
        }
        if (marks.length === before) skipped++;
      }
      if (skipped) issues.push({ name, count: skipped });
    }
    return { marks, issues };
  }
  const problem = layer(record(raw.pu_q), false);
  if (erased.size) {
    // A problem border can replace an erased thin line. Solution marks
    // must never affect the shape of the question.
    const openings = new Set(erased);
    for (const mark of problem.marks) {
      if (mark.kind !== 'edge') continue;
      for (const [a, b] of gridSides(mark.points)) openings.delete(sideKey(a, b));
    }
    traceCutouts(cols, rows, missing, openings);
  }
  return {
    rows,
    cols,
    missing,
    erased,
    problem,
    solution: layer(record(raw.pu_a ?? {}), true),
  };
}
