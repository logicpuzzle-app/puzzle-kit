import { installedInputs } from '../rule-kit/shared/profile';
import type { ProgramBoardPlan } from '../rule-kit/boardPlan';
import { nativeShape } from '../rule-kit/nativeProgram';
import { combineRuleRuntimes, runtimeFamily, readRuleRuntime, structuralKey, type InstalledProgram, type RuleRuntime, type RuntimeFamily } from '../lib/rule-kit';
import { listRulePresets, parseRuleCatalog, resolveRule, ruleKitChanges, type RuleBinding, type RuleDocument, type RuleKitChange } from '../lib/rule-kit';
import { puzzleKitHost } from '../rule-kit/host';

export interface RuleRow {
  key: string;
  id: string | null;
  binding: RuleBinding | null;
  doc: RuleDocument | null;
  changes: RuleKitChange[];
  program?: InstalledProgram;
  board?: ProgramBoardPlan;
  variantRoot?: string;
  variantCount?: number;
}

export interface RuleSnapshot {
  source: 'local' | 'engine' | 'file' | 'bundle';
  runtime?: RuleRuntime;
  filename?: string;
  rows: RuleRow[];
}

export function localPresets(): RuleSnapshot {
  return { source: 'local', rows: listRulePresets(puzzleKitHost).map(({ recordId, id, binding }) =>
    ({ key: recordId, id, binding, doc: null, changes: ruleKitChanges(recordId, id, binding) })) };
}

/** Older Tapa exports can only check the description, count and puzzle format. */
export function numberedExamples({ board, program }: RuleRow, canVerify: boolean) {
  if (!board || !program || !program.examples.base) return 0;
  if (board.ring && program.collection)
    return canVerify || !program.collection.examplesFile ? program.examples.base : 0;
  return program.exampleDigest && canVerify ? program.examples.base : 0;
}

export function importRows(input: unknown): RuleRow[] {
  return parseRuleCatalog(input).map(doc => {
    const binding = resolveRule(doc, puzzleKitHost);
    const changes = ruleKitChanges(doc.key, doc.id, binding, doc);
    return { key: doc.key, id: doc.id, doc, binding, changes };
  });
}

