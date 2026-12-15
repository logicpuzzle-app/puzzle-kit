import { afterEach, expect, it, vi } from 'vitest';
import { engineOrigin, fetchRules, filters, importRows, localPresets, searchIndex, searchable } from '../rules/database';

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
  expect(rows).toHaveLength(24);
  expect(rows.filter(filters.kit)).toHaveLength(24);
  expect(rows.filter(filters.solver)).toHaveLength(14);
  expect(rows.every(row => !row.doc)).toBe(true);
  const index = searchIndex(rows.find(r => r.id === 'masyu')!, () => 'ましゅ');
  for (const key of ['マシュ', 'mashu', 'MASYU', 'rule-0004', 'mashu.black-turn']) {
    expect(index).toContain(searchable(key));
  }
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

it('separates missing tools from missing solvers and unregistered schemas', () => {
  const rows = localPresets().rows;
  const gaps = rows.flatMap(row => row.changes);
  expect(gaps.filter(change => change.kind === 'solver').map(change => change.pid).sort())
    .toEqual(['fillomino', 'hashikake', 'hitori', 'kakuro', 'nonogram', 'numlin', 'shikaku', 'simplegako', 'sudoku', 'tapa']);
  expect(gaps.filter(change => change.tool).map(change => [change.pid, change.tool])).toEqual([
    ['yajilin', 'unused'], ['nurikabe', 'sea'], ['sudoku', 'region'], ['sudoku', 'unused'], ['kakuro', 'outside-sum'],
  ]);
  const [shikaku] = importRows({ source: 'native', id: 'shikaku', recordId: 'rule-0018', ja: ['例'], en: [],
    editor: { tools: ['number'] }, player: { layers: ['border'] }, solver: { genre: 'shikaku' } });
  expect(shikaku.binding).toBeNull();
  expect(shikaku.changes[0]).toMatchObject({ pid: 'shikaku', kind: 'register' });
});
