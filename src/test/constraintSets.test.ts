import { describe, expect, it } from 'vitest';
import {
  combineConstraints, ConstraintIndex, constraintSetKey, createRuleAdapters,
  editSchemaSet, namedSet, parseRuleCatalog, readConstraints, resolveRule, schemaKey, schemaSet, scopeOf, structuralKey,
  type Constraint,
} from '../lib/rule-kit';
import { ConstraintCatalogImpl } from '../constraints/ConstraintCatalog';
import { answerDigits, freeDrawing, locksGivens, roomSource, usesSplitSums, validAnswerNumber } from '../constraints/inputProfile';
import { puzzleKitHost } from '../rule-kit/host';

const shade: Constraint[] = [
  { type: 'output', layer: 'shade' },
  { type: 'action', action: 'shade' },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];

describe('named sets', () => {
  it('rejects missing parameter slots instead of resolving them as an empty array', () => {
    const withGroups = (groups: string[]): Constraint[] => [...shade,
      { type: 'rule', rule: { type: 'quota', groups } }];
    const empty = withGroups([]);
    const index = new ConstraintIndex<string>().register(empty, 'empty');
    const middle = ['row', 'column', 'room'];
    delete middle[1];
    for (const missing of [new Array<string>(1), middle]) {
      const malformed = withGroups(missing);
      expect(() => index.resolve(malformed)).toThrow(/Invalid rule data/);
      expect(() => constraintSetKey(malformed)).toThrow(/Invalid rule data/);
      expect(() => index.register(malformed, 'other')).toThrow(/Invalid rule data/);
      expect(() => readConstraints(malformed)).toThrow(/Invalid rule data/);
    }
    expect(index.resolve(empty)).toBe('empty');
  });

  it('rejects holes in the outer set without partially registering a program', () => {
    const gap = shade.slice();
    delete gap[1];
    const index = new ConstraintIndex<string>();
    expect(() => index.register(gap, 'bad')).toThrow(/Invalid rule data/);
    expect(() => readConstraints(gap)).toThrow(/Invalid rule data/);
    expect(() => index.resolve(gap)).toThrow(/Invalid rule data/);
    expect(index.register(shade, 'ok').resolve(shade)).toBe('ok');
  });

  it('does not drop a missing member during a union or a non-JSON item during lookup', () => {
    const incomplete = new Array<Constraint>(1);
    expect(() => combineConstraints(shade, incomplete)).toThrow(/Invalid rule data/);
    expect(combineConstraints(shade, [])).toEqual(shade);
    for (const field of [undefined, Symbol('slot'), () => 'row', NaN, Infinity]) {
      expect(() => structuralKey([field])).toThrow(/Invalid rule data/);
    }
  });

  it('sorts property names as strings, escapes their contents and keeps defined falsy values', () => {
    const input = { 2: 'two', 11: 'eleven', ignored: undefined, '∞': 0, a: false, 'a"': ['', null], 'あ': '\n' };
    const names = ['11', '2', 'a', 'a"', '∞', 'あ'] as const;
    const expected = names.map(k => JSON.stringify(k) + ':' + JSON.stringify(input[k])).join(',');
    expect(structuralKey(input)).toBe('{' + expected + '}');
  });

  it('preserves parameter order and the registered value when the caller edits nested arrays', () => {
    const groups = ['row', 'column', 'room'];
    const rules: Constraint[] = [...shade, { type: 'rule', rule: { type: 'quota', groups } }];
    const copy = readConstraints(rules);
    const index = new ConstraintIndex<string>().register(rules, 'original');
    expect(index.resolve([...rules].reverse())).toBe('original');
    groups.reverse();
    expect(index.resolve(rules)).toBeUndefined();
    expect(index.resolve(copy)).toBe('original');
    index.register(rules, 'reversed');
    groups.reverse();
    expect(index.resolve(rules)).toBe('original');
    expect(() => index.register(copy, 'again')).toThrow(/Duplicate constraint set/);
    expect(structuralKey({ z: undefined, groups, label: 'a,b' }))
      .toBe(JSON.stringify({ groups: ['row', 'column', 'room'], label: 'a,b' }));
  });

  it('ignores order and labels, preserves parameters and isolates copies', () => {
    const index = new ConstraintIndex<string>().register(shade, 'adapter');
    const copy = namedSet('  別名  ', [
      { rule: { color: 'black', type: 'noSquare' }, type: 'rule' }, ...shade.slice(0, 2),
    ]);
    expect(copy.name).toBe('別名');
    expect(index.resolve(copy.constraints)).toBe('adapter');
    expect(() => index.register(copy.constraints, 'other')).toThrow(/Duplicate/);
    const derived = combineConstraints(shade, copy.constraints, [
      { type: 'count', layer: 'shade', group: 'row', min: 1, max: 3 },
    ]);
    expect(derived).toHaveLength(4);
    expect(index.resolve(derived)).toBeUndefined();
    expect(constraintSetKey(copy.constraints)).toBe(constraintSetKey(shade));
    expect(derived.map(scopeOf)).toEqual(['answer', 'answer', 'validation', 'validation']);
    derived.splice(0);
    expect(shade).toHaveLength(3);
  });

  it('rejects unsafe or inconsistent programs before mounting a board', () => {
    for (const input of [
      [], [...shade, shade[0]], [shade[1]], [...shade, { type: 'tool', tool: '../import' }],
      [...shade, { type: 'count', layer: 'shade', min: 2, max: 1 }],
      [...shade, { type: 'distinct', group: 'row' }],
      [...shade, { type: 'relation', operator: 'bad', url: 'https://example.com' }],
      [...shade, { type: 'rule', rule: { type: 'connected', color: {} } }],
    ]) {
      expect(() => readConstraints(input)).toThrow(/Invalid rule data/);
      const index = new ConstraintIndex<string>();
      expect(() => index.register(input as Constraint[], 'bad')).toThrow(/Invalid rule data/);
      expect(index.resolve(shade)).toBeUndefined();
    }
  });

  it('registers frozen inputs without reordering them or sharing a copy with the reader', () => {
    const groups = ['row', 'room'];
    const rule = Object.freeze({ groups, type: 'quota' });
    Object.freeze(groups);
    const source = Object.freeze([Object.freeze({ type: 'rule' as const, rule }), ...shade]);
    const copy = readConstraints(source);
    const index = new ConstraintIndex<string>().register(source, 'original');
    expect(copy).toEqual(source);
    expect(index.resolve(copy.reverse())).toBe('original');
    const last = copy.at(-1);
    if (last?.type !== 'rule' || !Array.isArray(last.rule.groups)) throw new Error('Missing quota');
    last.rule.groups.reverse();
    expect(index.resolve(copy)).toBeUndefined();
    expect(index.resolve(source)).toBe('original');
    expect(groups).toEqual(['row', 'room']);
  });

  it('resolves installed adapters by the constraint set, even under a new genre ID', () => {
    const cs: Constraint[] = [
      { type: 'tool', tool: 'region' }, { type: 'output', layer: 'shade' },
      { type: 'relation', operator: 'lits::Lits::Classic' },
    ];
    const base = { id: 'lits', recordId: 'rule-0012', source: 'native', ja: ['黒く塗ります。'], en: [],
      editor: { tools: ['region'] }, player: { layers: ['shade'] }, solver: { genre: 'lits', constraints: cs } };
    const adapters = createRuleAdapters(parseRuleCatalog(base), puzzleKitHost);
    const alias = parseRuleCatalog({ ...base, id: 'my-set', recordId: undefined,
      solver: { genre: 'my-set', constraints: [...cs].reverse() } })[0];
    expect(resolveRule(alias, puzzleKitHost, adapters)?.schema.pid).toBe('lits');
    expect(adapters.resolve(cs, puzzleKitHost)?.solver).toBe('solver-kit');
    const changed = parseRuleCatalog({ ...base, solver: { genre: 'lits',
      constraints: [...cs.slice(0, 2), { type: 'relation', operator: 'other' }] } })[0];
    expect(resolveRule(changed, puzzleKitHost, adapters)).toBeNull();
    const incorrect = createRuleAdapters([changed], puzzleKitHost);
    expect(resolveRule(changed, puzzleKitHost, incorrect)).toBeNull();
    expect(() => parseRuleCatalog({ ...base, editor: { tools: [] } })).toThrow(/interface/);
    expect(() => parseRuleCatalog({ ...base, constraintRefs: { ja: [['/constraints/9']], en: [] } })).toThrow(/key/);
  });
});

