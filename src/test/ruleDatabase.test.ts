import { afterEach, expect, it, vi } from 'vitest';
import { selectRule } from '../rule-kit/identity';
import { ruleKitChanges } from '../rule-kit/changes';
import { createRuleSearch, engineOrigin, fetchRules, filters, importRows, localPresets, searchIndex, searchable } from '../rules/database';

afterEach(() => vi.unstubAllGlobals());

it('limits live connections to an explicit local development origin', () => {
  const local = 'http://127.0.0.1:5036';
  expect(engineOrigin(local, 'localhost')).toBe(local);
  expect(engineOrigin(local, 'example.com')).toBeNull();
  for (const value of ['http://example.com:80', 'http://localhost:1234/other', 'http://127.0.0.1:1234@evil.com', 'http://localhost:99999', undefined]) {
    expect(engineOrigin(value, '127.0.0.1')).toBeNull();
  }
});

it('uses the live constraint catalog for offline work without creating accepted text', () => {
  const { rows } = localPresets();
  expect(rows).toHaveLength(114);
  expect(rows.filter(filters.kit)).toHaveLength(114);
  expect(rows.filter(filters.solver)).toHaveLength(114);
  expect(rows.every(row => row.binding?.solver === 'solver-kit')).toBe(true);
  expect(rows.every(row => !row.doc)).toBe(true);
  const index = searchIndex(rows.find(r => r.id === 'masyu')!, () => 'ましゅ');
  for (const key of ['マシュ', 'mashu', 'MASYU', 'rule-0004', 'mashu.black-turn']) {
    expect(index).toContain(searchable(key));
  }
});

it('does no indexing for an empty search or for rows outside the current filter', () => {
  const { rows } = localPresets();
  const translate = vi.fn((key: string) => key);
  const search = createRuleSearch(rows, translate);
  expect(search('', 'all', '')).toEqual(rows);
  expect(search('　 \n ', 'solver', '')).toEqual(rows.filter(filters.solver));
  expect(search('マシュ', 'tapa', '')).toEqual([]);
  expect(translate).not.toHaveBeenCalled();
  expect(search('  ＭＡＳＹＵ　rule-0004 ', 'kit', '').map(r => r.id)).toEqual(['masyu']);
  expect(translate).toHaveBeenCalled();
  const keys = translate.mock.calls.map(([key]) => key);
  expect(new Set(keys).size).toBe(keys.length);
  translate.mockClear();
  expect(search('mashu.black-turn', 'kit', '').map(r => r.id)).toEqual(['masyu']);
  expect(translate).not.toHaveBeenCalled();
});

it('keeps localized search terms with their own catalog and preserves result order', () => {
  const { rows } = localPresets();
  const selected = rows.filter(r => r.id === 'masyu' || r.id === 'nurikabe').reverse();
  expect(selected).toHaveLength(2);
  const ja = createRuleSearch(selected, () => '検索テスト');
  const en = createRuleSearch(selected, () => 'English only');
  expect(ja('検索てすと', 'all', '')).toEqual(selected);
  expect(en('検索てすと', 'all', '')).toEqual([]);
  expect(en('English ONLY', 'all', '')).toEqual(selected);
  expect(ja('English ONLY', 'all', '')).toEqual([]);
  const edited = { ...selected[0], id: 'replaced-id' };
  expect(createRuleSearch([edited], () => '')('replaced-id', 'all', '')).toEqual([edited]);
  expect(ja('replaced-id', 'all', '')).toEqual([]);
});

it('loads only rule mappings and handles missing snapshots without exposing credentials', async () => {
  const request = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([{ name: 'fake' }]));
  vi.stubGlobal('fetch', request);
  const signal = new AbortController().signal, origin = 'http://127.0.0.1:5036';
  await expect(fetchRules(origin, signal)).rejects.toThrow('noSnapshot');
  expect(request.mock.calls[0][0].href).toBe(origin + '/api/rules?view=catalog');
  expect(request.mock.calls[0][1]).toMatchObject({ signal, credentials: 'omit', cache: 'no-store', redirect: 'error' });
  expect((await fetchRules(origin, signal)).rows).toEqual([]);
  await expect(fetchRules(origin, signal)).rejects.toThrow('Invalid rule data');
  expect(() => importRows({ records: {} })).toThrow();
});

