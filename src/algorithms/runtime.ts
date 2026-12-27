import { wasmBytes } from './bytes.js';

interface Kernel {
  memory: WebAssembly.Memory;
  reserve(length: number): number;
  hit(kind: number, x: number, y: number, radius: number): number;
  grid(kind: number, x: number, y: number, radius: number): number;
  run(): number;
  result_len(): number;
}

let kernel: Kernel | undefined;

function instantiate(): Kernel {
  const raw = atob(wasmBytes);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes));
  return instance.exports as unknown as Kernel;
}

/**
 * The synchronous validator API also works in a Worker and in the ESM
 * package. Only the WASM instance is reused, never a board or a result.
 * Failed compilation, malformed data and a trap are all unavailable.
 */
export function algorithm<T>(request: object): T | null {
  try {
    const input = new TextEncoder().encode(JSON.stringify(request));
    const wasm = kernel ??= instantiate();
    const start = wasm.reserve(input.length);
    if (!start) return null;
    new Uint8Array(wasm.memory.buffer, start, input.length).set(input);
    const result = wasm.run();
    if (!result) return null;
    // Every call may have grown memory and detached an older view.
    const output = new Uint8Array(wasm.memory.buffer, result, wasm.result_len());
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(output)) as T;
  } catch {
    kernel = undefined;
    return null;
  }
}

/** Copy a complete little-endian sample in one call. Building the view
 * outside of WASM keeps even a nested query from reusing a live buffer. */
export function hit(kind: 'points' | 'cells' | 'polygon' | 'single', x: number, y: number, radius: number, sample: ArrayBuffer) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || typeof radius !== 'number') return null;
  try {
    const wasm = kernel ??= instantiate();
    const start = wasm.reserve(sample.byteLength);
    if (!start) return null;
    new Uint8Array(wasm.memory.buffer, start, sample.byteLength).set(new Uint8Array(sample));
    const slot = wasm.hit(kind === 'points' ? 0 : kind === 'cells' ? 1 : kind === 'polygon' ? 2 : 3, x, y, radius);
    return Number.isInteger(slot) && slot >= -1 ? slot : null;
  } catch {
    kernel = undefined;
    return null;
  }
}

/** Each lattice sample uses eight scalar fields. Copy results, including
 * variable-length rows of generated points, before any other ABI call. */
export function gridSample(
  kind: number, x: number, y: number, radius: number, fields: readonly number[],
  output: 'slots' | 'pair' | 'pixels' | 'records' = 'slots',
) {
  if (fields.length !== 8 || !fields.every(Number.isFinite) || !Number.isFinite(x) ||
      !Number.isFinite(y) || typeof radius !== 'number') return null;
  try {
    const wasm = kernel ??= instantiate();
    const start = wasm.reserve(64);
    if (!start) return null;
    const input = new DataView(wasm.memory.buffer, start, 64);
    for (let i = 0; i < fields.length; i++) input.setFloat64(i * 8, fields[i], true);
    const result = wasm.grid(kind, x, y, radius);
    if (!result) return null;
    const bytes = wasm.result_len();
    const maxBytes = kind === 58 ? 1793 * 8 : kind === 53 ? 769 * 8 : output === 'records' ? 16 * 1024 * 1024 : kind === 35 || kind === 36 ? 96 : 64;
    if (bytes % 8 || bytes > maxBytes) return null;
    const view = new DataView(wasm.memory.buffer, result, bytes);
    const values = new Array<number>(bytes / 8);
    for (let offset = 0; offset < bytes; offset += 8) {
      const n = view.getFloat64(offset, true);
      const integer = output === 'slots' || (output === 'pair' && offset >= 16);
      if (integer ? !Number.isSafeInteger(n) : !Number.isFinite(n)) return null;
      values[offset / 8] = n;
    }
    return values;
  } catch {
    kernel = undefined;
    return null;
  }
}
