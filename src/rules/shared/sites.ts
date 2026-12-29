import { algorithm, hit as pick } from '../../algorithms/runtime';
import { inPolygon } from '../../utils/topology/hit';
import type { InputView } from '../../rule-kit/shared/actions';
import { isTriangle } from '../../rule-kit/shared/triangles';
import { answerChoices } from '../../rule-kit/shared/tools';
import type { Location } from '../../rule-kit/shared/profile';
import type { Target } from '../../rule-kit/shared/targets';

export type Point = [number, number];
export interface Site {
  target: Target;
  slot: number;
  point: Point;
  radius: number;
  locked: boolean;
  label: string;
  ends?: [Point, Point];
  diamond?: { x: number; y: number }[];
  hex?: { x: number; y: number }[];
  triangles?: { h: number; w: number };
}

const mid = ([x, y]: Point, [u, v]: Point): Point => [(x + u) / 2, (y + v) / 2];

export function sites(view: InputView, field: Location | undefined, english: boolean, layout = view.answer.layers[0]): Site[] {
  const { api, board, mapping } = view;
  if (mapping.panels) {
    const { cells, nodes, borders } = mapping.panels;
    const side = (panel: 'left' | 'right') => english ? (panel === 'left' ? 'Left board' : 'Right board') :
      (panel === 'left' ? '左の盤' : '右の盤');
    const where = (local: number) => {
      const position = mapping.problem.cells.items[local]?.position;
      if (!position) throw Error('Missing panel cell');
      const { row, col } = position;
      return english ? `row ${row + 1}, column ${col + 1}` : `${row + 1}行${col + 1}列`;
    };
    if (field) return cells.map(({ panel, local, center }, slot) => {
      const value = (panel === 'left' ? board.cells : board.secondCells)?.[local];
      const text = value === 'question' ? (english ? '?' : '？') : value;
      const label = [side(panel), where(local), text].filter(v => v != null).join(' ');
      return { slot, target: nodes.items[slot], point: center, label, locked: false, radius: 24 };
    });
    const palette = new Map(answerChoices(view, english, layout));
    return borders.map(({ panel, cells: [a, b], ends }, slot) => {
      const place = english ? `between ${where(a)} and ${where(b)}` : `${where(a)}と${where(b)}の境界`;
      const label = [side(panel), place, palette.get(layout.values[slot]!)].filter(Boolean).join(' ');
      return { slot, target: layout.targets.items[slot], point: mid(...ends), ends, label, locked: false, radius: 15 };
    });
  }
  if (mapping.faces) {
    const triangles = { h: board.h, w: board.w };
    const faces = new Map(mapping.faces);
    const names = english ? { top: 'top', right: 'right', bottom: 'bottom', left: 'left' } :
      { top: '上', right: '右', bottom: '下', left: '左' };
    const palette = new Map(answerChoices(view, english, layout));
    const table = field ? mapping.problem[field] : layout.targets;
    return table.items.map((target, slot) => {
      const { position, part } = target;
      if (!position || !isTriangle(part))
        throw Error('Unresolved triangle');
      const i = mapping.problem.cells.index.cell.get(target.id);
      const offset = faces.get(part);
      if (i === undefined || !offset) throw Error('Missing triangle owner');
      const [x, y] = api.center(board, i);
      const { row, col } = position;
      const where = english ? `row ${row + 1}, column ${col + 1}, ${names[part]} triangle` :
        `${row + 1}行${col + 1}列の${names[part]}の三角形`;
      const clue = board.triangleClues?.[slot];
      const text = clue === 'question' ? (english ? '?' : '？') : clue ?? (field ? '' : palette.get(layout.values[slot]!));
      const locked = !field && layout.fixed[slot] !== null;
      const label = [where, text, locked && (english ? 'Fixed' : '固定')].filter(Boolean).join(' ');
      return { target, slot, point: [x + offset[0], y + offset[1]], radius: 10, locked, label, triangles };
    });
  }
  if (!field && mapping.mesh && mapping.hex?.mesh) {
    const { nodes, points } = mapping.mesh;
    const editable = new Set<number>();
    mapping.hex.mesh.segments.forEach(({ vertices }, i) => {
      if (layout.fixed[i] === null) for (const j of vertices) editable.add(j);
    });
    const corners = english ? ['top', 'upper right', 'lower right', 'bottom', 'lower left', 'upper left'] :
      ['上', '右上', '右下', '下', '左下', '左上'];
    return nodes.items.map((target, slot): Site => {
      const { position, part } = target;
      if (!position || typeof part !== 'number' || !corners[part]) throw Error('Missing hexagon corner');
      const { row, col } = position;
      const label = english ? `Vertex at row ${row + 1}, column ${col + 1}, ${corners[part]}` :
        `${row + 1}行${col + 1}列の六角形の${corners[part]}の頂点`;
      return { slot, point: points[slot], target, locked: !editable.has(slot), label, radius: 13 };
    });
  }
  const names = !field && (view.answer.layers.length > 1 || view.spec.topology && layout.choices) ? new Map(answerChoices(view, english, layout)) : undefined;
  const { cells, vertexClues, outside } = mapping.problem;
  // A pair has no unique midpoint. The canvas exposes its endpoints
  // instead and keeps cells with only fixed moves out of the gesture.
  const endpoints = !field && !!layout.targets.pairs;
  const active = new Set<string>();
  if (endpoints) layout.targets.items.forEach(({ id, peer }, i) => {
    if (peer !== undefined && layout.fixed[i] === null) {
      active.add(id);
      active.add(peer);
    }
  });
  const targets = field ? mapping.problem[field] : !endpoints ? layout.targets :
    layout.targets.pairKind === 'vertex' ? vertexClues : cells;
  const spaces = api.outsideSpaces(board);
  const centers = (kind: 'cell' | 'vertex', id: string) => {
    const index = kind === 'cell' ? cells.index.cell : vertexClues.index.vertex;
    const slot = index.get(id);
    if (slot === undefined) throw Error('Unresolved input endpoint');
    return api.center(board, slot, kind === 'vertex');
  };
  const options = api.genreOptions(board.genre, board);
  // The pack keeps padding in its rectangular arrays. Only real cells
  // participate in focus, gestures and hit testing. Keep their storage slots.
  return targets.items.map((target, slot): Site | undefined => {
    const center = target.side ? undefined : mapping.hex?.centers[slot];
    if (center === null) return;
    let ends: Site['ends'];
    let point: Point;
    let radius = 24;
    if (field === 'outside') {
      point = spaces[slot].center;
      radius = 18;
    } else if (target.side) {
      ends = target.side;
      point = mid(...ends);
      radius = 13;
    } else if (target.placement) {
      const { from, fromType, to, toType } = target.placement;
      ends = [centers(fromType, from), centers(toType, to)];
      point = mid(...ends);
      radius = 15;
    } else if (target.end !== undefined) {
      const side = outside.index.edge.get(target.id);
      if (side === undefined) throw Error('Unresolved input gate');
      ends = [api.center(board, target.end), api.center(board, cells.items.length + side)];
      point = mid(...ends);
      radius = 15;
    } else point = center ?? api.center(board, slot, target.kind === 'vertex');
    // Every diagonal link in Nikuzuke joins cells around an interior vertex.
    const locked = endpoints ? !active.has(target.id) : field === 'vertexClues' && board.genre === 'nikuzuke'
      ? !options.canPlace?.(board, field, slot, 'cross') : !field && layout.fixed[slot] !== null;
    const previous = field ? board[field]?.[slot] : endpoints ? undefined : layout.fixed[slot] ?? layout.values[slot];
    const kind = field === 'outside' ? 'outside' : target.side ? 'edge' : target.kind;
    const name = english ? kind : { outside: '盤外', edge: '辺', vertex: '頂点', cell: 'マス' }[kind];
    // Display rotation does not change row/column addresses. The four
    // corners come from the current board's vertex table, never an ID.
    let diamond: Site['diamond'];
    let place = String(slot + 1);
    if (target.side) {
      place = [target.id, target.peer].map(id => {
        const index = id === undefined ? undefined : cells.index.cell.get(id);
        const position = index === undefined ? undefined : cells.items[index].position;
        if (!position) throw Error('Unresolved hexagon side');
        const { row, col } = position;
        return english ? `row ${row + 1}, column ${col + 1}` : `${row + 1}行${col + 1}列`;
      }).join(english ? ' to ' : 'と');
    } else if (kind === 'cell' || kind === 'vertex') {
      if (!target.position) throw Error('Missing input coordinates');
      const { row, col } = target.position;
      place = english ? `row ${row + 1}, column ${col + 1}` : `${row + 1}行${col + 1}列`;
      if (kind === 'cell' && options.diamondGrid) {
        const { points } = mapping;
        diamond = [points[row][col], points[row][col + 1], points[row + 1][col + 1], points[row + 1][col]].map(id => {
          const [x, y] = centers('vertex', id);
          return { x, y };
        });
      }
    }
    const text = !field && layout.layer === 'cellArc' && locked ? (english ? 'Black cell' : '黒マス') :
      previous == null ? '' : names?.get(Number(previous)) ?? String(previous);
    const clue = field && !english && text ? options.labels?.[text] ?? text : text;
    const label = [name, place, clue, locked && (english ? 'Fixed' : '固定')].filter(Boolean).join(' ');
    const hex = target.side ? undefined : mapping.hex?.outline?.map(([dx, dy]) => ({ x: point[0] + dx, y: point[1] + dy }));
    return { target, slot, point, radius, ends, locked, label, diamond, hex };
  }).filter((site): site is Site => !!site);
}

