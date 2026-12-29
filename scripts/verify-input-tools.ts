import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import type { PuzzleElements } from '../src/types';
import type { RuleRuntime } from '../src/rule-kit/runtime';
import type { ProgramSession } from '../src/rule-kit/session';
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { checkProgram, programRequest } from '../src/rule-kit/programCheck';
import { inputView, writeAnswers, writeClue } from '../src/rule-kit/shared/actions';
import { readAnswer } from '../src/rule-kit/shared/answer';
import { locations } from '../src/rule-kit/shared/profile';

export async function verifyInputs(session: ProgramSession, runtime: RuleRuntime, answer: PuzzleElements,
  signal: AbortSignal, number: number) {
  const { store, program, plan } = session;
  const { shared } = plan;
  const api = program.inputs;
  assert(shared && api);
  const state = store.getState();
  const current = () => inputView(store.getState(), shared, api);
  const project = () => programRequest(program, store.getState(), 'judge');
  const start = project();
  // Check each kind of clue independently. A room wall may be locked by
  // the one-given-per-room rule; an invalid merge must not change the board.
  if (number === 1 || number === program.examples.base) {
    for (const field of locations) {
      const before = current();
      const first = before.refs[field].keys().next().value;
      if (first === undefined) continue;
      const target = before.mapping.problem[field].items[first];
      const expected = structuredClone(before.data);
      const values = expected[field];
      assert(values);
      if (field === 'borders') expected.borders![first] = 0;
      else expected[field]![first] = null;
      const valid = api.validPuzzle({ ...expected, genre: shared.genre },
        { id: shared.genre, tools: shared.tools, layers: shared.layers, variants: [] });
      assert.equal(writeClue(store, before, field, target, null), valid, 'Cannot erase ' + field);
      if (valid) {
        assert.deepEqual(project().puzzle, expected);
        state.undo();
        assert.deepEqual(project(), start);
        state.redo();
        assert.deepEqual(project().puzzle, expected);
        state.undo();
      }
      assert.deepEqual(project(), start);
    }
  }
  state.setActiveLayer('answer');
  const view = current();
  const solution = readAnswer(view.layout, answer, 'judge');
  const placements = new Map(solution.layers.flatMap(({ targets, entries, values }) =>
    [...entries.keys()].map(slot => [targets.items[slot], values[slot]] as const)));
  if (placements.size) assert(writeAnswers(store, view, placements), 'Player cannot enter the solution');
  const solved = project();
  assert.deepEqual(solved.state, solution.state);
  assert.deepEqual(solved.puzzle, start.puzzle);
  if (placements.size) {
    state.undo();
    assert.deepEqual(project(), start);
    state.redo();
    assert.deepEqual(project(), solved);
  }

  const saved = writeBoardFile(session, 'play', runtime);
  const restored = readBoardFile(JSON.parse(saved), runtime, true);
  assert.equal(restored.mode, 'play');
  const copy = restored.session;
  const reopened = copy.store.getState();
  assert.deepEqual(programRequest(copy.program, reopened, 'judge'), solved);
  assert.equal(await checkProgram(copy.program, reopened, 'judge', signal), true);

  // Some unmarked boards are solved by the givens alone. Flip a genuine
  // editable fact instead of assuming the untouched board must be wrong.
  for (const { layer, fixed, choices, allowed, accepts } of solution.layers) {
    const slot = fixed.findIndex(v => v === null);
    if (slot < 0) continue;
    // Some palettes require a direction and have no "empty" choice.
    const correct = solution.state[layer][slot];
    // Fixed positive domains (e.g. Honey Dozen) can omit both a palette and zero.
    const alternatives = choices?.map(([n]) => Number(n)) ?? allowed ?? [1];
    const wrong = [0, ...alternatives].find(n => n !== correct && accepts(n));
    assert(wrong !== undefined, 'No alternative for ' + layer);
    const live = current();
    const active = live.answer.layers.find(part => part.layer === layer);
    assert(active);
    assert(writeAnswers(store, live, new Map([[active.targets.items[slot], wrong]])));
    const changed = project();
    assert(!isDeepStrictEqual(changed, solved));
    assert.deepEqual(changed.state, { ...solution.state, [layer]: solution.state[layer].with(slot, wrong) });
    assert.equal(await checkProgram(program, store.getState(), 'judge', signal), false, 'Accepted wrong ' + layer);
    assert.equal(await checkProgram(program, store.getState(), 'check', signal), false, 'Missed wrong ' + layer);
    state.undo();
    assert.deepEqual(project(), solved);
  }
  if (solution.layers.every(({ fixed }) => !fixed.includes(null))) {
    assert.deepEqual(solved, start);
    assert.equal(await checkProgram(program, state, 'judge', signal), true);
  }
}
