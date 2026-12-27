import assert from 'node:assert/strict';
import { filters, numberedExamples, type RuleSnapshot } from '../src/rules/database';
import { coverageOf } from '../src/rules/ruleCoverage';
import { variantRecords } from '../src/rules/variantStore';

export function installedRows(snapshot: RuleSnapshot) {
  assert.equal(snapshot.source, 'bundle');
  const { rows } = variantRecords(snapshot, []);
  return rows.map(row => {
    const { binding, doc, program, board, key } = row;
    const family = program?.collection ? 'tapa' : program ? 'engine' : null;
    const route = binding ? 'preset' : board ? 'board' : program ? 'embedded' : 'manual';
    assert.equal(filters.builtin(row), route === 'preset' || route === 'board');
    return {
      key, name: doc?.name || binding?.schema.name || key, en: doc?.enName || null, family, route,
      pid: binding?.schema.pid ?? null, program: program?.doc.key ?? null,
      examples: program?.examples.base ?? 0, numbered: numberedExamples(row, true),
      sample: !!board?.sample, branches: program?.branchExamples?.length ?? 0,
      needs: coverageOf(row).map(entry => entry.kind),
    };
  });
}