// A pointer may produce many samples on one immutable projection. Only
// drawing coordinates cross the binary hit-test boundary.
const samples = new WeakMap<Site[], ArrayBuffer>();
function sample(items: Site[]) {
  const saved = samples.get(items);
  if (saved) return saved;
  const data = new ArrayBuffer(items.length * 16);
  const view = new DataView(data);
  items.forEach(({ point: [x, y] }, i) => {
    view.setFloat64(i * 16, x, true);
    view.setFloat64(i * 16 + 8, y, true);
  });
  samples.set(items, data);
  return data;
}

export function hit(items: Site[], [x, y]: Point) {
  if (!items.length) return;
  const { radius, ends, triangles } = items[0];
  if (triangles) {
    const slot = algorithm<number>({ inputTriangleHit: { ...triangles, x, y } });
    return slot === null ? undefined : items[slot];
  }
  const slot = pick('points', x, y, ends ? radius : radius * Math.SQRT2, sample(items));
  const site = slot === null ? undefined : items[slot];
  const outline = site?.diamond ?? site?.hex;
  if (outline) return inPolygon({ x, y }, outline) ? site : undefined;
  if (!site || Math.abs(site.point[0] - x) > radius || Math.abs(site.point[1] - y) > radius) return;
  return site;
}

const keys = new Map([['ArrowUp', 'Up'], ['ArrowRight', 'Right'], ['ArrowDown', 'Down'], ['ArrowLeft', 'Left']]);
export function neighbor(items: Site[], current: Site, key: string) {
  const direction = keys.get(key);
  const at = items.indexOf(current);
  if (!direction || at < 0) return;
  if (current.triangles) {
    const next = algorithm<number>({ inputTriangleCursor: { ...current.triangles, at, direction } });
    return next === null ? undefined : items[next];
  }
  // In a tilted or hexagonal grid the closest point on the same screen
  // axis can be two rows away. Navigate the displayed row and column labels.
  const points = items.map(({ target, point, diamond, hex }) =>
    (diamond || hex) && target.position ? [target.position.col, target.position.row] : point);
  const index = algorithm<number>({ inputCursor: { at, direction, points } });
  return index === null ? undefined : items[index];
}
