import assert from 'node:assert/strict';

export const suites = new Map();
export function suite(id, route, run, options = {}) {
  assert(!suites.has(id));
  suites.set(id, { route, run, ...options });
}

export const elements = (bytes, layer, kind) => Object.values(JSON.parse(bytes).state[layer][kind]);
