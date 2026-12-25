import { expect, it } from 'vitest';
import { faceMesh } from '../constraints/helpers/faceMesh';
import { areaRuns, printedAreas } from '../constraints/helpers/subdividedSquares';
import { polygonBoards } from '../constraints/helpers/polygonBoards';
import { boardPlan } from '../rule-kit/boardPlan';
import { faceLayout, faceSample } from '../rule-kit/faceMesh';
import { nativeShape } from '../rule-kit/nativeProgram';
import type { Constraint } from '../rule-kit/sets';

const format = 'subdivided-squares';
const rules: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:ctext' }, { type: 'tool', tool: 'tapa:label' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'poly', geometry: format } },
  { type: 'rule', rule: { type: 'readClue', operator: 'subdivided-runs' } },
  { type: 'rule', rule: { type: 'placement', operator: 'subdivided-cells' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];

it('requires both the area reading and the automatic labels', () => {
  expect(boardPlan(rules.toReversed())?.ring).toEqual(format);
  expect(nativeShape(rules)?.tools).toEqual(new Set(['ring-runs']));
  for (const [i, entry] of rules.entries())
    expect(boardPlan(rules.filter((_, j) => i !== j)), JSON.stringify(entry)).toBeUndefined();
  expect(boardPlan([...rules, rules[2]])).toBeUndefined();
  expect(boardPlan(rules.with(4, { type: 'rule', rule: { type: 'ringRuns' } }))).toBeUndefined();
});

it('sums exact ninth and quarter squares before rounding each run to hundredths', () => {
  for (const text of ['0', '0.11,0.22', '0.67', '1.58', '2.5,1', '6.61', '8'])
    expect(areaRuns(text)).toEqual(text.split(',').map(Number));
  expect(areaRuns('０．３３、１．５０')).toEqual([.33, 1.5]);
  expect(areaRuns('0.25 · 1.22 3')).toEqual([.25, 1.22, 3]);
  for (const text of ['A', '1e0', '②', '1.125', '1.', '.25', '0.１①', '0.12', '0.99', '1,0', '1,,2', '8,0.11', '9'])
    expect(areaRuns(text), text).toBeNull();
});

function blank(side: number) {
  const { slots, active } = faceMesh(format, side, side);
  const cells = Array.from({ length: side * side }, (_, i) => active.has(i) ? null : 'unused');
  const sample = { h: side, w: side, cells };
  const { puzzle } = faceLayout(format, sample);
  return { sample, puzzle, slots };
}

it('covers the original board with aligned sides and no rounding gap', () => {
  for (const { size, faces, side, adj } of polygonBoards(format)) {
    const { sample, puzzle } = blank(side);
    expect(faceSample(format, puzzle)).toEqual(sample);
    expect(faces.filter(f => f.span === 1)).toHaveLength(size < 5 ? 8 : 16);
    expect(faces.filter(f => f.span === 2 / 3)).toHaveLength(9);
    expect(faces.reduce((n, f) => n + f.span ** 2, 0)).toBeCloseTo(4 * size ** 2, 8);
    for (const [i, face] of faces.entries()) if (face.span === 2 / 3) expect(adj[i]).toHaveLength(4);
  }
});

it('resolves aliases to editable numbers and recreates a dense key after an edit', () => {
  const { puzzle, slots } = blank(6);
  const data = { ...puzzle, clues: [[5, [2]], [6, [1]], [29, [0]]], items: [
    { k: 'ctext', c: [2], v: 0, t: 'A' }, { k: 'ctext', c: [10], v: 0, t: '1.25' },
    { k: 'ctext', c: [12], v: 0, t: 'B' }, { k: 'ctext', c: [18], v: 0, t: 'C' },
    { k: 'label', c: [], v: 0, t: 'A = 1.25\nB = 1.22 3\nC = 0.11 0.22' },
  ] };
  const sample = faceSample(format, data);
  expect(sample.cells[slots[2]]).toBe('seq:1.25');
  expect(sample.cells[slots[12]]).toBe('seq:1.22,3');
  expect(faceLayout(format, sample).puzzle).toEqual(data);
  const edited = faceLayout(format, { ...sample, cells: sample.cells.with(slots[2], 'seq:1') });
  expect(edited.puzzle.clues[0]).toEqual([2, [1]]);
  expect(edited.puzzle.items.at(-1)).toEqual({ k: 'label', c: [], v: 0, t: 'A = 1.22 3\nB = 0.11 0.22' });
  expect(faceSample(format, edited.puzzle).cells[slots[12]]).toBe('seq:1.22,3');
  const { items } = data;
  const last = items.at(-1)!;
  for (const changes of [
    { items: items.slice(0, -1) }, { items: [...items, last] }, { clues: [[2, [1]]] }, { clues: [[4, [1.25]]] },
    { items: items.with(0, { ...items[0], t: 'B' }) }, { items: items.with(1, { ...items[1], c: [2] }) },
    { items: items.with(-1, { ...last, t: last.t + '\nA = 0.25' }) },
    { items: items.with(-1, { ...last, t: last.t + '\nD = 1.25' }) },
    { items: items.with(0, { ...items[0], c: [99] }) },
    { items: items.with(0, { ...items[0], t: '1.25' }) },
    { items: items.with(0, { ...items[0], v: 1 }) },
  ]) expect(() => faceSample(format, { ...data, ...changes })).toThrow();
});

it('keeps letter keys unique beyond the twenty-sixth caption', () => {
  const { faces } = polygonBoards(format)[2];
  const { legend, text } = printedAreas(faces, () => '1.22,3');
  expect(legend).toHaveLength(faces.length);
  expect(legend.slice(25, 27)).toEqual(['Z = 1.22 3', 'A2 = 1.22 3']);
  expect(new Set(text.values()).size).toBe(faces.length);
});
