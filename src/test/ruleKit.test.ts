import { describe, expect, it } from 'vitest';
import { parseRuleCatalog, readRuleRuntime, resolveRule, selectRuleSolver, type RuleValue } from '../lib/rule-kit';
import renamedLoop from '../../e2e/fixtures/renamed-loop.json';
import { puzzleKitHost } from '../rule-kit/host';

const record = (id: string) => ({
  id, name: 'テスト', source: 'puzsq-rules', schemaVersion: '0.7.0',
  ja: '作問。\n解答。', en: null, corpusHash: 'a'.repeat(64), fetchedAt: '2026-12-01T00:00:00Z',
});

function database(id: string) {
  return { id: null, recordId: id, source: 'database', record: record(id),
    ja: ['作問。', '解答。'], en: [], editor: null, player: null, solver: null };
}

function native(recordId: string, id: string, layer = 'value', ...tools: string[]) {
  return { id, recordId, name: 'Test', source: 'native', ja: ['例。'], en: ['Example.'],
    editor: { tools: tools.length ? tools : ['number'] }, player: { layers: [layer] }, solver: { genre: id } };
}

function example(id: string, recordId: string, actions: string[], tools: string[], rules: RuleValue[], layers: string[]) {
  const ruleSet = { actions, tools, rules };
  const values = Object.entries(ruleSet).flatMap(([key, list]) =>
    list.map((value, i) => ({ ref: `/${key}/${i}`, value })));
  const elements = values.map((entry, i) => ({ ...entry, numbers: [i + 1] }));
  const items = elements.map(({ ref }, i) => ({ number: i + 1, refs: [ref], ja: `条件${i}。`, en: `Rule ${i}.` }));
  return {
    ...native(recordId, id), source: 'elements', ruleSet, items, elements, editor: { tools }, player: { layers },
    ja: items.map(s => s.ja), en: items.map(s => s.en),
    record: { ...record(recordId), refs: { ja: [['/tools/0'], ['/actions/0']] } },
  };
}

const simple = () => example('simple-loop', 'rule-0182', ['cellLoop'], ['unused'], [{ type: 'visit', cells: 'all' }], ['line']);
const bind = (value: unknown) => resolveRule(parseRuleCatalog(value)[0], puzzleKitHost);

