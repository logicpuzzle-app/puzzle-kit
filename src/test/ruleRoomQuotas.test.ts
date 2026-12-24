import { expect, it } from 'vitest';
import { quotaRooms } from '../../e2e/fixtures/room-relations';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { branchProgram } from '../rule-kit/branchExamples';
import { engineExampleFile, engineVariantFile } from '../rule-kit/engineExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { attachRuntime, importRows } from '../rules/database';
import { variantBoard } from '../rules/variantStore';

const pack = quotaRooms();
const [record] = pack.records;
const runtime = readRuleRuntime(pack, puzzleKitHost);
const [base] = runtime.programs;
const [triple, plus, double, quadruple] = runtime.variantTrees[0].nodes;

it('validates branch data separately from the preset’s base example file', () => {
  const description = { id: record.id, composite: false, tools: record.editor.tools,
    layers: record.player.layers, constraints: record.solver.constraints };
  expect(engineVariantFile(base, description)).toBe('/rule-engine/data/variants/demo.json');
  expect(() => engineExampleFile(base, description)).toThrow();
  for (const invalid of [{ id: 'lits' }, { id: '../demo' }, { layers: [] }, { tools: [] },
    { constraints: record.solver.constraints.slice(0, -1) }, { composite: true }]) {
    expect(() => engineVariantFile(base, { ...description, ...invalid })).toThrow();
  }
  expect(() => engineVariantFile({ ...base, branchExamples: undefined }, description)).toThrow();
});

it('preserves the existing preset and resolves each room quota by exact branch and public number', () => {
  const [row] = attachRuntime({ rows: importRows(record), source: 'file' }, runtime).rows;
  expect(row.binding).toMatchObject({ solver: 'rule-engine' });
  expect(row.board).toBeUndefined();
  expect(base.board).toBeUndefined();
  expect(base.exampleDigest).toBeUndefined();
  expect(base.branchExamples).toHaveLength(5);
  for (const [node, number, condition] of [
    [plus, 3, 'plus'], [triple, 2, 'triple'], [triple, 4, 'triple'],
    [double, 5, 'double'], [quadruple, 6, 'quadruple'],
  ] as const) {
    const program = variantBoard(row, node, number)!;
    expect(program.branch?.text.en.join(' ')).toContain('2×2');
    expect(program.branch?.text.ja.join('')).not.toContain('4マス連続');
    const session = createProgramSession(program, 'Room variant', true);
    const file = JSON.parse(writeBoardFile(session, 'edit', runtime));
    expect(file.branch).toEqual({ number, condition });
    const { session: copy } = readBoardFile(file, runtime, true);
    expect(programRequest(copy.program, copy.store.getState(), 'check').puzzle).toEqual({
      ...record.boardSample, variants: [condition],
    });
    for (const branch of [null, { number: 1, condition }, { number, condition: 'hex' }])
      expect(() => readBoardFile({ ...file, branch }, runtime, false)).toThrow();
  }
  expect(variantBoard(row, triple, 3)).toBeUndefined();
  expect(variantBoard(row, { ...plus, name: 'Changed' }, 3)).toBeUndefined();
  expect(variantBoard({ ...row, binding: null }, plus, 3)).toBeUndefined();
  expect(branchProgram(base, plus, 4)).toBeUndefined();
});

it('does not open a quota branch from unknown, changed or incomplete installed inputs', () => {
  const solver = { ...record.solver, constraints: record.solver.constraints.map(c =>
    c.type === 'relation' ? { ...c, operator: 'other::Classic' } : c) };
  for (const patch of [
    { solver }, { boardSample: undefined }, { editor: { ...record.editor, profile: {} } },
    { boardSample: { ...record.boardSample, borders: [0] } },
    { variantSamples: record.variantSamples.map(e => e.number === 4 ? { ...e, condition: 'plus' } : e) },
    { variantSamples: record.variantSamples.map(e => e.number === 4 ? { ...e, nodeId: plus.id } : e) },
  ]) {
    const installed = readRuleRuntime({ ...pack, records: [{ ...record, ...patch }] }, puzzleKitHost);
    expect(installed.programs[0].branchExamples).toBeUndefined();
  }
});
