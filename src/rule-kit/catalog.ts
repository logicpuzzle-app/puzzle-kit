import { readRuleVariants, type RuleVariant } from './variants.js';
import { constraintSetKey, readConstraints, type Constraint, type Layer, type RulePredicate } from './sets.js';

/** The portable subset of puzzle-engine's rules.mjs JSON documents. */
export type RuleLanguage = 'ja' | 'en';
export type RuleGroup = 'actions' | 'tools' | 'rules';
export type RuleValue = string | RulePredicate;
export type RuleRefs = Partial<Record<RuleLanguage, string[][]>>;

export const drawingKinds = ['lines', 'objects', 'boundaries', 'shaded-cells', 'numbers', 'letters', 'rule-or-answer'] as const;
const drawingTargets = ['cell', 'edge', 'vertex', 'region', 'rule', 'answer', 'half-cell'] as const;

export interface DrawingHint {
  writes: typeof drawingKinds[number];
  targets: (typeof drawingTargets[number])[];
  grid?: 'hex';
}

function readDrawing(value: unknown): DrawingHint | undefined {
  if (value === undefined) return;
  check(object(value), 'record.drawing');
  const writes = drawingKinds.find(kind => kind === value.writes);
  const { targets, grid } = value;
  check(writes && strings(targets) && unique(targets) && (grid === undefined || grid === 'hex'), 'record.drawing');
  const known = drawingTargets.filter(target => targets.includes(target));
  check(known.length === targets.length, 'record.drawing.targets');
  return { writes, targets: known, grid };
}

export interface RuleRecord {
  ruleVariants?: RuleVariant[];
  drawing?: DrawingHint;
  id: string;
  name: string;
  ja: string | null;
  en: string | null;
  schemaVersion: string;
  fetchedAt: string;
  corpusHash: string;
  refs: RuleRefs;
}

export interface RuleElement {
  ref: string;
  group: RuleGroup;
  value: RuleValue;
  numbers: number[];
}

export interface RuleDocument {
  key: string;
  id: string | null;
  recordId?: string;
  name: string;
  enName?: string;
  source: 'database' | 'native' | 'elements' | 'variant';
  record?: RuleRecord;
  ja: string[];
  en: string[];
  itemRefs: string[][];
  elements: RuleElement[];
  variants: { name: string; description: string }[];
  puzzleSpecific: boolean;
  editor: { tools: string[] } | null;
  player: { layers: string[] } | null;
  solver: { genre: string; constraints?: Constraint[] } | null;
  constraintRefs?: RuleRefs;
  examples?: { base: number; variants: number };
}

function check(assertion: unknown, field: string): asserts assertion {
  if (!assertion) throw new Error(`Invalid rule data (${field})`);
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function string(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(string);
}

function unique(values: string[]) {
  return new Set(values).size === values.length;
}

function sameList(a: unknown, b: unknown[]) {
  return Array.isArray(a) && a.length === b.length && a.every((value, i) => value === b[i]);
}

function isRule(value: unknown): value is Exclude<RuleValue, string> {
  return object(value) && string(value.type) && Object.values(value).every(v =>
    string(v) || typeof v === 'boolean' || Number.isSafeInteger(v) || strings(v));
}

// Compare a complete typed clause, including its parameters. The position of
// the clause and the JSON property order are not part of its meaning.
export function sameElement(actual: unknown, expected: RuleValue): boolean {
  if (typeof expected === 'string') return actual === expected;
  return isRule(actual) && Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => Object.hasOwn(actual, key) &&
      (Array.isArray(value) ? sameList(actual[key], value) : actual[key] === value));
}

function readRefs(value: unknown, byRef: Map<string, RuleElement>) {
  check(strings(value) && unique(value) && value.every(ref => byRef.has(ref)), 'refs');
  return value;
}

const actionLayers = new Map<string, Layer>([
  ['shade', 'shade'], ['lamp', 'shade'], ['star', 'shade'], ['number', 'value'],
  ['cellLine', 'line'], ['cellValue', 'value'],
  ['cellLoop', 'line'], ['vertexLoop', 'vertexLine'], ['rectangles', 'border'],
]);

/** Translate both preset links and catalog elements through the same action
 * and output mapping. A clause's text and its position are document-local. */
