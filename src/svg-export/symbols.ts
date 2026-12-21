import { digitStyle } from './digits';
import type { Item } from './drawing';
import { directions, type Mark, type Point } from './import';
import type { Settings } from './settings';

export const compassOffset = 0.31;

// Geometry is in fractions of a cell around its centre. PDF and SVG consume
// the same vector shapes, with individual, editable text runs for digits.
export function symbolItems(
  m: Extract<Mark, { kind: 'symbol' | 'specialNumber' }>,
  [x, y]: Point,
  cell: number,
  s: Settings,
): Item[] {
  const items: Item[] = [];
  const role = m.kind === 'symbol' ? m.name : m.layout === 'compass' ? 'compass-digits' : m.layout;
  const map = ([a, b]: Point): Point => [x + a * cell, y + b * cell];
  const ink = s.clueK;
  function path(points: Point[], width = 0, k = ink) {
    items.push({ type: 'path', role, k, points: points.map(map), width, filled: !width, closed: !width });
  }
  function square(side: number, k = ink) {
    items.push({
      type: 'fill',
      role,
      k,
      x: x - (cell * side) / 2,
      y: y - (cell * side) / 2,
      side: cell * side,
    });
  }
  if (m.kind === 'specialNumber') {
    const digit = (value: string, a: number, b: number, scale: number) => {
      const size = Math.min(s.clueSize, cell * scale);
      items.push({
        type: 'text',
        role,
        k: ink,
        x: x + cell * a,
        y: y + cell * b + size * (s.fullWidthDigits && value !== '?' ? 0.4 : 0.36),
        font: s.clueFont,
        anchor: 'middle',
        size,
        ...digitStyle(value, size, s, m.layout),
      });
    };

    const [dx, dy] = directions[m.direction ?? 0];
    if (m.layout === 'tapa') {
      const layouts: Point[][] = [
        [[0, 0]],
        [
          [-0.18, -0.18],
          [0.18, 0.18],
        ],
        [
          [-0.23, -0.14],
          [0.23, -0.14],
          [0, 0.22],
        ],
        [
          [0, -0.24],
          [-0.25, 0],
          [0.25, 0],
          [0, 0.24],
        ],
      ];
      layouts[m.value.length - 1].forEach(([u, v], i) =>
        digit(m.value[i], u, v, m.value.length === 1 ? 0.63 : 0.4),
      );
    } else if (m.layout === 'compass') {
      digit(m.value, dx * compassOffset, dy * compassOffset, m.value.length === 2 ? 0.23 : 0.33);
    } else {
      const a = dy ? 0.3 : 0,
        b = dx ? -0.3 : 0;
      digit(m.value, dy ? -0.14 : 0, dx ? 0.14 : 0, m.value.length === 2 ? 0.5 : 0.66);
      const arrow = (u: number, v: number): Point => [a + u * dx - v * dy, b + u * dy + v * dx];
      path([arrow(-0.32, 0), arrow(0.32, 0)], 0.045 * cell);
      path([arrow(0.12, -0.105), arrow(0.32, 0), arrow(0.12, 0.105)], 0.045 * cell);
    }
    return items;
  }
  switch (m.name) {
    case 'kakuro':
      square(1, s.problemK);
      path(
        [
          [-0.5, -0.5],
          [0.5, 0.5],
        ],
        cell * 0.027,
        0,
      );
      for (const item of items) item.subgroups = [item.type === 'fill' ? 'cells' : 'diagonals'];
      break;
    case 'star':
      path(
        Array.from({ length: 10 }, (_, i) => {
          const angle = (i * Math.PI) / 5,
            r = i % 2 ? 0.15 : 0.39;
          return [Math.sin(angle) * r, 0.03 - Math.cos(angle) * r];
        }),
      );
      break;
    case 'piece':
      square(0.45);
      break;
    case 'ship_middle_h':
      square(0.74);
      break;
    case 'compass':
      path(
        [
          [-0.33, -0.33],
          [0.33, 0.33],
        ],
        0.028 * cell,
      );
      path(
        [
          [-0.33, 0.33],
          [0.33, -0.33],
        ],
        0.028 * cell,
      );
      break;
    case 'triangle': {
      const [dx, dy] = directions[m.direction!];
      path([
        [dx * 0.16, dy * 0.16],
        [-dx * 0.13 - dy * 0.16, -dy * 0.13 + dx * 0.16],
        [-dx * 0.13 + dy * 0.16, -dy * 0.13 - dx * 0.16],
      ]);
      break;
    }
    case 'water':
      for (const offset of [-0.2, 0, 0.2]) {
        path(
          Array.from({ length: 25 }, (_, i) => [
            (i - 12) * 0.03,
            offset - 0.065 * Math.sin((i * Math.PI) / 6),
          ]),
          0.04 * cell,
        );
      }
      break;
    default: {
      items.push({
        type: 'circle',
        role,
        x,
        y,
        k: ink,
        outline: 0,
        transparent: false,
        radius: cell * (m.name === 'ship_dot' ? 0.05 : 0.37),
      });
      if (m.name === 'ship_single' || m.name === 'ship_dot') break;
      const [dx, dy] = directions[['ship_bottom', 'ship_left', 'ship_right', 'ship_top'].indexOf(m.name)];
      const tip = (a: number, b: number): Point => [0.37 * (dx * a - dy * b), 0.37 * (dy * a + dx * b)];
      path([tip(0, -1), tip(1, -1), tip(1, 1), tip(0, 1)]);
    }
  }
  return items;
}
