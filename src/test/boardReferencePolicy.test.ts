import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { risks } from './boardReferenceRules';

it('rejects direct spelling, numeric coercion and key parsing in application code', () => {
  const root = join(process.cwd(), 'src');
  const findings = [];
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    const path = file.replaceAll('\\', '/');
    if (!/\.tsx?$/.test(path) || /^(test|constraints)\//.test(path) || /\.test\.tsx?$/.test(path)) continue;
    if (/^utils\/(gridIds|gridUtils|hexGridUtils|lineNormalization)\.ts$/.test(path)) continue;
    if (/^utils\/topology\/(builder\.ts|regular\/|duals\/|special\/|tilings\/)/.test(path)) continue;
    const lines = risks(readFileSync(join(root, file), 'utf8'));
    if (lines.length) findings.push({ path, lines });
  }
  expect(findings).toEqual([]);
});

it('detects coordinate assumptions but allows board queries', () => {
  expect(risks(['cell-${r}-${c}', "p.cellId.split('-')", 'parseEdgeId(k)',
    "key.startsWith('vertex-')", 'Number(item.cellId)', 'gridCellAt(grid, row, col)'].join('\n'))).toEqual([1, 2, 3, 4, 5]);
});
