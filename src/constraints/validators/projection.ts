import { algorithm } from '../../algorithms/runtime.js';
import { slots } from '../../algorithms/slots.js';
import { lattice, type Lattice } from '../helpers/lattice';
import { litsReferenceMode, type LitsContext } from '../helpers/litsBorders';
import type { CheckResult, Checklist } from './core';

export type FireBend = 'ul' | 'ur' | 'dl' | 'dr' | 'ulDr' | 'urDl';

interface Output {
  arrivals?: [number, number][];
  bends?: [number, FireBend][];
  checks: Record<string, Omit<CheckResult, 'elements'> & { elements?: number[] }>;
  highlights?: number[];
}

type Scope = NonNullable<ReturnType<typeof slots>>;

/** Error indexes have an explicit kind. A missing result or index must never
 * be converted into a pass or looked up in a second collection. */
export function report(request: object, scopeFor: (name: string) => Scope) {
  const output = algorithm<Output>(request);
  if (!output) return null;
  const checks = new Map<string, CheckResult>();
  for (const [name, check] of Object.entries(output.checks)) {
    const { elements, ...status } = check;
    if (!elements) checks.set(name, status);
    else {
      const ids = scopeFor(name).resolve(elements);
      if (!ids) return null;
      checks.set(name, { ...status, elements: ids });
    }
  }
  return { checks, highlights: output.highlights ?? [], bends: output.bends, arrivals: output.arrivals };
}

export interface View {
  b: Lattice;
  ctx: LitsContext;
  index: (id: string) => number;
  indices: (ids: Iterable<string>) => number[];
  groups: (groups: Iterable<string[]>) => number[][];
  pairs: <T>(entries: ReadonlyMap<string, T>) => [number, T][];
}

export type Project = (view: View) => object | null;
const unresolved = Symbol('unresolved cell');

/** Resolve positions through the selected view, including holes, margins
 * and reordered topology. No record key or entity ID is sent to WASM. */
export function cellReport(ctx: LitsContext, project: Project) {
  const b = lattice({ ...ctx, referenceMode: litsReferenceMode(ctx) });
  const scope = b && slots(b.cells.keys());
  if (!b || !scope) return null;
  function index(id: string) {
    const n = scope!.byId.get(id);
    if (n === undefined) throw unresolved;
    return n;
  }
  const indices = (ids: Iterable<string>) => Array.from(ids, index);
  try {
    const rules = project({ ctx, b, index, indices,
      groups: groups => Array.from(groups, indices),
      pairs: entries => Array.from(entries, ([id, v]) => [index(id), v]),
    });
    if (!rules) return null;
    const cells = Array.from(b.cells.values(), c => [c.row - b.top, c.col - b.left, indices(c.neighbors)]);
    const board = { height: b.h, width: b.w, cells };
    const result = report({ validate: { board, rules } }, () => scope);
    const highlights = result && scope.resolve(result.highlights);
    if (!result || !highlights) return null;
    if (result.arrivals) {
      const arrivals = new Map<string, number>();
      for (const [slot, rank] of result.arrivals) {
        const id = scope.resolve([slot])?.[0];
        if (id === undefined || arrivals.has(id)) return null;
        arrivals.set(id, rank);
      }
      return { checks: result.checks, highlights, arrivals };
    }
    if (!result.bends) return { checks: result.checks, highlights };
    const bends = new Map<string, FireBend>();
    for (const [slot, bend] of result.bends) {
      const id = scope.resolve([slot])?.[0];
      if (id === undefined || bends.has(id)) return null;
      bends.set(id, bend);
    }
    return { checks: result.checks, highlights, bends };
  } catch (error) {
    if (error !== unresolved) throw error;
    return null;
  }
}

export const checklist = (project: Project): Checklist => ctx => cellReport(ctx, project)?.checks ?? null;

export const runValues = (values: readonly (number | string)[]) => values.map(n => n === '?' ? -1 : n);

export function numbers(labels: Map<string, string> | null, pattern: RegExp) {
  if (!labels) return null;
  const result = new Map<string, number>();
  for (const [id, text] of labels) {
    if (!pattern.test(text)) return null;
    const value = text === '?' ? -1 : text === '○' ? -2 : Number(text);
    if (!Number.isSafeInteger(value)) return null;
    result.set(id, value);
  }
  return result;
}

export function circles({ ctx, b }: View) {
  const result = new Set<string>();
  for (const symbol of Object.values(ctx.puzzle.answer.symbols)) {
    if (symbol.symbolType !== 'circle' || symbol.pointType && symbol.pointType !== 'cell') continue;
    if (!b.cells.has(symbol.cellId) || result.has(symbol.cellId)) return null;
    result.add(symbol.cellId);
  }
  return result;
}