describe('Puzzle Kit rule bridge', () => {
  it('binds the registered schemas, validators and workers through their own identifiers', () => {
    const cases = [
      ['slither', example('slitherlink', 'rule-0003', ['vertexLoop'], ['side-count'], [{ type: 'sideCount' }], ['vertexLine'])],
      ['mashu', example('masyu', 'rule-0004', ['cellLoop'], ['white', 'black'],
        [{ type: 'pearl', color: 'black' }, { type: 'pearl', color: 'white' }], ['line'])],
      ['yajilin', example('yajilin', 'rule-0005', ['shade', 'cellLoop'], ['arrow-number', 'unused'],
        [{ type: 'visit', cells: 'unshaded' }, { type: 'arrowCount' }, { type: 'separate', neighbors: 'orthogonal' }], ['shade', 'line'])],
      ['nurikabe', example('nurikabe', 'rule-0008', ['shade'], ['number', 'question', 'sea'],
        [{ type: 'islands', target: 'white' }, { type: 'noSquare', color: 'black' }, { type: 'connected', color: 'black' }], ['shade'])],
      ['norinori', example('norinori', 'rule-0014', ['shade'], ['region'],
        [{ type: 'quota', count: 2, groups: ['room'] }, { type: 'dominoes' }], ['shade'])],
      ['lightup', example('akari', 'rule-0020', ['lamp'], ['wall', 'wall-number'],
        [{ type: 'illuminate' }, { type: 'neighborCount', neighbors: 'orthogonal' }], ['shade'])],
      ['sudoku', example('sudoku', 'rule-0021', ['number'], ['number', 'region', 'unused'],
        [{ type: 'numberRange', max: 'sudoku' }, { type: 'allDifferent', groups: ['row', 'column', 'room'] }], ['value'])],
      ['simpleloop', simple()],
      ['ayeheya', database('rule-0071')],
      ['numlin', native('rule-0007', 'numberlink', 'line', 'ingredient-number', 'question')], ['heyawake', native('rule-0009', 'heyawake', 'shade', 'region', 'area-total')],
      ['lits', native('rule-0012', 'lits', 'shade', 'region')], ['kakuro', native('rule-0022', 'kakuro', 'value', 'split-counts', 'unused', 'outside-sum')],
      ['nurimisaki', native('rule-0047', 'nurimisaki', 'shade', 'number', 'question')], ['nanro', native('rule-0062', 'nanro', 'value', 'region', 'question', 'number')],
      ['simplegako', native('rule-0154', 'simple-gako')], ['cbanana', native('rule-0283', 'choco-banana', 'shade')],
      ['akichi', native('rule-0515', 'akichiwake', 'shade', 'region', 'area-total')],
    ] as const;
    const docs = parseRuleCatalog(cases.map(([, row]) => row));
    for (const [i, doc] of docs.entries()) {
      const pid = cases[i][0];
      const binding = resolveRule(doc, puzzleKitHost);
      expect(binding?.schema.pid, pid).toBe(pid);
      expect(binding!.schema).toBe(puzzleKitHost.catalog.getSchema(pid));
      expect(binding!.schema.inputModes.edit.length).toBeGreaterThan(0);
      expect(binding!.schema.inputModes.play.length).toBeGreaterThan(0);
      expect(binding!.constraints.flatMap(c => c.missingChecks), pid).toEqual([]);
      if (doc.source === 'elements') expect(binding!.constraints.filter(c => !c.refs.length), pid).toEqual([]);
      if (pid === 'nurikabe') {
        const check = binding!.constraints.find(c => c.rule.id === 'nurikabe.shade-connected');
        expect(check?.refs).toEqual(['/rules/2']);
        expect(binding!.constraints.find(c => c.rule.id === 'nurikabe.island-numbers')?.refs)
          .toEqual(['/tools/0', '/tools/1', '/tools/2']);
        expect(binding!.unmappedRefs).toEqual([]);
        expect(binding!.solver).toBe('solver-kit');
      }
      expect(binding!.tools.map(tool => tool.tool).sort()).toEqual([...(doc.editor?.tools ?? [])].sort());
      expect(binding!.tools.filter(tool => !tool.targets.length)).toEqual([]);
      if (pid === 'kakuro') expect(binding!.tools.find(tool => tool.tool === 'outside-sum')?.targets)
        .toEqual(['kakuro.clue-cells']);
      if (pid === 'sudoku') expect(binding!.solver).toBe('solver-kit');
    }
  });

  it('matches a renamed set without a pack and keeps links in the supplied document', () => {
    const original = bind(simple());
    const [alias] = parseRuleCatalog(renamedLoop);
    const renamed = resolveRule(alias, puzzleKitHost);
    expect(renamed?.schema.pid).toBe('simpleloop');
    expect(renamed?.solver).toBe(original?.solver);
    const older = { ...renamedLoop, solver: { genre: renamedLoop.id }, constraintRefs: undefined };
    expect(bind(older)).toEqual(renamed);
    expect(renamed?.constraints.find(c => c.rule.id === 'simpleloop.empty-cells')?.refs).toEqual(['/tools/0']);
    const runtime = readRuleRuntime({
      format: 'puzzle-engine/rule-kit', version: 1, examples: 0,
      records: [{ ...renamedLoop, examples: { base: 0, variants: 0 } }],
    }, puzzleKitHost);
    expect(resolveRule(alias, puzzleKitHost, runtime.adapters)).toEqual(renamed);
    expect(bind({ ...renamedLoop, puzzleSpecific: true })).toBeNull();
    expect(bind({ ...renamedLoop, recordId: 'rule-0012' })?.schema).toBe(original?.schema);
  });

  it('resolves custom sets with the same genre by their complete predicates, including parameters', () => {
    const ring: RuleValue[] = [
      { type: 'noSquare', color: 'black' }, { type: 'connected', color: 'black' },
      { type: 'whiteClues' }, { type: 'ringRuns' },
    ];
    const rooms: RuleValue[] = [
      { type: 'region', check: 'symmetric' }, { type: 'region', check: 'total' },
      { type: 'connected', color: 'white' }, { type: 'separate', neighbors: 'orthogonal' },
      { type: 'crossingLimit', color: 'white', max: 1 }, { type: 'atLeastOne', color: 'black' },
    ];
    const custom = (key: string, tools: string[], rules: RuleValue[]) => {
      const doc = example('custom', key, ['shade'], tools, rules, ['shade']);
      const constraints = [
        { type: 'output', layer: 'shade' }, { type: 'action', action: 'shade' },
        ...rules.map(rule => ({ type: 'rule', rule })), ...tools.map(tool => ({ type: 'tool', tool })),
      ];
      return { ...doc, solver: { genre: 'custom', constraints, ruleSet: doc.ruleSet } };
    };
    const tapa = custom('rule-9002', ['ring-runs'], ring);
    const area = custom('rule-9001', ['area-total', 'region'], rooms);
    const [one, two] = parseRuleCatalog([tapa, area]);
    const binding = resolveRule(one, puzzleKitHost);
    expect(binding?.schema.pid).toBe('tapa');
    expect(binding?.constraints.find(c => c.rule.id === 'tapa.clue-pattern')?.refs).toEqual(['/rules/2', '/rules/3']);
    expect(resolveRule(two, puzzleKitHost)?.schema.pid).toBe('ayeheya');
    expect(bind(custom('rule-0026', ['ring-runs'], ring.slice(1)))).toBeNull();
    expect(bind(custom('rule-0026', ['ring-runs'], [...ring, { type: 'other' }]))).toBeNull();
    expect(bind(custom('rule-0071', ['region', 'area-total'], [
      ...rooms.slice(0, 4), { type: 'crossingLimit', color: 'white', max: 2 }, rooms[5],
    ]))).toBeNull();
  });

  it('maps decomposed rectangle and area checks by value and keeps the older descriptor usable', () => {
    const composition = (rules: RuleValue[]) =>
      example('choco-banana', 'rule-0283', ['shade'], ['number'], rules, ['shade']);
    const rules = [
      { type: 'sizeClue' }, { type: 'nonRectangular', color: 'white' }, { type: 'rectangular', color: 'black' },
    ];
    const current = bind(composition(rules));
    const legacy = bind(native('rule-0283', 'choco-banana', 'shade'));
    expect(current?.schema.pid).toBe('cbanana');
    expect(current?.schema).toBe(legacy?.schema);
    expect(current?.unmappedRefs).toEqual([]);
    expect(Object.fromEntries(current!.constraints.map(c => [c.rule.id, c.refs]))).toEqual({
      'cbanana.clue-numbers': ['/tools/0'],
      'cbanana.shade-cells': ['/actions/0'],
      'cbanana.number-size': ['/rules/0'],
      'cbanana.unshade-not-rect': ['/rules/1'],
      'cbanana.shade-rect': ['/rules/2'],
    });
    expect(bind(composition(rules.slice(1)))).toBeNull();
    expect(bind(composition([rules[0], { ...rules[1], color: 'black' }, rules[2]]))).toBeNull();
  });

  it('keeps different data-only compositions separate while checking their full program', () => {
    const preset = (recordId: string, neighbor: string) => {
      const doc = example('custom', recordId, ['shade'], ['side-count'],
        [{ type: 'neighborCount', neighbors: neighbor }], ['shade']);
      const constraints = [
        { type: 'action', action: 'shade' }, { type: 'tool', tool: 'side-count' },
        { type: 'output', layer: 'shade' }, { type: 'rule', rule: doc.ruleSet.rules[0] },
      ];
      return { ...doc, solver: { genre: 'custom', ruleSet: doc.ruleSet, constraints } };
    };
    const a = preset('rule-9996', 'orthogonal');
    const b = preset('rule-9997', 'eight');
    const catalog = parseRuleCatalog([a, b]);
    expect(catalog.map(r => r.key)).toEqual([a.recordId, b.recordId]);
    expect(() => parseRuleCatalog([a, a])).toThrow('duplicate ID');
    expect(() => parseRuleCatalog({ ...a, solver: b.solver })).toThrow('solver.ruleSet');
    expect(() => parseRuleCatalog({ ...a, solver: { ...a.solver, constraints: undefined } })).toThrow('solver.genre');
    expect(() => parseRuleCatalog({ ...a, solver: { ...a.solver, constraints: b.solver.constraints } })).toThrow('constraints');
    expect(resolveRule(catalog[0], puzzleKitHost)).toBeNull();
    const runtime = (target: string) => readRuleRuntime({
      format: 'puzzle-engine/rule-kit', version: 1, examples: 3,
      records: [a, b].map((d, i) => ({ ...d, record: undefined, examples: { base: i + 1, variants: 0 } })),
      variantTrees: [{ root: a.recordId, nodes: [{ id: 'rv-b', name: 'B', target, examples: [2] }] }],
    }, puzzleKitHost);
    expect(runtime(b.recordId).variantTrees).toHaveLength(1);
    expect(() => runtime('custom')).toThrow('runtime.variant');
    expect(() => runtime(a.recordId)).toThrow('runtime.variant');
  });

  it('retains the two text origins and references without mutating a global preset', () => {
    const [doc] = parseRuleCatalog(simple());
    const original = JSON.stringify(puzzleKitHost.catalog.getSchema('simpleloop'));
    const binding = resolveRule(doc, { ...puzzleKitHost, hasCheck: () => false });
    expect(binding!.constraints.some(c => c.missingChecks!.length > 0)).toBe(true);
    expect(doc.record?.refs.ja?.[1]).toEqual(doc.itemRefs[0]);
    expect(doc.record?.ja).not.toEqual(doc.ja.join('\n'));
    expect(JSON.stringify(puzzleKitHost.catalog.getSchema('simpleloop'))).toBe(original);
    expect(resolveRule(doc, { catalog: { getSchema: () => undefined } })).toBeNull();
  });

  it('never infers a preset from a similar name, variant, changed rule or untrusted pid', () => {
    expect(bind({ ...database('rule-1129'), pid: 'simpleloop', name: 'Simple Loop' })).toBeNull();
    expect(bind(native('rule-0182', 'simple-loop'))).toBeNull();
    expect(bind(native('rule-0009', 'constructor'))).toBeNull();
    expect(bind(native('rule-0012', 'lits', 'shade', 'region', 'unknown'))).toBeNull();
    expect(bind(native('rule-0012', 'lits', 'value', 'region'))).toBeNull();
    expect(bind(native('rule-0012', 'heyawake'))).toBeNull();
    expect(bind({ ...native('rule-0009', 'heyawake'), source: 'variant', variants: [{ name: 'Test', description: 'Test' }] })).toBeNull();
    expect(bind({ ...simple(), puzzleSpecific: true })).toBeNull();
    expect(bind(example('simple-loop', 'rule-0182', ['cellLoop'], ['unused'], [{ type: 'visit', cells: 'unshaded' }], ['line']))).toBeNull();
  });

  it('rejects inconsistent IDs, sources, layers, bidirectional refs and mixed snapshots atomically', () => {
    const doc = simple();
    for (const broken of [
      null, [doc, doc], { ...doc, recordId: 'rule-0009' }, { ...doc, solver: { genre: 'sudoku' } },
      { ...doc, editor: { tools: [] } }, { ...doc, player: { layers: ['value'] } },
      { ...doc, items: doc.items.slice(1) }, { ...doc, ja: ['bad'] },
      { ...doc, elements: doc.elements.map(e => ({ ...e, numbers: [1] })) },
      { ...doc, record: { ...doc.record, refs: { ja: [['/tools/0'], ['/actions/5']] } } },
      { ...doc, record: { ...doc.record, schemaVersion: 'future' } },
      [doc, { ...database('rule-0001'), record: { ...record('rule-0001'), corpusHash: 'b'.repeat(64) } }],
      { ...database('rule-0001'), solver: { genre: 'constructor' } },
    ]) expect(() => parseRuleCatalog(broken)).toThrow(/Invalid rule data/);
    expect(parseRuleCatalog([])).toEqual([]);
  });

  it('uses the same fallback order as the editor, with no implied solver', () => {
    const yes = { hasSolver: () => true }, no = { hasSolver: () => false };
    expect(selectRuleSolver('slither', { cspuz: yes, solverKit: yes })).toBe('solver-kit');
    expect(selectRuleSolver('slither', { cspuz: yes, solverKit: no })).toBe('cspuz');
    expect(selectRuleSolver('slither', { cspuz: yes, solverKit: yes }, true)).toBe('rule-engine');
    expect(selectRuleSolver('slither', { cspuz: no, solverKit: yes })).toBe('solver-kit');
    expect(selectRuleSolver('slither', { cspuz: no, solverKit: no })).toBeNull();
    expect(selectRuleSolver(null, { cspuz: yes, solverKit: yes })).toBeNull();
  });
});
