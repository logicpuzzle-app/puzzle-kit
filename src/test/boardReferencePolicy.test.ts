import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { risks } from './boardReferenceRules';

it('rejects direct spelling, numeric coercion and key parsing in application code', () => {
  const root = join(process.cwd(), 'src');
  const findings = [];
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    const path = file.replaceAll('\\', '/');
    if (!/\.tsx?$/.test(path) || path.startsWith('test/') || /\.test\.tsx?$/.test(path)) continue;
    if (/^utils\/(gridIds|gridUtils|hexGridUtils|lineNormalization)\.ts$/.test(path)) continue;
    const factory = /^utils\/topology\/(builder\.ts|regular\/|duals\/|special\/|tilings\/)/.test(path);
    const lines = risks(readFileSync(join(root, file), 'utf8'), factory);
    if (lines.length) findings.push({ path, lines });
  }
  expect(findings).toEqual([]);
});

it('detects coordinate assumptions but allows board queries', () => {
  expect(risks(['cell-${r}-${c}', "p.cellId.split('-')", 'parseEdgeId(k)',
    "key.startsWith('vertex-')", 'Number(item.cellId)', 'gridCellAt(grid, row, col)'].join('\n'))).toEqual([1, 2, 3, 4, 5]);
});

it('covers concatenation, parsing a property, arithmetic and ID prefixes in constraints', () => {
  const source = ["'cell-' + row + '-' + col", 'parseInt(cell.id, 10)', 'vertex.id % width',
    "id.split('-')", "element.edgeId?.startsWith('old')", 'getVertexId(row, col)',
    'Number.isFinite(cell.position.x)', "const key = 'vertex-' + uuid()", 'byId.get(cell.id)'].join('\n');
  expect(risks(source)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(risks(source, true)).toEqual([2, 3, 4, 5, 6]);
});
