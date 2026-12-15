import { listRulePresets, parseRuleCatalog, resolveRule, ruleKitChanges, type RuleBinding, type RuleDocument, type RuleKitChange } from '../lib/rule-kit';
import { puzzleKitHost } from '../rule-kit/host';

export interface RuleRow {
  key: string;
  id: string | null;
  binding: RuleBinding | null;
  doc: RuleDocument | null;
  changes: RuleKitChange[];
}

export interface RuleSnapshot {
  source: 'local' | 'engine' | 'file';
  filename?: string;
  rows: RuleRow[];
}

export function localPresets(): RuleSnapshot {
  return { source: 'local', rows: listRulePresets(puzzleKitHost).map(({ recordId, id, binding }) =>
    ({ key: recordId, id, binding, doc: null, changes: ruleKitChanges(recordId, id, binding) })) };
}

export function importRows(input: unknown): RuleRow[] {
  return parseRuleCatalog(input).map(doc => {
    const binding = resolveRule(doc, puzzleKitHost);
    const changes = doc.source === 'variant' || doc.puzzleSpecific ? [] : ruleKitChanges(doc.key, doc.id, binding);
    return { key: doc.key, id: doc.id, doc, binding, changes };
  });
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

export async function fetchRules(origin: string, signal: AbortSignal): Promise<RuleSnapshot> {
  const response = await fetch(new URL('/api/rules?view=catalog', origin), {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (response.status === 204) throw new Error('noSnapshot');
  if (!response.ok) throw new Error('connection');
  if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('size');
  const rows = importRows(await response.json());
  if (rows.some(row => !row.doc?.record)) throw new Error('invalid');
  return { source: 'engine', rows };
}

export function searchable(value: string) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
}

export function searchIndex({ doc, binding, key, id, changes }: RuleRow, translate: (key: string) => string) {
  return searchable([key, id, doc?.name, doc?.enName, doc?.record?.name, doc?.record?.ja, doc?.record?.en,
    ...(doc?.ja ?? []), ...(doc?.en ?? []), ...(doc?.editor?.tools ?? []), ...(doc?.player?.layers ?? []),
    ...doc?.elements.map(e => JSON.stringify(e.value)) ?? [],
    binding?.schema.pid, binding?.schema.name, binding && translate(binding.schema.nameKey),
    ...binding?.tools.flatMap(({ tool }) => [tool, translate('ruleDb.tool.' + tool)]) ?? [],
    ...changes.flatMap(change => [change.pid, change.tool, translate('ruleDb.change.' + change.kind)]),
    ...(binding?.constraints.flatMap(({ rule }) => [rule.id, translate(rule.title), ...rule.pzpr?.checklist ?? []]) ?? []),
  ].filter(Boolean).join(' '));
}

export const filters = {
  all: () => true,
  kit: (row: RuleRow) => !!row.binding,
  solver: (row: RuleRow) => !!row.binding?.solver,
  changes: (row: RuleRow) => !!row.changes.length,
  engineOnly: (row: RuleRow) => !!row.doc?.solver && !row.binding,
  elements: (row: RuleRow) => row.doc?.source === 'elements',
  native: (row: RuleRow) => row.doc?.source === 'native',
  text: (row: RuleRow) => row.doc?.source === 'database' && !row.binding,
};

export type RuleFilter = keyof typeof filters;
