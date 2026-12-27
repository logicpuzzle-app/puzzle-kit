import { format_npgen_xml, parse_npgen_xml } from '../wasm/npgen/npgen.js';
import type { NpgenXmlPuzzle } from './types';

const same = (a: number[], b: number[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/** The vendor prefixes the main block for explicit XML, custom and random
 * results, but not for generated rectangles. A separately requested group
 * identical to the main block must still survive. */
export function additionalLabels(cells: number, block: number[], groups: number[], prefixed: boolean) {
  if (cells < 4 || !Number.isSafeInteger(cells) || groups.length % cells ||
      (prefixed && (block.length !== cells || !same(block, groups.slice(0, cells))))) {
    throw Error('Invalid NPGenerator constraint groups');
  }
  return prefixed ? groups.slice(cells) : groups;
}

export function readNpgenXml(xml: string): NpgenXmlPuzzle {
  const result = parse_npgen_xml(xml);
  try {
    const cells = result.size * result.size;
    const blockLabels = Array.from(result.block_labels());
    const groups = Array.from(result.group_labels());
    if (result.group_count * cells !== groups.length) throw Error('Invalid NPGenerator group count');
    const groupLabels = additionalLabels(cells, blockLabels, groups, !result.default_block);
    return {
      size: result.size,
      pattern: Array.from(result.pattern()),
      hidden: Array.from(result.hidden()),
      problem: Array.from(result.problem()),
      solution: Array.from(result.solution()),
      blockLabels,
      groupLabels,
      groupCount: groupLabels.length / cells,
      initialSeed: Array.from(result.seed()),
      difficulty: result.difficulty,
      vertical: result.vertical,
      horizontal: result.horizontal,
      diagonal: result.diagonal,
      hasHint: result.has_hint,
      comment: result.comment,
      defaultBlock: result.default_block,
    };
  } finally {
    result.free();
  }
}

// Only touch the document freshly emitted by our bundled WASM formatter.
// The extra fields consist entirely of fixed element names and integers.
// Never splice into an input file or interpret a comment as markup.
function insert(xml: string, end: string, fields: string) {
  const index = xml.indexOf(end);
  if (index === -1 || xml.lastIndexOf(end) !== index) throw Error('Unexpected NPGenerator XML format');
  return xml.slice(0, index) + fields + xml.slice(index);
}

export function writeNpgenXml(value: NpgenXmlPuzzle): string {
  const { size, groupLabels, groupCount, initialSeed } = value;
  const cells = size * size;
  if (!Number.isInteger(size) || size < 2 || size > 25 || !Number.isInteger(groupCount) ||
      groupCount * cells !== groupLabels.length || (initialSeed.length && initialSeed.length !== cells) ||
      ![...groupLabels, ...initialSeed].every(n => Number.isInteger(n) && n >= 0 && n <= 2147483647)) {
    throw Error('Invalid NPGenerator XML matrix');
  }
  let xml = format_npgen_xml(
    size,
    new Int32Array(value.pattern),
    new Int32Array(value.hidden),
    new Int32Array(value.problem),
    new Int32Array(value.solution),
    new Int32Array(value.blockLabels),
    value.vertical,
    value.horizontal,
    value.diagonal,
    value.defaultBlock,
    value.difficulty,
    value.comment,
  );
  const groups = [];
  for (let start = 0; start < groupLabels.length; start += cells) {
    groups.push('<group block="on">' + groupLabels.slice(start, start + cells).join(' ') + '</group>');
  }
  if (groups.length) xml = insert(xml, '</constraint>', groups.join(''));
  if (initialSeed.length) xml = insert(xml, '</problem>', '<seed>' + initialSeed.join(' ') + '</seed>');
  if (!value.hasHint) xml = xml.replace(/<hint>[0-9\s]*<\/hint>/, '');

  // Confirm the actual serialized matrices with the vendor reader before
  // allowing the download. Fail closed if a later formatter changes shape.
  const saved = readNpgenXml(xml);
  if (value.size !== saved.size || value.defaultBlock !== saved.defaultBlock ||
      value.hasHint !== saved.hasHint || value.vertical !== saved.vertical ||
      value.horizontal !== saved.horizontal || value.diagonal !== saved.diagonal ||
      (!value.defaultBlock && !same(value.blockLabels, saved.blockLabels)) ||
      !same(groupLabels, saved.groupLabels) || !same(initialSeed, saved.initialSeed) ||
      !same(value.problem, saved.problem) || !same(value.solution, saved.solution) ||
      !same(value.hidden, saved.hidden) || !same(value.pattern, saved.pattern)) {
    throw Error('NPGenerator XML did not preserve the puzzle');
  }
  return xml;
}
