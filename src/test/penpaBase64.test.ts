import { afterEach, expect, it, vi } from 'vitest';
import { Buffer as nodeBuffer } from 'node:buffer';
import fixture from '../../e2e/fixtures/penpa-battleships.url.txt?raw';
import { parsePenpaUrl } from '../utils/penpaCompat';

const url = fixture.trim();
const encoded = url.split('&p=')[1];
const query = 'https://example.com/?p=';
const safe = encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Restore Node's globals before returning control to the runner.
function read(value: string, buffer?: unknown, browser = true) {
  vi.stubGlobal('Buffer', buffer);
  if (!browser) vi.stubGlobal('atob', undefined);
  try {
    const parsed = parsePenpaUrl(value);
    if (!parsed) return null;
    return [
      Object.keys(parsed.state.problem.symbols).length,
      Object.keys(parsed.state.answer.symbols).length,
    ];
  } finally {
    vi.unstubAllGlobals();
  }
}

it.each([
  ['no shim', undefined],
  ['missing from', {}],
  ['non-callable from', { from: true }],
  ['unimplemented from', { from: () => { throw new Error('not implemented'); } }],
] as const)('imports a compressed Penpa document with browser atob and %s', (_, shim) => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(read(url, shim)).toEqual([24, 8]);
  expect(read(query + safe, shim)).toEqual([24, 8]);
  expect(error).not.toHaveBeenCalled();
});

it('preserves plus in a query and handles escaped line breaks before padding', () => {
  expect(encoded).toContain('+');
  expect(read(query + encoded)).toEqual([24, 8]);
  expect(read(query + encodeURIComponent(safe.slice(0, 12) + '\r\n' + safe.slice(12)))).toEqual([24, 8]);
});

it('supports a Buffer-only runtime with standard and URL-safe payloads', () => {
  expect(read(url, nodeBuffer, false)).toEqual([24, 8]);
  expect(read(query + safe, nodeBuffer, false)).toEqual([24, 8]);
});

it('rejects an invalid or undecodable payload without throwing out of the parser', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(read(query + 'A!!!', {})).toBeNull();
  expect(read(url, {}, false)).toBeNull();
  expect(error).toHaveBeenCalled();
});
