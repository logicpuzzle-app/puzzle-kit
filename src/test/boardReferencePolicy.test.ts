import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** Guard common regressions in board consumers. The legacy API definitions
 * and allocating factories have their own round-trip and identity tests. */
function risks(source: string) {
  const forbidden = [
    /(?:cell|vertex|hex|tri|pyr|edge-[hv])-\$\{/,
    /\b(?:isGridModeId|isTopologyModeId|parseLineId|(?:make|parse|get)(?:Grid|Hex|Tri|Pyramid)?(?:Cell|Vertex|Edge[HV]?)Id)\s*\(/,
    /(?:\.startsWith\(\s*['"]|\.match\(\/|\^)(?:cell|vertex|edge|hex|tri|pyr)-/,
    /\b(?:cellId|edgeId|vertexId|startId|endId|fromId|toId)\s*\??\.(?:split|slice|match|substring|trim|replace)\s*\(/,
    /\b(?:parseInt|Number)\(\s*(?:[\w.]+\.)?(?:cellId|edgeId|vertexId)\b/,
  ];
  return source.split('\n').flatMap((line, index) => {
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*')) return [];
    return forbidden.some(pattern => pattern.test(code)) ? [index + 1] : [];
  });
}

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
