// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import {
  comparePacks, packReport, savePackReport, type PackHeader, type PackSeries,
} from '../../scripts/pack-report';

const header: PackHeader = {
  family: 'engine', selection: 'all', programs: 2, manifest: 'a'.repeat(64), wasm: 'b'.repeat(64), cli: 'c'.repeat(64),
};
const first: PackSeries = {
  id: 'lots', examples: 15, responses: 76, data: 'd'.repeat(64), requests: 'e'.repeat(64), results: 'f'.repeat(64),
};
const second = { ...first, id: 'rule-0031', examples: 5, responses: 26 };
const complete = () => packReport(header, [first, second], []);

it('separates filtered and failed programs from complete checks', () => {
  const partial = packReport(header, [first], []);
  expect(partial).toMatchObject({ status: 'partial', passed: { programs: 1, examples: 15, responses: 76 } });
  const failed = packReport(header, [first], [second.id]);
  expect(failed).toMatchObject({ status: 'failed', failed: ['rule-0031'], passed: partial.passed });
  expect(packReport(header, [], [second.id])).toMatchObject({ status: 'failed', comparedWithCli: false });
  expect(complete()).toMatchObject({ status: 'complete', passed: { programs: 2, examples: 20, responses: 102 } });
  for (const invalid of [failed, partial]) {
    expect(() => comparePacks(invalid, complete())).toThrow();
    expect(() => comparePacks(complete(), invalid)).toThrow();
  }
});

it('checks matching series independently of registration order and reports extra supported sets', () => {
  const extra = { ...first, id: 'rule-0074' };
  const newer = packReport({ ...header, programs: 3, manifest: '1'.repeat(64) }, [second, extra, first], []);
  expect(comparePacks(complete(), newer)).toMatchObject({
    matched: 2, inputsChanged: ['manifest'], added: ['rule-0074'], removed: [], changed: [],
  });
  expect(comparePacks(newer, complete())).toMatchObject({ matched: 2, removed: ['rule-0074'] });
});

it.each(['data', 'requests', 'results', 'examples', 'responses'] as const)('detects a change to %s', field => {
  const value = typeof first[field] === 'string' ? '0'.repeat(64) : first[field] + 1;
  const newer = packReport(header, [{ ...first, [field]: value }, second], []);
  expect(comparePacks(complete(), newer)).toMatchObject({
    matched: 1, changed: [{ id: first.id, fields: [field] }],
  });
});

it('keeps a sample, a branch run, a Wasm-only run and the other provider separate', () => {
  for (const other of [{ selection: 'sample' }, { selection: 'branches' }, { cli: null }, { family: 'tapa' }] as const) {
    expect(() => comparePacks(complete(), packReport({ ...header, ...other }, [first, second], []))).toThrow();
  }
});

it('rejects invalid metadata, duplicate IDs, missing series and totals that do not match', () => {
  const good = complete();
  for (const invalid of [null, {}, { ...good, programs: 3 }, { ...good, series: [first] },
    { ...good, passed: { ...good.passed, responses: 101 } }, { ...good, series: [first, first] },
    { ...good, failed: [first.id] }, { ...good, comparedWithCli: false }, { ...good, selection: 'quick' },
    { ...good, family: 'other' }, { ...good, family: 'tapa', selection: 'branches' }, { ...good, wasm: '' },
    { ...good, series: [{ ...first, requests: 'not a digest' }, second] },
    { ...good, series: [{ ...first, examples: 0 }, second] }]) {
    expect(() => comparePacks(good, invalid)).toThrow();
  }
});

it('writes a new local report without overwriting a previous run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kit-check-'));
  try {
    const file = join(dir, 'report.json');
    savePackReport(file, complete());
    expect(() => savePackReport(file, packReport(header, [], ['lots']))).toThrow(/EEXIST/);
    const read = JSON.parse(readFileSync(file, 'utf8'));
    expect(read).toEqual(complete());
    expect(comparePacks(read, complete()).matched).toBe(2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
