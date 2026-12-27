/** A pair of live endpoints of one kind on one board. No ordering or
 * encoding of the two opaque IDs is needed. */
export type EndpointPair = readonly [string, string];

export const pair = (a: string, b: string): EndpointPair => [a, b];

export function samePair(x: EndpointPair | undefined, y: EndpointPair): boolean {
  return x !== undefined && ((x[0] === y[0] && x[1] === y[1]) || (x[0] === y[1] && x[1] === y[0]));
}

/** Scope each index to one request and one kind of endpoint. Iteration
 * retains first insertion order across all endpoints, including when the
 * same pair is updated with the opposite orientation. */
export class PairMap<V> {
  private readonly rows = new Map<string, Map<string, EndpointPair>>();
  private readonly entries = new Map<EndpointPair, V>();

  private find([a, b]: EndpointPair) {
    return this.rows.get(a)?.get(b) ?? this.rows.get(b)?.get(a);
  }

  has(key: EndpointPair) { return this.find(key) !== undefined; }
  get(key: EndpointPair) {
    const found = this.find(key);
    return found && this.entries.get(found);
  }

  set(key: EndpointPair, value: V) {
    let stored = this.find(key);
    if (!stored) {
      const [a, b] = key;
      let row = this.rows.get(a);
      if (!row) this.rows.set(a, row = new Map());
      stored = Object.freeze(pair(a, b));
      row.set(b, stored);
    }
    this.entries.set(stored, value);
  }

  get size() { return this.entries.size; }
  keys() { return this.entries.keys(); }
  values() { return this.entries.values(); }
  [Symbol.iterator]() { return this.entries.entries(); }
}

export class PairSet {
  private readonly index = new PairMap<true>();

  constructor(entries?: Iterable<EndpointPair>) {
    if (entries) for (const key of entries) this.add(key);
  }

  add(key: EndpointPair) { this.index.set(key, true); }
  has(key: EndpointPair) { return this.index.has(key); }
  get size() { return this.index.size; }
  [Symbol.iterator]() { return this.index.keys(); }
}
