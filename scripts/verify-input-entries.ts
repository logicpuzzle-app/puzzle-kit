import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './pack-input';
import type { InputView } from '../src/rule-kit/shared/actions';
import { locations, type BoardWithGenre, type Location, type Mark } from '../src/rule-kit/shared/profile';
import {
  chooseClue, clueTools, clueValue, directions, lixTypes, locationOf, type Choice,
} from '../src/rule-kit/shared/tools';

// Reproduce printed clues using only values available to a player in the
// actual palette. No tool has a "set raw clue" escape hatch. In particular
// an arrow or a combination of symbols can take several separate clicks.
function candidates(view: InputView, field: Location, expected: NonNullable<Mark>) {
  const possible = new Map<NonNullable<Mark>, Choice>();
  const text = String(expected);
  const digits = text.match(/-?\d+/g) ?? [];
  const sequence = text.match(/seq:([^/]+)/)?.[1];
  for (const tool of clueTools(view)) {
    if (locationOf(tool, view.spec) !== (field === 'secondCells' ? 'cells' : field)) continue;
    const base = chooseClue(view, tool);
    if (tool === 'lix-clue') {
      for (const direction of Object.keys(directions(view))) for (const type of lixTypes) {
        const choice = { ...base, values: [type], direction };
        const value = clueValue(view, choice, null);
        if (value != null) possible.set(value, choice);
      }
      continue;
    }
    if (tool === 'outside-mirror-pair') {
      const [letter, count] = text.split(':');
      const choice = { ...base, values: [letter, count === '?' ? '' : count] };
      const value = clueValue(view, choice, null);
      if (value != null) possible.set(value, choice);
      continue;
    }
    const fields = [base.values];
    if (base.values.length) {
      fields.push([text], ...digits.map(n => [n]), digits);
      const list = sequence ?? (tool.startsWith('uto-') ? text.split(':')[1] : undefined);
      if (list) fields.push([list], list.split(',').map(n => n === '?' ? '' : n));
    }
    const arrows = view.api.numberInput(tool)?.format === 'direction' || tool === 'arrow-unknown' || tool === 'sight-question'
      ? Object.keys(directions(view)).filter(d => text.includes(d + ':')) : [base.direction];
    const colors = view.spec.tools.includes('outer-wall') ? ['wall', 'inside', 'outer-wall'] : [base.wall];
    for (const values of fields) {
      if (values.length !== base.values.length) continue;
      for (const direction of arrows) for (const wall of colors) {
        const choice = { tool, values, direction, wall };
        const value = clueValue(view, choice, null);
        if (value != null) possible.set(value, choice);
      }
    }
  }
  return possible;
}

function actions(view: InputView, field: Location, expected: NonNullable<Mark>) {
  const buttons = candidates(view, field, expected);
  const single = buttons.get(expected);
  if (single) return [single];
  if (field !== 'cells' || !view.api.genreOptions(view.spec.genre, view.board).combineClue) return;
  const states = new Map(Array.from(buttons, ([v, button]) => [v, [button]]));
  // A Myopia clue can carry both groups of four directional arrows.
  const limit = view.spec.genre === 'turtle-shell-loop' ? 9 : view.spec.genre === 'myopia' ? 8 : view.spec.genre === 'pointing-at-the-crowd' ? 6 : 4;
  for (const [prior, path] of states) {
    if (path.length >= limit) continue;
    for (const button of buttons.values()) {
      const value = clueValue(view, button, prior);
      if (value === expected) return [...path, button];
      if (value != null && !states.has(value)) states.set(value, [...path, button]);
    }
  }
}

export function replayClues(dir: string, sample: InputView, expectedDigest: string, count: number) {
  const { genre } = sample.spec;
  const bytes = readFileSync(join(dir, 'data', genre + '.json'));
  assert.equal(digest(bytes), expectedDigest);
  const boards: BoardWithGenre[] = JSON.parse(bytes.toString());
  assert.equal(boards.length, count);
  const patterns = new Map<string, Choice[]>();
  let marks = 0;
  for (const board of boards) {
    assert.equal(board.genre, genre);
    const view = { ...sample, board };
    const available = new Set(clueTools(view));
    for (const field of locations) for (const value of board[field] ?? []) {
      if (value == null || (field === 'borders' && !value)) continue;
      const key = JSON.stringify([field, value]);
      const path = patterns.get(key) ?? actions(view, field, value);
      assert(path, 'Unreachable clue ' + key);
      let current: Mark | undefined = null;
      for (const action of path) {
        assert(available.has(action.tool), action.tool);
        current = clueValue(view, action, current);
        assert(current !== undefined, 'Invalid action for ' + key);
      }
      assert.equal(current, value, key);
      patterns.set(key, path);
      marks++;
    }
  }
  assert.deepEqual(boards, JSON.parse(bytes.toString()), 'Previewing clues changed an example');
  return { marks, patterns: patterns.size, combined: [...patterns.values()].filter(steps => steps.length > 1).length };
}