describe('native sets', () => {
  it('compiles every existing schema from a set of registered rules and inherits exact adapters', () => {
    const catalog = new ConstraintCatalogImpl();
    for (const source of catalog.getAllSchemas()) {
      const set = catalog.getSet(source.pid)!;
      const pid = 'alias-' + source.pid;
      const alias = catalog.registerSet({ name: '例', nameKey: 'example', pid },
        { ...set, constraints: [...set.constraints].reverse() });
      expect(schemaKey(schemaSet(alias))).toBe(schemaKey(set));
      expect(catalog.getProvider(pid)).toBe(source.pid);
      expect(roomSource(alias)).toBe(roomSource(source));
      expect(usesSplitSums(alias)).toBe(usesSplitSums(source));
      expect(locksGivens(alias)).toBe(locksGivens(source));
      expect(freeDrawing(alias)).toBe(freeDrawing(source));
    }
    const sums = catalog.getSchema('alias-kakuro');
    expect(answerDigits(sums)).toBe(1);
    for (const n of ['0', '1.0', '-1', '10', '03']) expect(validAnswerNumber(sums, n)).toBe(false);
    expect(validAnswerNumber(sums, '9')).toBe(true);
  });

  it('combines checks across sets without carrying over a solver or mutating the original', () => {
    const catalog = new ConstraintCatalogImpl();
    const source = catalog.getSet('nurikabe')!;
    const addition = catalog.getSchema('heyawake')!.validation.find(c => c.pzpr?.checklist?.includes('checkAdjacentShadeCell'))!;
    const set = editSchemaSet(source, { add: [addition.id], remove: ['nurikabe.no-2x2-shade'] });
    const label = { pid: 'example', name: '例', nameKey: 'example' };
    const custom = catalog.registerSet(label, set);
    expect(custom.validation).toContainEqual(addition);
    expect(catalog.getProvider(label.pid)).toBeUndefined();
    expect(catalog.getSet('nurikabe')).toEqual(source);
    expect(() => catalog.registerSet(label, set)).toThrow(/Duplicate/);
    expect(() => catalog.registerSet({ ...label, pid: 'typo' }, editSchemaSet(set, { add: ['missing'] }))).toThrow(/Unknown/);
    expect(catalog.getSchema('typo')).toBeUndefined();
  });
});
