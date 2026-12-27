// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initSync, parse_npgen_xml } from '../wasm/npgen/npgen.js';
import { additionalLabels, readNpgenXml, writeNpgenXml } from '../npgen/xml';

beforeAll(() => {
  initSync({ module: readFileSync('src/wasm/npgen/npgen_bg.wasm') });
});

const read = (name: string) => readNpgenXml(readFileSync('e2e/fixtures/xml-' + name + '.xml', 'utf8'));

describe('bundled NPGenerator XML', () => {
  it.each(['multiple-groups', 'seed', 'six'])('preserves %s across two imports and exports', name => {
    const data = read(name);
    const first = readNpgenXml(writeNpgenXml(data));
    expect(first).toEqual(data);
    expect(readNpgenXml(writeNpgenXml(first))).toEqual(data);
  });

  it('keeps all 243 labels and counts only the two extra groups in Kit', () => {
    const puzzle = read('multiple-groups');
    expect(puzzle.groupCount).toBe(2);
    expect(puzzle.groupLabels).toHaveLength(162);
    const vendor = parse_npgen_xml(writeNpgenXml(puzzle));
    try {
      expect(vendor.group_count).toBe(3);
      expect([...vendor.group_labels()]).toEqual([...puzzle.blockLabels, ...puzzle.groupLabels]);
    } finally { vendor.free(); }
  });

  it('supports extra groups under the default block, hidden cells, initial seed and escaped tags', () => {
    const puzzle = read('seed');
    expect(puzzle.initialSeed).toHaveLength(81);
    puzzle.hidden[0] = 2;
    puzzle.groupLabels = read('multiple-groups').groupLabels;
    puzzle.groupCount = 2;
    puzzle.comment = 'A & B </constraint> <group>8</group> </problem> <hint>0</hint> 初期値';
    expect(readNpgenXml(writeNpgenXml(puzzle))).toEqual(puzzle);
  });

  it('handles a zero-based custom block and a separate constraint identical to the block', () => {
    const puzzle = read('multiple-groups');
    const labels = puzzle.blockLabels.map(n => n - 1);
    puzzle.blockLabels = labels;
    puzzle.groupLabels = [...labels, ...labels];
    expect(readNpgenXml(writeNpgenXml(puzzle))).toEqual(puzzle);
    expect(additionalLabels(81, labels, [...labels, ...labels], true)).toEqual(labels);
    expect(additionalLabels(81, labels, labels, false)).toEqual(labels);
    const plain = { ...puzzle, groupCount: 0, groupLabels: [] };
    expect(readNpgenXml(writeNpgenXml(plain))).toEqual(plain);
  });

  it('rejects malformed dimensions, ambiguous primary groups and lossy matrix conversions', () => {
    const puzzle = read('multiple-groups');
    expect(() => additionalLabels(81, puzzle.blockLabels, [], true)).toThrow();
    expect(() => additionalLabels(81, puzzle.blockLabels, Array(81).fill(1), true)).toThrow();
    expect(() => additionalLabels(81, puzzle.blockLabels, [1], false)).toThrow();
    for (const changes of [
      { groupCount: 3 }, { groupLabels: puzzle.groupLabels.slice(1) },
      { groupLabels: Array(162).fill(1.5) }, { initialSeed: [2] },
      { initialSeed: Array(81).fill(Infinity) }, { size: 0 },
      { hidden: Array(81).fill(2 ** 32) }, { problem: Array(81).fill(1.9) },
    ]) expect(() => writeNpgenXml({ ...puzzle, ...changes })).toThrow();
  });
});
