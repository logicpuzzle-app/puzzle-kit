import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ValidationResult } from '../src/constraints/validators/core';
import { en } from '../src/i18n/locales/en';
import { ja } from '../src/i18n/locales/ja';
import { listRulePresets } from '../src/rule-kit/bindings';
import { puzzleKitHost } from '../src/rule-kit/host';
import { readPresetFile, writePresetFile } from '../src/rule-kit/presetFile';
import type { RuleSession } from '../src/rule-kit/session';
import { solverCell, solverEdge } from '../src/solver/gridSlots';
import type { KitResult } from '../src/solver/sdkResult';
import type { PuzzleElements } from '../src/types';
import { getVertexIndexById } from '../src/utils/gridUtils';
import { resolveBoardPoint, resolveLinePoints, type BoardPointRef } from '../src/utils/lineReferences';
import { projectBoardReferences } from '../src/utils/referenceModeMigration';

type Board = ReturnType<RuleSession['store']['getState']>;
const counts = (data: PuzzleElements) => Object.fromEntries(Object.entries(data)
  .filter(([, marks]) => marks && typeof marks === 'object' && Object.keys(marks).length)
  .map(([layer, marks]) => [layer, Object.keys(marks).length]));
const translate = (dict: Record<string, string>, key: string, fallback: string) =>
  Object.hasOwn(dict, key) ? dict[key] : fallback;

// Resolve positions only in this answer's board. Use annotation IDs solely to
// compare one edit made in place, never to pair two generated boards.
function change(state: Board, edited: PuzzleElements) {
  const { grid, puzzle } = state.useTopology ? projectBoardReferences(state, false) : state;
  const ctx = { grid, useTopology: false, topology: null };
  function location({ type, id }: BoardPointRef) {
    if (type === 'cell') return { type, ...solverCell(id, grid) };
    if (type === 'edge') return solverEdge(id, grid);
    const index = getVertexIndexById(id, grid);
    assert(index);
    return { type, row: index.row - (grid.marginTop ?? 0), col: index.col - (grid.marginLeft ?? 0) };
  }
  const changes = [];
  for (const [key, line] of Object.entries(puzzle.answer.lines)) {
    if (Object.hasOwn(edited.lines, key)) continue;
    const points = resolveLinePoints(line, ctx);
    assert(points);
    changes.push({ layer: 'lines', points: points.map(location), target: line.lineTarget });
  }
  for (const layer of ['numbers', 'symbols', 'surfaces'] as const) {
    for (const [key, mark] of Object.entries(puzzle.answer[layer])) {
      const next = edited.numbers[key];
      const value = 'value' in mark ? mark.value : 'symbolType' in mark ? mark.symbolType : mark.displayMode ?? 'fill';
      if (Object.hasOwn(edited[layer], key) && (layer !== 'numbers' || value === next.value)) continue;
      const point = resolveBoardPoint(mark.cellId, 'symbolType' in mark ? mark.pointType : 'cell', ctx);
      assert(point);
      changes.push({ layer, points: [location(point)], value, to: layer === 'numbers' ? next?.value : undefined });
    }
  }
  assert.equal(changes.length, 1);
  return changes[0];
}

// Match the player's initial tool. Some presets forbid "auto" in play mode.
// Use a separate session so exporting QA never modifies the verification run.
function playerFile(session: RuleSession) {
  const player = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  return writePresetFile(player.session, 'play');
}

function checked(content: string, complete: boolean, pid: string) {
  const { session, mode } = readPresetFile(JSON.parse(content));
  assert.equal(mode, 'play');
  assert.equal(session.schema.pid, pid);
  const result = session.store.getState().checkAnswer();
  assert(result && result.complete === complete && result.errors.every(e => e.failcode !== 'unavailable'));
  return result;
}

function diagnostics(result: ValidationResult) {
  return result.errors.map(({ ruleId, failcode, messageKey }) => ({
    ruleId, failcode, ja: translate(ja, messageKey, failcode), en: translate(en, messageKey, failcode),
  }));
}

export function presetEvidence(directory: string) {
  mkdirSync(directory);
  const presets = listRulePresets(puzzleKitHost);
  return (session: RuleSession, url: string, sdk: KitResult) => {
    const { schema, store } = session;
    const { pid } = schema;
    const matches = presets.filter(p => p.binding.schema.pid === pid);
    assert.equal(matches.length, 1);
    assert(/^[a-z0-9_-]+$/.test(pid));
    const folder = join(directory, pid);
    mkdirSync(folder);
    const save = (file: string, content: string) =>
      writeFileSync(join(folder, file), content, { flag: 'wx', mode: 0o600 });
    const input = writePresetFile(session, 'edit');
    const source = store.getState();
    const { rows, cols } = source.grid;
    const rules = schema.validation.map(r => ({ id: r.id, title: translate(ja, r.title, r.id),
      description: translate(ja, r.description, ''), enabled: r.defaultOn !== false }));
    return (edited: PuzzleElements) => {
      const solved = store.getState();
      const answer = playerFile(session);
      const mutation = change(solved, edited);
      const good = checked(answer, true, pid);
      assert.equal(good.errors.length, 0);
      return (result: ValidationResult) => {
        const wrong = playerFile(session);
        const bad = checked(wrong, false, pid);
        assert(bad.errors.length > 0);
        assert.deepEqual(diagnostics(bad), diagnostics(result));
        for (const data of [answer, wrong]) {
          const saved = JSON.parse(input).board;
          const reopened = JSON.parse(data).board;
          for (const key of ['grid', 'topologySettings']) assert.deepEqual(reopened[key], saved[key]);
          const player = readPresetFile({ ...JSON.parse(input), mode: 'play' });
          const expected = JSON.parse(player.session.store.getState().exportPuzzle());
          assert.deepEqual(reopened.constraintSettings, expected.constraintSettings);
          assert.deepEqual(reopened.state.problem, saved.state.problem);
        }
        const { kind, engine, status, solutions, answerKind, elapsedMs } = sdk;
        const { recordId, id: genre } = matches[0];
        save('input.json', input);
        save('answer.json', answer);
        save('changed.json', wrong);
        save('check.json', JSON.stringify({
          pid, recordId, genre, rows, cols, ja: translate(ja, schema.nameKey, schema.name),
          en: translate(en, schema.nameKey, schema.name), rules, url,
          sdk: { kind, engine, status, solutions, answerKind, elapsedMs },
          problem: counts(source.puzzle.problem), answer: counts(solved.puzzle.answer),
          complete: good.complete, mutation, changed: {
            complete: bad.complete, undecided: bad.undecided, errors: diagnostics(bad),
          },
        }, null, 2));
      };
    };
  };
}
