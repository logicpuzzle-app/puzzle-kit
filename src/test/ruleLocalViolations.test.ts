import { beforeEach, expect, it, vi } from 'vitest';
import geometry from '../../e2e/fixtures/diagonal-vertices.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { assessProgram } from '../rule-kit/diagnostics/assess';
import { relatedRules } from '../rule-kit/diagnostics/guide';
import { relationProfile } from '../rule-kit/diagnostics/profiles';
import { sameFeedbackBoard } from '../rule-kit/feedbackContext';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { requestProgram } from '../rule-kit/worker';
import { createEmptyElements } from '../store/slices/elements/state';
import { vertexSymbol } from '../utils/vertexClueSymbols';

vi.mock('../rule-kit/worker', () => ({ requestProgram: vi.fn() }));
const send = vi.mocked(requestProgram);
const [slant, shaka, angle] = readRuleRuntime(geometry, puzzleKitHost).programs;
const original = JSON.stringify(opaque);
const signal = new AbortController().signal;
beforeEach(() => { send.mockReset(); });

function imported(file = original) {
  const { store } = createProgramSession(slant, 'Diagonals');
  expect(store.getState().importPuzzle(file)).toBe(true);
  const { grid, useTopology, topology } = store.getState();
  return { grid, useTopology, topology, currentSchemaId: null,
    puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } };
}

function diagonal(file = original, vertex = 'a|b', cell = 'a|b') {
  const board = imported(file);
  board.puzzle.problem.symbols.clue = { layer: 'problem', pointType: 'vertex', cellId: vertex,
    id: 'clue', symbolType: vertexSymbol(0), color: 'black', rotation: 0, size: 'large' };
  board.puzzle.answer.symbols.slash = { layer: 'answer', pointType: 'cell', cellId: cell,
    id: 'slash', symbolType: 'diagonal-backslash', color: 'blue', rotation: 0, size: 'large' };
  return board;
}

it('binds identical vertex, edge and cell keys to their own layers for this request only', async () => {
  send.mockResolvedValue({ ok: false });
  const board = diagonal();
  expect(board.topology!.edges.has('a|b')).toBe(true);
  const result = await assessProgram(slant, board, 'check', signal);
  const detail = await result.detail;
  expect(detail).toMatchObject({ reason: 'diagonal-count', cells: ['a|b'], vertices: ['a|b'], segments: [] });
  expect(send).toHaveBeenCalledExactlyOnceWith(programRequest(slant, board, 'check'), signal);
  expect(send.mock.calls[0][0]).toMatchObject({ state: { shade: [1, null, null, null] } });
  const moved = original.replaceAll('"a|b"', '"holding"').replaceAll('"A"', '"a|b"').replaceAll('"holding"', '"A"');
  const next = diagonal(moved);
  const later = await assessProgram(slant, next, 'check', signal);
  expect(send.mock.calls[1][0]).toMatchObject({ state: { shade: [null, null, 1, null] },
    puzzle: { vertexClues: [null, null, 0, null, null, null, null, null, null] } });
  expect(later.ok).toBe(false);
  expect(await later.detail).toBeUndefined();
  const issue = { ...detail!, program: slant, source: board };
  expect(sameFeedbackBoard(issue, board)).toBe(true);
  expect(sameFeedbackBoard(issue, next)).toBe(false);
  expect(sameFeedbackBoard(issue, { ...board, topology: next.topology })).toBe(false);
  expect(sameFeedbackBoard(issue, { ...board, useTopology: false })).toBe(false);
  const renamed = diagonal(original.replaceAll('"a|b"', '" X| 1 "'), ' X| 1 ', ' X| 1 ');
  const other = await assessProgram(slant, renamed, 'check', signal);
  expect(await other.detail).toMatchObject({ cells: [' X| 1 '], vertices: [' X| 1 '] });
  expect(send.mock.calls[2][0]).toEqual(send.mock.calls[0][0]);
});

