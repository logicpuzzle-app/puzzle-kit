import LZString from 'lz-string';
import { expect, it } from 'vitest';
import { compressStorageText } from '../utils/storageCompression';
import { decodeStorageJson, encodeStorageJson } from '../utils/storageJson';

function compare(text: string) {
  const data = compressStorageText(text);
  expect(data).toBe(LZString.compressToUTF16(text));
  expect(LZString.decompressFromUTF16(data)).toBe(text);
}

it('keeps the end marker, 15-bit padding and both literal widths of lz-string', () => {
  const sample = 'A\u0000AA\u00ff\u0100◇\u0000日本語𠮷🔲\ud800B\udfffABABAB'.repeat(3);
  for (let end = 0; end <= sample.length; end++) compare(sample.slice(0, end));
  compare('0'.repeat(65536));
});

it('preserves the legacy stream for dictionary property names', () => {
  compare('__proto__'.repeat(512));
  compare('constructor toString hasOwnProperty'.repeat(512));
});

it('keeps every UTF-16 unit across dictionary growth, collisions and output blocks', () => {
  const units = Array.from({ length: 65536 }, (_, i) => String.fromCharCode(i)).join('');
  compare(units + units);
});

it('retains the storage threshold and the exact compressed snapshot for old readers', () => {
  const limit = 256 * 1024;
  const text = 'x'.repeat(limit - 2);
  expect(encodeStorageJson(text)).toBe(JSON.stringify(text));
  const next = text + 'x';
  const stored = encodeStorageJson(next);
  expect(stored).toBe(JSON.stringify({
    encoding: 'puzzle-kit-storage-json-lz-utf16-v1',
    data: LZString.compressToUTF16(JSON.stringify(next)),
  }));
  expect(decodeStorageJson(stored)).toBe(next);
  expect(decodeStorageJson(JSON.stringify(next))).toBe(next);
});

it('keeps plain JSON if the complete envelope would enlarge a large snapshot', () => {
  // Distinct pairs avoid reusing the same run, even when units recur.
  const raw = Array.from({ length: 4 * 32768 }, (_, i) =>
    String.fromCharCode(0x4000 + i % 32768, 0x4000 + Math.floor(i / 32768))).join('');
  const json = JSON.stringify(raw);
  expect(json.length).toBeGreaterThan(256 * 1024);
  expect(compressStorageText(json).length).toBeGreaterThan(json.length);
  expect(encodeStorageJson(raw)).toBe(json);
});
