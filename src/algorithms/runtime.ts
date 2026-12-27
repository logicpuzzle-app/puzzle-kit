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
export function hit(kind: 'points' | 'cells' | 'polygon', x: number, y: number, radius: number, sample: ArrayBuffer) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || typeof radius !== 'number') return null;
  try {
    const wasm = kernel ??= instantiate();
    const start = wasm.reserve(sample.byteLength);
    if (!start) return null;
    new Uint8Array(wasm.memory.buffer, start, sample.byteLength).set(new Uint8Array(sample));
    const slot = wasm.hit(kind === 'points' ? 0 : kind === 'cells' ? 1 : 2, x, y, radius);
    return Number.isInteger(slot) && slot >= -1 ? slot : null;
  } catch {
    kernel = undefined;
    return null;
  }
}

/** A rectangular lattice uses eight scalar fields instead of a list of
 * every cell, edge or vertex. Copy the result before any other ABI call. */
export function gridSample(
  kind: number, x: number, y: number, radius: number, fields: readonly number[],
  fractional = false,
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
    if (bytes % 8 || bytes > 64) return null;
    const view = new DataView(wasm.memory.buffer, result, bytes);
    const values: number[] = [];
    for (let offset = 0; offset < bytes; offset += 8) {
      const n = view.getFloat64(offset, true);
      // Frames and pointer distances can be fractional. Their adapters
      // additionally check any slots or flags in those two fields.
      if (fractional && offset < 16 ? !Number.isFinite(n) : !Number.isSafeInteger(n)) return null;
      values.push(n);
    }
    return values;
  } catch {
    kernel = undefined;
    return null;
  }
}
