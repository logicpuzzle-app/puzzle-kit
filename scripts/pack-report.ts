import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

export interface PackHeader {
  family: 'tapa' | 'engine';
  selection: 'sample' | 'all' | 'branches';
  programs: number;
  manifest: string;
  wasm: string;
  cli: string | null;
}

export interface PackSeries {
  id: string;
  examples: number;
  responses: number;
  data: string;
  requests: string;
  results: string;
}

function count(series: PackSeries[]) {
  return {
    programs: series.length,
    examples: series.reduce((n, row) => n + row.examples, 0),
    responses: series.reduce((n, row) => n + row.responses, 0),
  };
}

export function packReport(header: PackHeader, series: PackSeries[], failed: string[]) {
  const passed = count(series);
  const status = failed.length ? 'failed' : header.programs === passed.programs ? 'complete' : 'partial';
  return { ...header, status, passed, comparedWithCli: header.cli !== null && series.length > 0, failed, series };
}

type PackReport = ReturnType<typeof packReport>;

export function savePackReport(file: string, report: PackReport) {
  writeFileSync(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
}

const hash = (s: unknown) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;

function checked(value: unknown) {
  assert(value && typeof value === 'object', 'Expected a pack report');
  const r = value as PackReport;
  assert(r.status === 'complete' && Array.isArray(r.failed) && !r.failed.length, 'Incomplete pack check');
  assert(r.family === 'engine' || r.family === 'tapa', 'Invalid provider');
  assert(r.selection === 'all' || r.selection === 'sample' || (r.selection === 'branches' && r.family === 'engine'),
    'Invalid example selection');
  assert(hash(r.manifest) && hash(r.wasm) && (r.cli === null || hash(r.cli)), 'Invalid provider fingerprint');
  assert.equal(r.comparedWithCli, r.cli !== null, 'Inconsistent CLI comparison');
  assert(positive(r.programs) && Array.isArray(r.series) && r.series.length === r.programs, 'Missing series');
  const byId = new Map<string, PackSeries>();
  for (const row of r.series) {
    assert(row && typeof row.id === 'string' && row.id && !byId.has(row.id), 'Missing or duplicate program ID');
    assert(positive(row.examples) && positive(row.responses), 'Invalid example or response count');
    assert(hash(row.data) && hash(row.requests) && hash(row.results), 'Invalid series fingerprint');
    byId.set(row.id, row);
  }
  assert.deepEqual(r.passed, count(r.series), 'Inconsistent totals');
  return { report: r, byId };
}

const inputs = ['manifest', 'wasm', 'cli'] as const;
const fields = ['examples', 'responses', 'data', 'requests', 'results'] as const;

export function comparePacks(before: unknown, after: unknown) {
  const a = checked(before);
  const b = checked(after);
  for (const key of ['family', 'selection', 'comparedWithCli'] as const) {
    assert.equal(a.report[key], b.report[key], 'Different ' + key);
  }
  const inputsChanged = inputs.filter(key => a.report[key] !== b.report[key]);
  const added = [...b.byId.keys()].filter(id => !a.byId.has(id));
  const removed: string[] = [];
  const changed = [];
  for (const [id, previous] of a.byId) {
    const current = b.byId.get(id);
    if (!current) removed.push(id);
    else {
      const differences = fields.filter(key => previous[key] !== current[key]);
      if (differences.length) changed.push({ id, fields: differences });
    }
  }
  return {
    family: a.report.family, selection: a.report.selection, comparedWithCli: a.report.comparedWithCli,
    matched: a.byId.size - removed.length - changed.length, inputsChanged, added, removed, changed,
  };
}

if (import.meta.main) {
  const files = process.argv.slice(2);
  assert(files.length === 2, 'Usage: npm run compare:packs -- BEFORE.json AFTER.json');
  const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
  const result = comparePacks(read(files[0]), read(files[1]));
  console.log(JSON.stringify(result, null, 2));
  if (result.removed.length || result.changed.length) process.exitCode = 1;
}
