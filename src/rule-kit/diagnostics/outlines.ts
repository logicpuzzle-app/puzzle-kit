import { nextCell } from './arrows';
import type { Evidence, Input, Pair } from './profiles';

// All coordinates below belong to a single projected puzzle. Compute
// these shapes only for components with no undecided exit.
function box(room: number[], w: number) {
  const rows = room.map(i => Math.floor(i / w)), cols = room.map(i => i % w);
  const top = Math.min(...rows), bottom = Math.max(...rows);
  const left = Math.min(...cols), right = Math.max(...cols);
  return { top, bottom, left, right, height: bottom - top + 1, width: right - left + 1 };
}

export function rectangle(room: number[], w: number) {
  const { height, width } = box(room, w);
  return room.length === height * width;
}

function variants(room: number[], w: number) {
  const shapes: string[] = [];
  for (const sign of [1, -1]) {
    let points: Pair[] = room.map(i => [Math.floor(i / w), sign * (i % w)]);
    for (let turn = 0; turn < 4; turn++) {
      const top = Math.min(...points.map(([r]) => r)), left = Math.min(...points.map(([, c]) => c));
      shapes.push(JSON.stringify(points.map(([r, c]) => [r - top, c - left]).sort()));
      points = points.map(([r, c]) => [c, -r]);
    }
  }
  return shapes.sort()[0];
}

function connected(slots: number[], w: number) {
  const remaining = new Set(slots);
  const queue = [slots[0]];
  remaining.delete(queue[0]);
  for (const i of queue) {
    for (const j of [i - w, i + w, i - 1, i + 1]) {
      if ((j % w === i % w || Math.floor(j / w) === Math.floor(i / w)) && remaining.delete(j)) queue.push(j);
    }
  }
  return remaining.size === 0;
}

export function chocolateShape(room: number[], w: number, gray: number[]): Evidence | undefined {
  if (gray.length * 2 !== room.length) return { reason: 'unequal-parts', cells: room };
  const dark = new Set(gray);
  const white = room.filter(i => !dark.has(i));
  for (const cells of [gray, white]) if (!connected(cells, w)) return { reason: 'split-color', cells };
  if (variants(gray, w) !== variants(white, w)) return { reason: 'different-parts', cells: room };
}

export function compareLetters(w: number) {
  const offsets = new Map<string, { points: string; room: number[] }>();
  const shapes = new Map<string, number[]>();
  return (room: number[], anchor: number, letter: string): Evidence | undefined => {
    const points = JSON.stringify(room.map(i =>
      [Math.floor(i / w) - Math.floor(anchor / w), i % w - anchor % w]).sort());
    const same = offsets.get(letter);
    if (same) {
      if (same.points !== points) return { reason: 'letter-offset', cells: [...same.room, ...room] };
      return;
    }
    const outline = variants(room, w);
    const match = shapes.get(outline);
    if (match) return { reason: 'same-outline', cells: [...match, ...room] };
    offsets.set(letter, { points, room });
    shapes.set(outline, room);
  };
}

export function checkBend(room: number[], { h, w, cells }: Input['puzzle'], corner?: number): Evidence | undefined {
  if (room.length < 3) return { reason: 'short-l', cells: room };
  const { top, bottom, left, right, width, height } = box(room, w);
  const ends = [top * w + left, top * w + right, bottom * w + left, bottom * w + right];
  const bend = width > 1 && height > 1 && room.length === height + width - 1
    ? ends.find(i => room.every(j => j % w === i % w || Math.floor(j / w) === Math.floor(i / w))) : undefined;
  if (bend === undefined) return { reason: 'invalid-l', cells: room };
  if (corner !== undefined && bend !== corner) return { reason: 'wrong-bend', cells: [corner, bend] };
  const distance = (i: number) =>
    Math.abs(Math.floor(i / w) - Math.floor(bend / w)) + Math.abs(i % w - bend % w);
  for (const i of room) {
    const mark = cells[i];
    if (typeof mark !== 'string' || mark === 'circle' || mark === 'question') continue;
    const toward = nextCell(i, mark, h, w);
    if (!ends.includes(i) || i === bend || toward === undefined || !room.includes(toward) || distance(toward) >= distance(i))
      return { reason: 'arm-direction', cells: i === bend ? [i] : [i, bend] };
  }
}