export function elementConstraints(elements: readonly Pick<RuleElement, 'group' | 'value'>[]): Constraint[] {
  const result: Constraint[] = [];
  for (const { group, value } of elements) {
    if (group === 'rules') {
      check(typeof value !== 'string', 'rule');
      result.push({ type: 'rule', rule: value });
      continue;
    }
    check(typeof value === 'string', 'element');
    if (group === 'tools') {
      result.push({ type: 'tool', tool: value });
    } else {
      const layer = actionLayers.get(value);
      check(layer, 'actions.layers');
      result.push({ type: 'action', action: value }, { type: 'output', layer });
    }
  }
  return result;
}

function elementsOf(row: Record<string, unknown>, tools: string[], layers: string[]) {
  const set = row.ruleSet;
  check(object(set) && strings(set.actions) && set.actions.length && unique(set.actions) &&
    sameList(set.tools, tools) && Array.isArray(set.rules) && set.rules.every(isRule), 'ruleSet');
  check(sameList(layers, set.actions.map(action => actionLayers.get(action))), 'actions.layers');
  const elements: RuleElement[] = [];
  function add(group: RuleGroup, values: RuleValue[]) {
    values.forEach((value, i) => elements.push({ ref: `/${group}/${i}`, group, value, numbers: [] }));
  }
  add('actions', set.actions);
  add('tools', tools);
  add('rules', set.rules);
  const byRef = new Map(elements.map(e => [e.ref, e]));
  const { ja, en, items } = row;
  check(strings(ja) && strings(en) && Array.isArray(items) && items.length === ja.length &&
    items.length === en.length, 'items');
  const itemRefs = items.map((item: unknown, i) => {
    check(object(item) && item.number === i + 1 && item.ja === ja[i] && item.en === en[i], 'items.text');
    const refs = readRefs(item.refs, byRef);
    check(refs.length, 'items.refs');
    for (const ref of refs) byRef.get(ref)!.numbers.push(i + 1);
    return refs;
  });
  const entries = row.elements;
  check(Array.isArray(entries) && entries.length === elements.length, 'elements');
  const seen = new Set<string>();
  for (const entry of entries) {
    check(object(entry) && string(entry.ref) && !seen.has(entry.ref), 'elements.ref');
    seen.add(entry.ref);
    const element = byRef.get(entry.ref);
    check(element && element.numbers.length && sameElement(entry.value, element.value) &&
      sameList(entry.numbers, element.numbers), 'elements.numbers');
  }
  return { elements, itemRefs };
}

function readRecord(value: unknown, recordId: string | undefined, elements: RuleElement[]): RuleRecord {
  check(object(value) && recordId && value.id === recordId && value.source === 'puzsq-rules' &&
    value.schemaVersion === '0.7.0' && string(value.name) && string(value.fetchedAt) &&
    Number.isFinite(Date.parse(value.fetchedAt)) && string(value.corpusHash) &&
    /^[a-f0-9]{64}$/.test(value.corpusHash), 'record');
  const { ja, en, name, fetchedAt, corpusHash, schemaVersion } = value;
  check((ja === null || string(ja)) && (en === null || string(en)) && (ja || en), 'record.text');
  const refs: RuleRefs = {};
  if (value.refs !== undefined) {
    check(object(value.refs) && elements.length, 'record.refs');
    const byRef = new Map(elements.map(e => [e.ref, e]));
    for (const lang of ['ja', 'en'] as const) {
      const lines = value.refs[lang];
      if (lines === undefined) continue;
      const text = value[lang];
      check(Array.isArray(lines) && string(text) && text.split(/\r?\n/).length === lines.length, 'record.lines');
      refs[lang] = lines.map(line => readRefs(line, byRef));
    }
  }
  const ruleVariants = value.ruleVariants === undefined ? undefined : readRuleVariants(value.ruleVariants, recordId);
  return { id: recordId, name, ja, en, fetchedAt, corpusHash, schemaVersion, refs, drawing: readDrawing(value.drawing), ruleVariants };
}

function readProgram(input: unknown, tools: string[], layers: string[], elements: RuleElement[]) {
  if (input === undefined) return undefined;
  const constraints = readConstraints(input);
  const actualInputs = constraints.flatMap(c => c.type === 'tool' ? [c.tool] : []);
  const actualOutputs = constraints.flatMap(c => c.type === 'output' ? [c.layer] : []);
  check(sameList(actualInputs.sort(), [...tools].sort()) && sameList(actualOutputs.sort(), [...layers].sort()),
    'constraints.interface');
  if (elements.length) {
    check(constraintSetKey(constraints) === constraintSetKey(elementConstraints(elements)), 'constraints.elements');
  }
  return constraints;
}

