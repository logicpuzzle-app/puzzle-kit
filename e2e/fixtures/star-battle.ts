import quota from './star-counts.json' with { type: 'json' };

const [base] = quota.records;
const rule = { type: 'separate', neighbors: 'eight' };
const ja = '星は斜めも含め、隣り合わせに置けません。';
const en = 'Stars cannot touch, even diagonally.';
const ref = '/rules/1';
export const starBattle = { ...quota, records: [{
  ...base,
  ja: [...base.ja, ja], en: [...base.en, en],
  items: [...base.items, { number: 3, refs: [ref], ja, en }],
  elements: [...base.elements, { ref, value: rule, numbers: [3] }],
  ruleSet: { ...base.ruleSet, rules: [...base.ruleSet.rules, rule] },
  solver: { ...base.solver, constraints: [...base.solver.constraints, { type: 'rule', rule }] },
  constraintRefs: {
    en: [...base.constraintRefs.en, ['/constraints/4']],
    ja: [...base.constraintRefs.ja, ['/constraints/4']],
  },
  boardSample: {
    h: 5, w: 5, cells: Array(25).fill(null), clusterSize: 1,
    borders: [...Array(20).fill(0), ...Array(20).fill(1)],
  },
}] };