it('reads the bundled catalog only from this site and rejects empty or unapproved data', async () => {
  const record = { id: 'rule-0086', name: 'Example', ja: '例題', en: null, source: 'puzsq-rules',
    schemaVersion: '0.7.0', corpusHash: 'a'.repeat(64), fetchedAt: '2026-12-16T00:00:00.000Z' };
  const item = { id: null, recordId: record.id, source: 'database', record, ja: ['例題'], en: [],
    editor: null, player: null, solver: null };
  const request = vi.fn().mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([{ ...item, record: { ...record, source: 'other' } }]))
    .mockResolvedValueOnce(new Response('missing', { status: 404 }));
  vi.stubGlobal('fetch', request);
  const signal = new AbortController().signal;
  expect((await fetchRules(null, signal)).rows.map(row => row.key)).toEqual([record.id]);
  expect(request).toHaveBeenCalledWith('/rule-catalog.json',
    { signal, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' });
  await expect(fetchRules(null, signal)).rejects.toThrow('noSnapshot');
  await expect(fetchRules(null, signal)).rejects.toThrow('Invalid rule data');
  await expect(fetchRules(null, signal)).rejects.toThrow('connection');
});

it('separates missing tools from missing solvers and definitions without a matching adapter', () => {
  const rows = localPresets().rows;
  const gaps = rows.flatMap(row => row.changes);
  expect(gaps.filter(change => change.kind === 'solver')).toEqual([]);
  const binding = rows[0].binding!;
  expect(ruleKitChanges(rows[0].key, null, { ...binding, solver: null }))
    .toContainEqual(expect.objectContaining({ kind: 'solver', pid: binding.schema.pid }));
  expect(gaps.filter(change => change.tool)).toEqual([]);
  for (const [pid, tool, expected] of [
    ['ayeheya', 'area-total', 'ayeheya.room-number'],
    ['ayeheya', 'region', 'ayeheya.rooms'],
    ['yajilin', 'unused', 'yajilin.arrow-number'],
    ['nurikabe', 'sea', 'nurikabe.island-numbers'],
    ['sudoku', 'region', 'sudoku.given-numbers'],
    ['sudoku', 'unused', 'sudoku.given-numbers'],
    ['kakuro', 'outside-sum', 'kakuro.clue-cells'],
  ]) {
    const binding = rows.find(row => row.binding?.schema.pid === pid)!.binding!;
    expect(binding.tools.find(t => t.tool === tool)?.targets).toEqual([expected]);
  }
  const [shikaku] = importRows({ source: 'native', id: 'shikaku', recordId: 'rule-0018', ja: ['例'], en: [],
    editor: { tools: ['number'] }, player: { layers: ['border'] }, solver: { genre: 'shikaku' } });
  expect(shikaku.binding).toBeNull();
  expect(shikaku.changes[0]).toMatchObject({ pid: 'shikaku', kind: 'binding' });
});

it('reports embedded inputs, legacy data and missing checks without guessing from names', () => {
  const [unknown] = importRows({ source: 'native', id: 'unknown', recordId: 'rule-9999', ja: ['例'], en: [],
    editor: { tools: ['number', 'new-tool'] }, player: { layers: ['border'] }, solver: { genre: 'unknown' } });
  const changes = ruleKitChanges(unknown.key, unknown.id, null, unknown.doc!, true);
  expect(changes.map(c => c.kind)).toEqual(['program', 'tool']);
  expect(changes[1].tool).toBe('new-tool');
  expect(changes[1].pid).toBeUndefined();
  expect(ruleKitChanges(unknown.key, null, null, { ...unknown.doc!, solver: null, editor: null })[0].kind).toBe('manual');
  const native = localPresets().rows[0].binding!;
  const invalid = { ...native, constraints: [{ ...native.constraints[0], missingChecks: ['requiredCheck'] }] };
  expect(ruleKitChanges('unrelated', null, invalid)).toContainEqual(expect.objectContaining({
    kind: 'validation', checks: ['requiredCheck'],
  }));
});

it('opens each preset by its exact key even when a second size shares the collection', () => {
  const { rows } = localPresets();
  for (const order of [rows, [...rows].reverse()]) {
    for (const row of rows) expect(selectRule(order, row.key)).toBe(row);
    expect(selectRule(order, 'masyu')?.binding?.schema.pid).toBe('mashu');
    expect(selectRule(order, 'pentominous')?.binding?.schema.pid).toBe('pentominous');
    expect(selectRule(order, 'tetrominous')?.binding?.schema.pid).toBe('tetrominous');
    expect(selectRule(order, 'unavailable')).toBeUndefined();
  }
});