it('retains exact vertex endpoints on a skipped mark and rejects the wrong kind before dispatch', async () => {
  const board = imported();
  const { problem, answer } = board.puzzle;
  for (const [id, cellId] of [['start', 'a|b'], ['middle', 'c'], ['end', 'A'], ['other', 'β']]) {
    problem.symbols[id] = { id, cellId, layer: 'problem', pointType: 'vertex', symbolType: vertexSymbol('question'),
      rotation: 0, size: 'large', color: 'black' };
  }
  answer.lines.arc = { layer: 'answer', id: 'arc', from: 'A', to: 'a|b', fromType: 'vertex', toType: 'vertex',
    lineTarget: 'edge', style: 'solid', thickness: 'normal', color: 'blue' };
  send.mockResolvedValue({ ok: false });
  const result = await assessProgram(angle, board, 'check', signal);
  expect(await result.detail).toMatchObject({ reason: 'skipped-mark', vertices: ['c'], cells: [],
    segments: [{ from: 'a|b', to: 'A', kind: 'vertex' }] });
  answer.lines.arc.toType = 'cell';
  await expect(assessProgram(angle, board, 'check', signal)).rejects.toThrow();
  answer.lines.arc.toType = 'vertex';
  answer.lines.arc.to = 'vertex-0-0';
  await expect(assessProgram(angle, board, 'check', signal)).rejects.toThrow();
  await expect(assessProgram(slant, diagonal(original, 'a|b', ' a|b '), 'check', signal)).rejects.toThrow();
  await expect(assessProgram(slant, diagonal(original, 'cell-0-0'), 'check', signal)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});

it('keeps a negative verdict when the reason cannot be proved, and never overrides a positive one', async () => {
  const state = diagonal();
  send.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ solved: false }).mockResolvedValueOnce({ ok: false });
  expect(await assessProgram(slant, state, 'check', signal)).toEqual({ ok: true });
  expect(await assessProgram(slant, state, 'judge', signal, false)).toEqual({ ok: false });
  const blocked = createProgramSession(shaka, 'Triangles', true).store.getState();
  expect(await assessProgram(shaka, blocked, 'check', signal)).toEqual({ ok: false });
  expect(send).toHaveBeenCalledTimes(3);
});

it('rejects malformed or contradictory responses before diagnosis', async () => {
  const state = diagonal();
  for (const data of [
    null, 0, { ok: 'false' }, { solved: false }, { ok: false, error: 'invalid' },
    { ok: false, solved: false }, { ok: false, violations: [] }, { ok: false, supported: false },
    Object.create({ ok: false }), Object.assign([], { ok: false }),
  ]) {
    send.mockResolvedValueOnce(data);
    await expect(assessProgram(slant, state, 'check', signal)).rejects.toThrow();
  }
});

it('binds the rule to the installed relation and requires an unambiguous line in the current language', () => {
  const profile = relationProfile(slant)!;
  const { doc } = slant;
  const issue = { ref: profile.ref, anchor: profile.rules.get('diagonal-count')! };
  const line = 'A numbered vertex gives the count.';
  const source = { ...doc, en: ['Other.', line], constraintRefs: { ...doc.constraintRefs, en: [[issue.ref], [issue.ref]] } };
  expect(relatedRules(source, 'en', issue)).toEqual([2]);
  expect(relatedRules(source, 'ja', issue)).toEqual([1]);
  expect(relatedRules({ ...source, en: [line, line] }, 'en', issue)).toEqual([]);
  expect(relatedRules({ ...source, en: [line] }, 'en', issue)).toEqual([]);
  expect(relatedRules({ ...source, en: ['Unrelated.', 'Other.'] }, 'en', issue)).toEqual([]);
  expect(relatedRules({ ...source, constraintRefs: { en: [[issue.ref], ['/constraints/0']] } }, 'en', issue)).toEqual([]);
  expect(relationProfile({ ...slant, name: 'Custom title' })).toEqual(profile);
  expect(relationProfile({ ...slant, board: shaka.board })).toBeUndefined();
  expect(relationProfile({ ...slant, doc: { ...doc, solver: null } })).toBeUndefined();
  expect(relationProfile({ ...slant, constraints: [...slant.constraints] })).toBeUndefined();
});
