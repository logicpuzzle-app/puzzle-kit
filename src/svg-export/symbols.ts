import { digitStyle } from './digits';
import type { Item } from './drawing';
import { directions, type Mark, type Point } from './import';
import type { Settings } from './settings';

export const compassOffset = 0.31;

// Unit-cell coordinates along the arrow. The shaft overlaps the recessed head.
const arrowStyles = {
  short: {
    tail: -0.3125, tip: 0.3125, shoulder: 0, notch: 0.0745,
    halfWidth: 0.1275, stroke: 0.0523, round: true,
  },
  long: {
    tail: -0.4375, tip: 0.4375, shoulder: 0.0865, notch: 0.17,
    halfWidth: 0.1435, stroke: 0.0706, round: false,
  },
};

function arrowGeometry(style: Settings['arrowStyle']) {
  const { tail, tip, shoulder, notch, halfWidth, stroke, round } = arrowStyles[style];
  const shaft: Point[] = [[tail, 0], [notch + stroke / 3, 0]];
  const head: Point[] = [[tip, 0], [shoulder, -halfWidth], [notch, 0], [shoulder, halfWidth]];
  return { shaft, head, stroke, round };
}

// Geometry is in fractions of a cell around its centre. PDF and SVG consume
// the same vector shapes, with individual, editable text runs for digits.
export function symbolItems(
  m: Extract<Mark, { kind: 'symbol' | 'specialNumber' | 'arrow' }>,
  [x, y]: Point,
  cell: number,
  s: Settings,
  textStyle: { size: number; font: Settings['clueFont']; k: number },
): Item[] {
  const items: Item[] = [];
  const role = m.kind === 'symbol' ? m.name : m.kind === 'arrow' ? 'arrow'
    : m.layout === 'compass' ? 'compass-digits' : m.layout;
  const map = ([a, b]: Point): Point => [x + a * cell, y + b * cell];
  const ink = m.kind === 'arrow' && m.white ? 0 : s.clueK;
  function path(points: Point[], width = 0, k = ink, roundCap = false) {
    items.push({ type: 'path', role, k, points: points.map(map), width, filled: !width, closed: !width, roundCap });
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
  if (m.kind === 'specialNumber' || m.kind === 'arrow') {
    const layout = m.kind === 'arrow' ? 'arrow' : m.layout;
    const digit = (value: string, a: number, b: number, scale: number, width = 1) => {
      const size = Math.min(textStyle.size, cell * scale);
      items.push({
        type: 'text',
        role,
        k: m.kind === 'arrow' && m.white ? 0 : textStyle.k,
        x: x + cell * a,
        y: y + cell * b + size * (s.fullWidthDigits && value !== '?' ? 0.4 : 0.36),
        font: textStyle.font,
        anchor: 'middle',
        size,
        ...digitStyle(value, size, s, layout, width * cell),
      });
    };

    if (m.kind === 'arrow') {
      const [dx, dy] = m.vector;
      const a = m.value && dy ? 0.28 : 0;
      const b = m.value && dx ? -0.324 : 0;
      if (m.value) digit(m.value, dy ? -0.132 : 0, dx ? 0.132 : 0, 0.706, dy ? 0.56 : 0.88);
      const rotate = ([u, v]: Point): Point => [a + u * dx - v * dy, b + u * dy + v * dx];
      const { shaft, head, stroke, round } = arrowGeometry(s.arrowStyle);
      path(shaft.map(rotate), stroke * cell, ink, round);
      path(head.map(rotate));
    } else if (m.layout === 'tapa') {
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
    } else {
      const [dx, dy] = directions[m.direction ?? 0];
      digit(m.value, dx * compassOffset, dy * compassOffset, 0.33, 0.31);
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