function programRefs(input: unknown, constraints: Constraint[] | undefined, ja: string[], en: string[]) {
  if (input === undefined) return;
  check(object(input) && constraints, 'constraintRefs');
  const keys = new Set(constraints.map((_, i) => '/constraints/' + i));
  const refs: RuleRefs = {};
  for (const lang of ['ja', 'en'] as const) {
    const lines = input[lang];
    check(Array.isArray(lines) && lines.length === (lang === 'ja' ? ja : en).length, 'constraintRefs.lines');
    refs[lang] = lines.map(line => {
      check(strings(line) && line.length && unique(line) && line.every(key => keys.has(key)), 'constraintRefs.key');
      return line;
    });
  }
  return refs;
}

function readDocument(row: unknown): RuleDocument {
  check(object(row), 'document');
  const { id, recordId, source, ja, en, editor, player, solver } = row;
  check(recordId === undefined || (string(recordId) && /^rule-\d{4}$/.test(recordId)), 'recordId');
  check(source === 'database' || source === 'elements' || source === 'native' || source === 'variant', 'source');
  check(strings(ja) && strings(en) && (ja.length || en.length), 'text');
  check(row.puzzleSpecific === undefined || typeof row.puzzleSpecific === 'boolean', 'puzzleSpecific');
  const puzzleSpecific = row.puzzleSpecific === true;
  const variants = row.variants ?? [];
  check(Array.isArray(variants) && (source === 'variant' ? variants.length : !variants.length), 'variants');
  const clauses = variants.map((v: unknown) => {
    check(object(v) && string(v.name) && string(v.description), 'variant');
    return { name: v.name, description: v.description };
  });
  const base = { recordId, ja, en, variants: clauses, puzzleSpecific };
  if (source === 'database') {
    check(id === null && editor === null && player === null && solver === null, 'database.targets');
    const record = readRecord(row.record, recordId, []);
    return { ...base, key: record.id, id, name: record.name, source, record, editor, player, solver,
      elements: [], itemRefs: [] };
  }
  check(string(id) && /^[a-z0-9-]+$/.test(id) && !/^rule-\d+$/.test(id), 'id');
  check(object(editor) && strings(editor.tools) && unique(editor.tools), 'editor.tools');
  check(object(player) && strings(player.layers) && player.layers.length && unique(player.layers), 'player.layers');
  check(object(solver) && solver.genre === id && (id === 'custom' ?
    source === 'elements' && (!recordId || Array.isArray(solver.constraints)) && object(solver.ruleSet) : solver.ruleSet === undefined), 'solver.genre');
  if (source !== 'elements') check(!row.ruleSet && !row.items && !row.elements, 'source.elements');
  const mapping = source === 'elements' ? elementsOf(row, editor.tools, player.layers) : { elements: [], itemRefs: [] };
  if (id === 'custom') {
    const set = solver.ruleSet;
    const clauses = mapping.elements.filter(e => e.group === 'rules');
    check(object(set) && sameList(set.tools, editor.tools) &&
      sameList(set.actions, mapping.elements.filter(e => e.group === 'actions').map(e => e.value)) &&
      Array.isArray(set.rules) && set.rules.length === clauses.length &&
      set.rules.every((rule, i) => sameElement(rule, clauses[i].value)), 'solver.ruleSet');
  }
  const record = row.record === undefined ? undefined : readRecord(row.record, recordId, mapping.elements);
  const name = string(row.name) ? row.name : record?.name ?? id;
  const enName = string(row.enName) ? row.enName : undefined;
  const constraints = readProgram(solver.constraints, editor.tools, player.layers, mapping.elements);
  const constraintRefs = programRefs(row.constraintRefs, constraints, ja, en);
  const counts = row.examples;
  let examples;
  if (counts !== undefined) {
    const validCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
    check(object(counts) && validCount(counts.base) && validCount(counts.variants), 'examples');
    examples = { base: counts.base, variants: counts.variants };
  }
  return { ...base, ...mapping, id, key: recordId ?? id, name, enName, source, record, constraintRefs, examples,
    editor: { tools: editor.tools }, player: { layers: player.layers }, solver: { genre: id, constraints } };
}

/** Accept one --json result or a complete --all export. Never partially import a bad snapshot. */
export function parseRuleCatalog(input: unknown): RuleDocument[] {
  const rows = Array.isArray(input) ? input : [input];
  const documents = rows.map(readDocument);
  check(unique(documents.map(d => d.key)) && unique(documents.flatMap(d => d.id && d.id !== 'custom' ? [d.id] : [])), 'duplicate ID');
  const hashes = new Set(documents.flatMap(d => d.record ? [d.record.corpusHash] : []));
  check(hashes.size <= 1, 'mixed snapshots');
  return documents;
}
