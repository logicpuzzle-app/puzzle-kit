import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { RuntimeFamily } from '../src/rule-kit/runtime';
import type { Constraint } from '../src/rule-kit/sets';

const local = createRequire(import.meta.url);
export type Request = { op: string; constraints: readonly Constraint[]; puzzle?: unknown };
type Invoke = (request: Request) => unknown;

interface EngineAPI {
  _malloc(size: number): number;
  _free(ptr: number): void;
  _kgen_call(ptr: number, length: number): number;
  HEAPU8: Uint8Array;
}

// Exercise the same length-prefixed buffer contract as solver.worker.js.
// The provider owns the result and may grow the heap during the call.
function engineInvoke(api: EngineAPI): Invoke {
  return request => {
    const bytes = new TextEncoder().encode(JSON.stringify(request));
    const ptr = api._malloc(bytes.byteLength);
    let out: number;
    try {
      api.HEAPU8.set(bytes, ptr);
      out = api._kgen_call(ptr, bytes.byteLength);
    } finally {
      api._free(ptr);
    }
    const heap = api.HEAPU8;
    const length = new DataView(heap.buffer).getUint32(out, true);
    assert(out + 4 + length <= heap.length, 'Invalid engine reply');
    return JSON.parse(new TextDecoder().decode(heap.subarray(out + 4, out + 4 + length)));
  };
}

export async function loadWasm(dir: string, family: RuntimeFamily, name: string, bytes: Buffer<ArrayBuffer>): Promise<Invoke> {
  const { default: make } = local(join(dir, 'js/wasm', name + '.js'));
  const module = await WebAssembly.compile(bytes);
  const api = await make({
    instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) {
      const instance = new WebAssembly.Instance(module, imports);
      done(instance);
      return instance.exports;
    },
  });
  if (family === 'engine') return engineInvoke(api);
  const { invokeWasm } = local(join(dir, 'js/kit/wasm.js'));
  return request => invokeWasm(api, request);
}

export interface Exchange {
  number: number;
  request: Request;
  result: unknown;
}

export function compare(exchanges: Exchange[], cli: string, family: RuntimeFamily) {
  const lines = execFileSync(cli, [family === 'engine' ? 'request' : 'call'], {
    input: exchanges.map(entry => JSON.stringify(entry.request)).join('\n') + '\n',
    encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024,
  }).trim().split('\n');
  assert.equal(lines.length, exchanges.length, 'Unexpected CLI response count');
  exchanges.forEach(({ number, request, result }, i) =>
    assert.deepEqual(JSON.parse(lines[i]), result, 'CLI mismatch #' + number + ' ' + request.op));
}
