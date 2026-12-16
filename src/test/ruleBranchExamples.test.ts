import { expect, it } from 'vitest';
import { roomBranches } from '../../e2e/fixtures/room-branches';
import turns from '../../e2e/fixtures/vertex-turns.json';
import { branchProgram, branchTitle, programInput, readBranchExamples } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const data = roomBranches();
const pack = readRuleRuntime(data, puzzleKitHost);
const [base] = pack.programs;
const [east, west] = pack.variantTrees[0].nodes;
const previews = data.records[0].variantSamples;

it('resolves by membership, even with reordered examples, reordered constraints and unrelated labels', () => {
  const renamed = { ...base, name: 'Renamed', constraints: [...base.constraints].reverse() };
  const first = branchProgram(renamed, east, 2)!;
  const next = branchProgram(renamed, east, 3)!;
  const other = branchProgram(renamed, west, 4)!;
  expect(first.branch!.signature).not.toBe(next.branch!.signature);
  expect(branchTitle(first.branch!, false)).toBe('First #2');
  expect(branchTitle(other.branch!, true)).toBe('Orthogonal adjacency #4');
  expect(first.branch!.text.ja).toHaveLength(3);
  expect(first.branch!.text.en.slice(0, 2)).toEqual(base.doc.en.slice(0, 2));
  expect(first.branch!.text.en[2]).toContain('knight');
  expect(first.branch!.text.ja[2]).toContain('タテに２マス');
  expect(other.branch!.text.ja[2]).toContain('タテヨコに');
  expect(other.branch!.text.en[2]).toContain('share an edge');
  expect(base.doc.en[2]).toContain('diagonally');
  expect(branchProgram(renamed, east, 1)).toBeUndefined();
  expect(branchProgram(renamed, east, 4)).toBeUndefined();
  expect(branchProgram(renamed, { ...east, ja: 'Other rule' }, 2)).toBeUndefined();
  expect(branchProgram({ ...renamed, constraints: renamed.constraints.slice(1) }, east, 2)).toBeUndefined();
  expect(programInput(base)).toEqual(programInput(base.constraints));
});

it('carries the same condition in checks, submissions and solver requests after changing a clue and undoing', () => {
  const branch = branchProgram(base, east, 2)!;
  const session = createProgramSession(branch, 'Test', true);
  const store = session.store;
  const project = () => {
    const state = store.getState();
    const view = solverBoard(state);
    const { request } = prepareRuleBoard(branch, view.grid, view.problem);
    expect(request.puzzle.variants).toEqual(['adjacent-knight']);
    for (const op of ['check', 'judge'] as const) {
      expect(programRequest(branch, state, op).puzzle).toEqual(request.puzzle);
    }
    return request.puzzle;
  };
  const original = project();
  const state = store.getState();
  const [given] = Object.values(state.puzzle.problem.numbers);
  state.setActiveLayer('problem');
  state.updateNumber(given.id, '2');
  expect(project().cells).not.toEqual(original.cells);
  state.undo();
  expect(project()).toEqual(original);
  expect(session.text).toEqual(branch.branch!.text);
  expect(programRequest(base, store.getState(), 'check').puzzle.variants).toBeUndefined();
});

it('appends a turn condition without replacing the other clauses or changing the base program', () => {
  const [record] = turns.records;
  const nodes = [
    { id: 'rv-one', name: 'A', target: record.id, examples: [2] },
    { id: 'rv-two', name: 'B', target: record.id, examples: [3] },
  ];
  const sample = record.boardSample;
  const variantSamples = [
    { nodeId: 'rv-two', number: 3, condition: 'unequal-lengths', sample },
    { nodeId: 'rv-one', number: 2, condition: 'full', sample },
  ];
  const runtime = readRuleRuntime({ ...turns, examples: 3, variantTrees: [{ root: record.recordId, nodes }],
    records: [{ ...record, examples: { base: 1, variants: 2 }, variantSamples }] }, puzzleKitHost);
  const [parent] = runtime.programs;
  for (const { number, nodeId, condition } of variantSamples) {
    const program = branchProgram(parent, nodes.find(n => n.id === nodeId)!, number)!;
    const { text } = program.branch!;
    expect(text.ja.slice(0, -1)).toEqual(record.ja);
    expect(text.en.slice(0, -1)).toEqual(record.en);
    expect(text.en.at(-1)).toContain(number === 2 ? 'every grid point' : 'different lengths');
    expect(text.ja.at(-1)).toContain(number === 2 ? '四隅' : '直線の長さ');
    const state = createProgramSession(program, 'Test', true).store.getState();
    expect(programRequest(program, state, 'judge').puzzle).toEqual({ ...sample, variants: [condition] });
  }
  expect(parent.doc.ja).toHaveLength(3);
});

it('leaves old or inconsistent previews to the original workspace without losing the standard example', () => {
  const [one, two] = previews;
  for (const variantSamples of [
    undefined, null, {}, [], [true], [{ ...one, number: 1 }], [{ ...one, number: 2.5 }], [{ ...one, number: 5 }],
    [one, one], [{ ...one, nodeId: east.id }], [{ ...one, condition: 'full' }],
    [{ ...one, condition: 'other' }], [{ ...one, condition: ['adjacent-ortho'] }],
    [{ ...one, condition: '__proto__' }], [{ ...one, sample: { ...one.sample, h: 1 } }],
    [{ ...one, sample: { ...one.sample, answer: [] } }], [{ ...one, variants: [] }],
    [two, { ...two, number: 3, condition: 'adjacent-ortho' }],
  ]) {
    const [program] = readRuleRuntime({ ...data, records: [{ ...data.records[0], variantSamples }] }, puzzleKitHost).programs;
    expect(program.branchExamples).toBeUndefined();
    expect(program.board?.sample).toEqual(one.sample);
  }
  const ambiguous = [{ root: base.doc.key, nodes: [east, west, { ...east, id: 'rv-copy' }] }];
  expect(readBranchExamples(base, ambiguous, previews)).toEqual([]);
  expect(readBranchExamples({ ...base, board: undefined }, pack.variantTrees, previews)).toEqual([]);
});

it('does not erase a shared rule sentence, accept mismatched references or apply an altered condition', () => {
  const { itemRefs, en } = base.doc;
  const refs = itemRefs.map(list => [...list, '/tools/0']);
  for (const doc of [{ ...base.doc, itemRefs: refs }, { ...base.doc, itemRefs: [] }, { ...base.doc, en: en.slice(1) }]) {
    expect(readBranchExamples({ ...base, doc }, pack.variantTrees, previews)).toEqual([]);
  }
  const selected = branchProgram(base, east, 3)!;
  const branch = selected.branch!;
  expect(() => programInput({ ...selected, constraints: [] })).toThrow();
  expect(() => programInput({ ...selected, branch: { ...branch, condition: 'full' } })).toThrow();
  expect(() => programInput({ ...selected, branch: { ...branch, number: 2 } })).toThrow();
});
