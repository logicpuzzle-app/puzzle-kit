import base from './room-values.json' with { type: 'json' };

// The diagonal givens rule out the base eight-neighbor rule. Both selectable
// conditions allow them, so dropping the override fails even a progress check.
export function roomBranches() {
  const [source] = base.records;
  const rule = { type: 'differentNeighbors', neighbors: 'eight' };
  const ref = '/rules/2';
  const ja = '同じ数字のマスどうしがタテヨコナナメに接してはいけません。';
  const en = 'Equal digits cannot touch, even diagonally.';
  const nodes = [
    { id: 'rv-east', name: 'First', target: source.id, examples: [3, 2] },
    { id: 'rv-west', name: 'Second', target: source.id, examples: [4] },
  ];
  const samples = [
    { nodeId: 'rv-west', number: 4, condition: 'adjacent-ortho' },
    { nodeId: 'rv-east', number: 2, condition: 'adjacent-knight' },
    { nodeId: 'rv-east', number: 3, condition: 'adjacent-knight' },
  ];
  const record = {
    ...source,
    ja: [...source.ja, ja], en: [...source.en, en],
    items: [...source.items, { number: 3, refs: [ref], ja, en }],
    elements: [...source.elements, { ref, value: rule, numbers: [3] }],
    ruleSet: { ...source.ruleSet, rules: [...source.ruleSet.rules, rule] },
    solver: { ...source.solver, constraints: [...source.solver.constraints, { type: 'rule', rule }] },
    constraintRefs: {
      ja: [...source.constraintRefs.ja, ['/constraints/6']],
      en: [...source.constraintRefs.en, ['/constraints/6']],
    },
    examples: { base: 1, variants: 3 },
    variantSamples: samples.map(entry => ({ ...entry, sample: structuredClone(source.boardSample) })),
  };
  return { ...base, examples: 4, records: [record], variantTrees: [{ root: source.recordId, nodes }] };
}