async function fetchManifest(signal: AbortSignal, family: RuntimeFamily) {
  const response = await fetch(family === 'tapa' ? '/rule-tapa/manifest.json' : '/rule-engine/manifest.json', {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('runtime');
  if (Number(response.headers.get('content-length')) > maxBytes) throw Error('size');
  return response.text();
}

/** Supplied by the application, never by an imported catalog or board.
 * The signal covers installation only. Per-board requests have their own
 * lifetime. Check the manifest before attaching any program bindings. */
export type InstallProgramChecks = (input: {
  readonly runtime: RuleRuntime;
  readonly engineManifest: string;
  readonly signal: AbortSignal;
}) => void | Promise<void>;

/** Recheck the installation on every open. Only identical, complete responses
 * in this view can share an index. A file never supplies an executable pack. */
export function createRuntimeLoader(providers: readonly RuntimeFamily[], installChecks?: InstallProgramChecks) {
  const families = [...providers];
  let cached: { sources: string[]; runtime: RuleRuntime } | undefined;
  return async (signal: AbortSignal) => {
    const results = await Promise.allSettled(families.map(family => fetchManifest(signal, family)));
    signal.throwIfAborted();
    const last = cached;
    if (last && results.every((r, i) => r.status === 'fulfilled' && r.value === last.sources[i])) {
      return { runtime: last.runtime, complete: true };
    }
    cached = undefined;
    let hasVocabulary = true;
    const parts: RuleRuntime[] = [], sources: string[] = [];
    for (const [i, result] of results.entries()) {
      if (result.status !== 'fulfilled') continue;
      try {
        const data = JSON.parse(result.value);
        let inputs;
        if (families[i] === 'engine' && data?.inputs !== undefined) {
          // Fixed same-origin pack path. A missing or stale vocabulary only
          // affects boards requiring it, never the rest of the catalog.
          if (typeof data.inputs === 'string' && /^[a-f0-9]{64}$/.test(data.inputs)) {
            const url = '/rule-engine/kit/inputs.js?v=' + data.inputs;
            const module: unknown = await import(/* @vite-ignore */ url).catch(() => undefined);
            if (installedInputs(module, data.inputs)) inputs = module;
          }
          if (!inputs) hasVocabulary = false;
        }
        parts.push(readRuleRuntime(data, puzzleKitHost, families[i], inputs));
        sources.push(result.value);
      } catch {
        // A bad optional pack must not hide a valid one.
        continue;
      }
    }
    signal.throwIfAborted();
    const complete = hasVocabulary && parts.length === families.length;
    const runtime = parts.length ? combineRuleRuntimes(parts, puzzleKitHost) : undefined;
    const engine = families.indexOf('engine');
    if (installChecks && complete && runtime && engine >= 0) {
      try {
        await installChecks({ runtime, engineManifest: sources[engine], signal });
      } catch {
        signal.throwIfAborted();
        // Keep the installed editors available. A retry must not reuse a
        // runtime whose optional checks failed to initialize.
        return { runtime, complete: false };
      }
      signal.throwIfAborted();
    }
    if (complete && runtime && sources.every(s => s.length <= maxBytes)) cached = { sources, runtime };
    return { runtime, complete };
  };
}

function installedBoard(doc: RuleDocument, program: InstalledProgram, runtime: RuleRuntime) {
  const preset = resolveRule(doc, puzzleKitHost, runtime.adapters);
  const canRun = (runtimeFamily(program.constraints) === 'engine' || !!program.board?.ring) && !!nativeShape(program.constraints);
  const binding = preset && canRun ? { ...preset, solver: 'rule-engine' as const, solverChecked: true } : preset;
  const board = !binding && canRun ? program.board : undefined;
  const changes = board ? [] : ruleKitChanges(doc.key, doc.id, binding, doc, true);
  return { binding, board, changes, program };
}

// Only used after the complete, duplicate-free sets have matched. The JSON
// pointers refer to array slots in one document. Keep the file's own order.
function documentConstraintRefs(doc: RuleDocument, installed: RuleDocument): RuleDocument['constraintRefs'] {
  const source = installed.solver?.constraints;
  const target = doc.solver?.constraints;
  if (doc === installed || !source || !target || !installed.constraintRefs) return doc.constraintRefs;

  const byMember = new Map(target.map((c, i) => [structuralKey(c), '/constraints/' + i]));
  const pointers = new Map(source.map((c, i) => ['/constraints/' + i, byMember.get(structuralKey(c))]));
  const refs = { ...doc.constraintRefs };
  for (const lang of ['ja', 'en'] as const) {
    const lines = installed.constraintRefs[lang];
    if (!lines || structuralKey(doc[lang]) !== structuralKey(installed[lang])) continue;
    refs[lang] = lines.map(line => line.map(key => {
      const match = pointers.get(key);
      if (!match) throw new Error('Invalid rule data (constraintRefs.member)');
      return match;
    }));
  }
  return refs.ja || refs.en ? refs : undefined;
}

/** An explicit file import remains a view of that file. The normal catalog
 * includes both the database and local definitions missing from that DB. */
export function attachRuntime(snapshot: RuleSnapshot, runtime?: RuleRuntime): RuleSnapshot {
  if (!runtime) return snapshot;
  const installed = new Map(runtime.programs.map(p => [p.doc.key, p]));
  const rows = snapshot.rows.map((row): RuleRow => {
    const doc = row.doc;
    const matched = doc?.solver?.constraints
      ? runtime.index.resolve(doc.solver.constraints) : !doc ? installed.get(row.key) : undefined;
    if (!matched || doc?.puzzleSpecific || doc?.variants.length) return row;
    // Preserve the old program and its references in imported documents. Only
    // the installed pack supplies the executable set and example counts.
    const program: InstalledProgram = matched.previous && doc?.solver?.constraints?.some(c => c.type === 'relation')
      ? { name: matched.name, doc, constraints: matched.previous.constraints, examples: matched.examples }
      : matched;
    const resolved = doc ?? program.doc;
    const constraintRefs = documentConstraintRefs(resolved, program.doc);
    return { ...row, ...installedBoard(resolved, program, runtime),
      doc: { ...resolved, constraintRefs, examples: program.examples } };
  });
  if (snapshot.source !== 'file') {
    const keys = new Set(rows.map(row => row.key));
    for (const program of runtime.programs) {
      const { doc } = program;
      if (keys.has(doc.key)) continue;
      rows.push({ key: doc.key, id: doc.id, doc, ...installedBoard(doc, program, runtime) });
    }
  }
  // A file may include only the previous set. The installed palette is
  // available even if the current definition is outside that file.
  const covered = new Set(runtime.programs.flatMap(p => p.board && nativeShape(p.constraints) ?
    p.constraints.flatMap(c => c.type === 'tool' ? [c.tool] : []) : []));
  for (const row of rows) if (row.program && !row.binding) {
    row.changes = row.changes.filter(c => c.kind !== 'tool' || !c.tool || !covered.has(c.tool));
  }
  return { ...snapshot, source: snapshot.source === 'local' ? 'bundle' : snapshot.source, runtime, rows };
}

export function engineOrigin(value: unknown, hostname: string) {
  if (typeof value !== 'string' || !['127.0.0.1', 'localhost', '[::1]'].includes(hostname) ||
      !/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(value)) return null;
  try {
    return new URL(value).origin === value ? value : null;
  } catch {
    return null;
  }
}

export const maxBytes = 16 * 1024 * 1024;

export async function fetchRules(origin: string | null, signal: AbortSignal): Promise<RuleSnapshot> {
  const url = origin === null ? '/rule-catalog.json' : new URL('/api/rules?view=catalog', origin);
  const response = await fetch(url, {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (response.status === 204) throw new Error('noSnapshot');
  if (!response.ok) throw new Error('connection');
  if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('size');
  const rows = importRows(await response.json());
  if (origin === null && !rows.length) throw new Error('noSnapshot');
  if (rows.some(row => !row.doc?.record)) throw new Error('invalid');
  return { source: 'engine', rows };
}

export function searchable(value: string) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
}

export function searchIndex({ doc, binding, key, id, changes, program }: RuleRow, translate: (key: string) => string) {
  const entry = program?.collection;
  return searchable([key, id, doc?.name, entry?.author, entry?.category,
    entry && '#' + entry.no, entry && translate('ruleDb.category.' + entry.category), doc?.enName, doc?.record?.name, doc?.record?.ja, doc?.record?.en,
    ...doc?.solver?.constraints?.map(c => JSON.stringify(c)) ?? [],
    ...(doc?.ja ?? []), ...(doc?.en ?? []), ...(doc?.editor?.tools ?? []), ...(doc?.player?.layers ?? []),
    ...doc?.elements.map(e => JSON.stringify(e.value)) ?? [],
    binding?.schema.pid, binding?.schema.name, binding && translate(binding.schema.nameKey),
    ...binding?.tools.flatMap(({ tool }) => [tool, translate('ruleDb.tool.' + tool)]) ?? [],
    ...changes.flatMap(change => [change.pid, change.tool, ...change.checks ?? [], translate('ruleDb.change.' + change.kind)]),
    ...(binding?.constraints.flatMap(({ rule }) => [rule.id, translate(rule.title), ...rule.pzpr?.checklist ?? []]) ?? []),
  ].filter(Boolean).join(' '));
}

export const filters = {
  all: () => true,
  kit: (row: RuleRow) => !!row.program || !!row.binding,
  program: (row: RuleRow) => !!row.program,
  tapa: (row: RuleRow) => !!row.program?.collection,
  withVariants: (row: RuleRow) => !!row.variantCount,
  builtin: (row: RuleRow) => !!row.binding || !!row.board,
  solver: (row: RuleRow) => !!row.program || !!row.binding?.solver,
  changes: (row: RuleRow) => !!row.changes.length,
  engineOnly: (row: RuleRow) => !!row.doc?.solver && !row.binding && !row.program,
  elements: (row: RuleRow) => row.doc?.source === 'elements',
  native: (row: RuleRow) => row.doc?.source === 'native',
  manualFilter: (row: RuleRow) => !!row.doc && !row.binding && !row.program,
};

export type RuleFilter = keyof typeof filters;

/** Keep the index local to this catalog and language. A direct link or a
 * filter without search words needs no translated terms at all. */
export function createRuleSearch(rows: RuleRow[], translate: (key: string) => string) {
  const index = new Map<RuleRow, string>();
  const labels = new Map<string, string>();
  function label(key: string) {
    let text = labels.get(key);
    if (text === undefined) {
      text = translate(key);
      labels.set(key, text);
    }
    return text;
  }
  return (query: string, filter: RuleFilter, category: string) => {
    const words = searchable(query).split(/\s+/).filter(Boolean);
    if (!words.length && filter === 'all') return rows;
    return rows.filter(row => {
      if (!filters[filter](row) || (filter === 'tapa' && category && row.program?.collection?.category !== category)) return false;
      if (!words.length) return true;
      const terms = index.get(row) ?? searchIndex(row, label);
      index.set(row, terms);
      return words.every(word => terms.includes(word));
    });
  };
}
