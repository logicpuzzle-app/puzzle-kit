import { algorithm, hit as pick } from '../../algorithms/runtime';
import type { InputView } from '../../rule-kit/shared/actions';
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
}

const mid = ([x, y]: Point, [u, v]: Point): Point => [(x + u) / 2, (y + v) / 2];

export function sites(view: InputView, field: Location | undefined, english: boolean, layout = view.answer.layers[0]): Site[] {
  const { api, board, mapping } = view;
  const names = !field && view.answer.layers.length > 1 ? new Map(answerChoices(view, english, layout)) : undefined;
  const { cells, vertexClues, outside } = mapping.problem;
  const targets = field ? mapping.problem[field] : layout.targets;
  const spaces = api.outsideSpaces(board);
  const centers = (kind: 'cell' | 'vertex', id: string) => {
    const index = kind === 'cell' ? cells.index.cell : vertexClues.index.vertex;
    const slot = index.get(id);
    if (slot === undefined) throw Error('Unresolved input endpoint');
    return api.center(board, slot, kind === 'vertex');
  };
  const options = api.genreOptions(board.genre, board);
  return targets.items.map((target, slot) => {
    let ends: Site['ends'];
    let point: Point;
    let radius = 24;
    if (field === 'outside') {
      point = spaces[slot].center;
      radius = 18;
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
    } else point = api.center(board, slot, target.kind === 'vertex');
    const locked = !field && layout.fixed[slot] !== null;
    const previous = field ? board[field]?.[slot] : layout.fixed[slot] ?? layout.values[slot];
    const kind = field === 'outside' ? 'outside' : target.kind;
    const name = english ? kind : { outside: '盤外', edge: '辺', vertex: '頂点', cell: 'マス' }[kind];
    const [x, y] = point;
    const place = kind === 'cell' || kind === 'vertex'
      ? (english ? `row ${Math.floor(y / 48) + 1}, column ${Math.floor(x / 48) + 1}` :
        `${Math.floor(y / 48) + 1}行${Math.floor(x / 48) + 1}列`) : String(slot + 1);
    const text = previous == null ? '' : names?.get(Number(previous)) ?? String(previous);
    const clue = field && !english && text ? options.labels?.[text] ?? text : text;
    const label = [name, place, clue, locked && (english ? 'Fixed' : '固定')].filter(Boolean).join(' ');
    return { target, slot, point, radius, ends, locked, label };
  });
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
  const { radius, ends } = items[0];
  const slot = pick('points', x, y, ends ? radius : radius * Math.SQRT2, sample(items));
  const site = slot === null ? undefined : items[slot];
  if (!site || Math.abs(site.point[0] - x) > radius || Math.abs(site.point[1] - y) > radius) return;
  return site;
}

const keys = new Map([['ArrowUp', 'Up'], ['ArrowRight', 'Right'], ['ArrowDown', 'Down'], ['ArrowLeft', 'Left']]);
export function neighbor(items: Site[], current: Site, key: string) {
  const direction = keys.get(key);
  if (!direction || items[current.slot] !== current) return;
  const points = items.map(site => site.point);
  const index = algorithm<number>({ inputCursor: { at: current.slot, direction, points } });
  return index === null ? undefined : items[index];
}
