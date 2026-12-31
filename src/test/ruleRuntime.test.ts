import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  combineRuleRuntimes, joinSets, readRuleRuntime, runtimePathFor, runtimeFamily, workbenchFor,
  type Constraint,
} from '../lib/rule-kit';
import { puzzleKitHost } from '../rule-kit/host';
import { attachRuntime, createRuntimeLoader, filters, localPresets } from '../rules/database';

const base: Constraint[] = [{ type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' }];
const shape = (grid: string): Constraint => ({ type: 'rule', rule: { type: 'tapaBoard', grid } });
const cs = [...base, shape('hex')];

function manifest(family: 'engine' | 'tapa', id: string, constraints: Constraint[]) {
  return {
    family, format: 'puzzle-engine/rule-kit', version: 1, examples: 3,
    collection: [{ id, no: 1, author: 'A', category: 'shape' }],
    records: [{
      id, name: 'Sample', source: 'native', ja: ['マスを塗ります。'], en: ['Shade cells.'],
      solver: { genre: id, constraints }, player: { layers: ['shade'] }, editor: { tools: [] },
      examples: { base: 3, variants: 0 },
    }],
  };
}

describe('local constraint providers', () => {
  it('uses the board representation for dispatch, independent of the label and order', () => {
    const first = readRuleRuntime(manifest('engine', 'sample', base), puzzleKitHost);
    const second = readRuleRuntime(manifest('tapa', 'unrelated-label', cs), puzzleKitHost, 'tapa');
    const runtime = combineRuleRuntimes([first, second], puzzleKitHost);
    expect(runtime.index.resolve([...cs].reverse())?.collection?.no).toBe(1);
    expect(runtimePathFor(cs)).toBe('/rule-tapa/kit/index.html');
    expect(runtimeFamily(base)).toBe('engine');
    const view = attachRuntime(localPresets(), runtime);
    expect(view.rows.filter(filters.tapa).map(row => row.id)).toEqual(['unrelated-label']);
    expect(() => joinSets({ name: 'A', constraints: cs }, { name: 'B', constraints: [...base, shape('square')] }))
      .toThrow(/Incompatible/);
  });

  it('rejects crossed manifests, duplicate sets, and a frame for another provider', () => {
    const input = manifest('tapa', 'test', cs);
    expect(() => readRuleRuntime(input, puzzleKitHost)).toThrow(/family/);
    expect(() => readRuleRuntime(manifest('tapa', 'other', base), puzzleKitHost, 'tapa')).toThrow(/provider/);
    const part = readRuleRuntime(input, puzzleKitHost, 'tapa');
    expect(() => combineRuleRuntimes([part, part], puzzleKitHost)).toThrow(/runtime.key/);
    const frame = { contentWindow: { location: { origin: location.origin, pathname: runtimePathFor(cs) },
      ruleKit: { version: 1 } } } as unknown as HTMLIFrameElement;
    expect(workbenchFor(frame, cs).version).toBe(1);
    expect(() => workbenchFor(frame, base)).toThrow();
  });
});

describe('reopening a file with installed rules', () => {
  const engine = manifest('engine', 'first', base);
  const tapa = manifest('tapa', 'hexagonal', cs);
  const signal = new AbortController().signal;
  afterEach(() => vi.unstubAllGlobals());

  it('attaches checks to the displayed runtime once per manifest and view, with an optional Tapa pack', async () => {
    let text = JSON.stringify(engine, null, 2);
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url === '/rule-tapa/manifest.json' ? Response.json(tapa) : new Response(text)));
    const attach = vi.fn();
    const load = createRuntimeLoader(['tapa', 'engine'], attach);
    const first = await load(signal);
    expect(first.complete).toBe(true);
    expect(attach.mock.calls[0][0].runtime).toBe(first.runtime);
    expect(attach.mock.calls[0][0].engineManifest).toBe(text);
    expect(attach.mock.calls[0][0].signal).toBe(signal);
    expect((await load(signal)).runtime).toBe(first.runtime);
    expect(attach).toHaveBeenCalledTimes(1);
    text += '\n';
    const second = await load(signal);
    expect(second.runtime).not.toBe(first.runtime);
    expect(attach.mock.calls[1][0].runtime).toBe(second.runtime);
    expect(attach.mock.calls[1][0].engineManifest).toBe(text);
    const other = await createRuntimeLoader(['engine'], attach)(signal);
    expect(attach.mock.calls[2][0].runtime).toBe(other.runtime);
    expect(other.runtime).not.toBe(second.runtime);
    await createRuntimeLoader(['tapa'], attach)(signal);
    expect(attach).toHaveBeenCalledTimes(3);
  });

  it('does not offer an incomplete installation or cache a failed checker', async () => {
    const attach = vi.fn().mockRejectedValueOnce(Error('missing'));
    const load = createRuntimeLoader(['engine'], attach);
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ ...engine, inputs: 'invalid' }))
      .mockResolvedValueOnce(Response.json(engine))
      .mockResolvedValueOnce(Response.json(engine)));
    expect((await load(signal)).complete).toBe(false);
    expect(attach).not.toHaveBeenCalled();
    const first = await load(signal);
    expect(first.complete).toBe(false);
    expect(first.runtime?.programs.map(p => p.doc.id)).toEqual(['first']);
    const retry = await load(signal);
    expect(retry.complete).toBe(true);
    expect(retry.runtime).not.toBe(first.runtime);
    expect(attach).toHaveBeenCalledTimes(2);
  });

  it('discards an aborted checker without displacing a newer installation', async () => {
    const previous = new AbortController();
    let resume!: () => void;
    let start!: () => void;
    const entered = new Promise<void>(resolve => { start = resolve; });
    const waiting = new Promise<void>(resolve => { resume = resolve; });
    const attach = vi.fn().mockImplementationOnce(() => { start(); return waiting; });
    const load = createRuntimeLoader(['engine'], attach);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(engine)));
    const old = load(previous.signal);
    await entered;
    previous.abort();
    const next = await load(signal);
    resume();
    await expect(old).rejects.toMatchObject({ name: 'AbortError' });
    expect((await load(signal)).runtime).toBe(next.runtime);
    expect(attach).toHaveBeenCalledTimes(2);
  });

  it('refetches both manifests and reuses the index only for identical contents in this view', async () => {
    const load = createRuntimeLoader(['engine', 'tapa']);
    let current = engine;
    const request = vi.fn(async (url: string) => Response.json(url === '/rule-tapa/manifest.json' ? tapa : current));
    vi.stubGlobal('fetch', request);
    const first = await load(signal);
    expect(first.complete).toBe(true);
    expect(first.runtime?.programs.map(p => p.doc.id)).toEqual(['first', 'hexagonal']);
    const same = await load(signal);
    expect(request).toHaveBeenCalledTimes(4);
    for (const name of ['engine', 'tapa']) {
      expect(request).toHaveBeenCalledWith('/rule-' + name + '/manifest.json', {
        signal, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      });
    }
    expect(same.runtime === first.runtime).toBe(true);
    const separate = await createRuntimeLoader(['engine', 'tapa'])(signal);
    expect(separate.runtime === first.runtime).toBe(false);
    current = manifest('engine', 'other', base);
    expect(JSON.stringify(current).length).toBe(JSON.stringify(engine).length);
    const next = await load(signal);
    expect(next.runtime?.programs.map(p => p.doc.id)).toEqual(['other', 'hexagonal']);
    expect(first.runtime?.programs[0].doc.id).toBe('first');
  });

  it('never restores a missing or invalid provider from a previous file', async () => {
    const load = createRuntimeLoader(['engine', 'tapa']);
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json(engine)).mockResolvedValueOnce(Response.json(tapa))
      .mockResolvedValueOnce(Response.json(engine)).mockResolvedValueOnce(Response.json(engine))
      .mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(Response.json(tapa))
      .mockResolvedValueOnce(new Response('{')).mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json(engine)).mockResolvedValueOnce(Response.json(tapa));
    vi.stubGlobal('fetch', request);
    expect((await load(signal)).complete).toBe(true);
    const partial = await load(signal);
    expect(partial.complete).toBe(false);
    expect(partial.runtime?.programs.map(p => p.doc.id)).toEqual(['first']);
    expect((await load(signal)).runtime?.programs.map(p => p.doc.id)).toEqual(['hexagonal']);
    expect(await load(signal)).toEqual({ complete: false, runtime: undefined });
    expect((await load(signal)).complete).toBe(true);
  });

  it('keeps the rest of the catalog usable without caching failed input installations', async () => {
    const load = createRuntimeLoader(['engine']);
    const manifest = { ...engine, inputs: '../external' };
    const request = vi.fn().mockImplementation(() => Promise.resolve(Response.json(manifest)));
    vi.stubGlobal('fetch', request);
    const first = await load(signal);
    expect(first.complete).toBe(false);
    expect(first.runtime?.programs.map(p => p.doc.id)).toEqual(['first']);
    const retry = await load(signal);
    expect(retry.runtime).not.toBe(first.runtime);
    expect(request.mock.calls.map(([url]) => url)).toEqual(Array(2).fill('/rule-engine/manifest.json'));
  });

  it('ignores a late response from a cancelled file selection', async () => {
    const load = createRuntimeLoader(['engine']);
    const controller = new AbortController();
    let release!: (response: Response) => void;
    const held = new Promise<Response>(resolve => { release = resolve; });
    const request = vi.fn().mockReturnValueOnce(held)
      .mockResolvedValueOnce(Response.json(engine)).mockResolvedValueOnce(Response.json(engine));
    vi.stubGlobal('fetch', request);
    const stale = load(controller.signal);
    controller.abort();
    const current = await load(signal);
    release(Response.json(manifest('engine', 'stale', base)));
    await expect(stale).rejects.toMatchObject({ name: 'AbortError' });
    expect((await load(signal)).runtime === current.runtime).toBe(true);
  });
});
