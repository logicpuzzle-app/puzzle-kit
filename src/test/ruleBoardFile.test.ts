import { expect, it } from 'vitest';
import { ruleBoardFile } from '../../e2e/fixtures/rule-board';
import { roomBranches } from '../../e2e/fixtures/room-branches';
import { isBoardFile, readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { programRequest } from '../rule-kit/programCheck';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';

const runtime = readRuleRuntime(roomBranches(), puzzleKitHost);
const read = (data: unknown) => readBoardFile(data, runtime, true);

it('opens the edited board and player marks, independent of the installed sample and set order', () => {
  const data = ruleBoardFile();
  const { session, mode } = read(data);
  expect(mode).toBe('play');
  expect(session.example).toBe(false);
  expect(session.name).toBe('Knight adjacency #2');
  expect(session.text.en.at(-1)).toContain('knight');
  const request = programRequest(session.program, session.store.getState(), 'check');
  expect(request.puzzle.cells).toEqual([1, null, null, null]);
  expect(request.puzzle.variants).toEqual(['adjacent-knight']);
  expect(request.puzzle.borders).toEqual([0, 0, 0, 0]);
  expect(request.state).toEqual({ value: [1, 2, null, null] });
  const base = read({ ...data, branch: null, mode: 'edit', constraints: [...data.constraints].reverse() });
  expect(base.mode).toBe('edit');
  expect(base.session.store).not.toBe(session.store);
  expect(base.session.text.en.at(-1)).toContain('diagonally');
  expect(programRequest(base.session.program, base.session.store.getState(), 'check').puzzle.variants).toBeUndefined();
});

it('writes only the program inputs and native board, with no dependency on a display name', () => {
  const { session } = read(ruleBoardFile());
  const exportBoard = () => writeBoardFile({ ...session, name: 'Other' }, 'edit', runtime);
  const before = programRequest(session.program, session.store.getState(), 'check');
  const content = JSON.parse(exportBoard());
  expect(Object.keys(content).sort()).toEqual(['board', 'branch', 'constraints', 'format', 'mode', 'version']);
  expect(content.branch).toEqual({ condition: 'adjacent-knight', number: 2 });
  const reopened = read(content);
  expect(reopened.mode).toBe('edit');
  expect(programRequest(reopened.session.program, reopened.session.store.getState(), 'check')).toEqual(before);
  expect(() => writeBoardFile(session, 'edit', undefined)).toThrow();
  session.store.setState({ isSolverMode: true });
  expect(exportBoard).toThrow();
  session.store.setState({ isSolverMode: false, isSolving: true });
  expect(exportBoard).toThrow();
  session.store.setState({ isSolving: false, currentSchemaId: 'other' });
  expect(exportBoard).toThrow();
});

it('never writes a dangling answer reference, even when the key resembles a grid coordinate', () => {
  const { session } = read({ ...ruleBoardFile(), branch: null });
  const board = JSON.parse(writeBoardFile(session, 'play', runtime));
  expect(board.branch).toBeNull();
  expect(board.mode).toBe('play');
  const puzzle = structuredClone(session.store.getState().puzzle);
  puzzle.answer.numbers.entry.cellId = 'cell-1-0';
  session.store.setState({ puzzle });
  expect(() => writeBoardFile(session, 'play', runtime)).toThrow();
});

it('declines missing, mismatched or ambiguous definitions without inferring a program from the file', () => {
  const file = ruleBoardFile();
  const { constraints, branch } = file;
  expect(isBoardFile(file)).toBe(true);
  expect(isBoardFile(file.board)).toBe(false);
  expect(isBoardFile(roomBranches())).toBe(false);
  expect(() => readBoardFile(file, undefined, false)).toThrow();
  for (const fields of [
    { format: 'other' }, { version: 2 }, { mode: 'solve' }, { name: 'Renamed' }, { branch: undefined },
    { constraints: [...constraints, constraints[0]] }, { constraints: constraints.slice(1) },
    { branch: { ...branch, number: 4 } }, { branch: { ...branch, condition: 'other' } },
    { branch: { ...branch, node: 'rv-east' } }, { branch: false }, { branch: [] },
  ]) expect(() => read({ ...file, ...fields })).toThrow();
  expect(() => read({ ...file, constraints: constraints.map(c => c.type === 'tool' ? { ...c, tool: 'other' } : c) })).toThrow();
});

it('resolves each reference against the file board and keeps open work intact on a bad import', () => {
  const file = ruleBoardFile();
  const { board } = file;
  const { session } = read(file);
  const before = programRequest(session.program, session.store.getState(), 'check');
  for (const fields of [
    { version: '0.1' }, { grid: { ...board.grid, rows: 0 } }, { grid: { ...board.grid, cols: 51 } },
    { constraintSettings: { currentSchemaId: 'different' } }, { topologySettings: { useTopology: true } },
    { state: { ...board.state, answer: undefined } },
  ]) expect(() => read({ ...file, board: { ...board, ...fields } })).toThrow();
  const entry = board.state.answer.numbers.entry;
  entry.cellId = 'A';
  const moved = read(file).session;
  expect(programRequest(moved.program, moved.store.getState(), 'check').state).toEqual({ value: [1, null, 2, null] });
  for (const missing of ['a|b', 'cell-1-0', ' A', 'vertex-99-99']) {
    entry.cellId = missing;
    expect(() => read(file)).toThrow();
  }
  expect(programRequest(session.program, session.store.getState(), 'check')).toEqual(before);
});
