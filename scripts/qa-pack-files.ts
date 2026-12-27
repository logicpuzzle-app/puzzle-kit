import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { branchTitle } from '../src/rule-kit/branchExamples';
import { checkProgram, programRequest } from '../src/rule-kit/programCheck';
import type { RuleRuntime } from '../src/rule-kit/runtime';
import type { ProgramSession } from '../src/rule-kit/session';
import { digest } from './pack-input';

type Answer = ReturnType<ProgramSession['store']['getState']>['puzzle']['answer'];

export function captureProblem(session: ProgramSession, number: number, runtime: RuleRuntime) {
  const root = process.env.KIT_QA_PACK_OUT;
  const { program } = session;
  const { doc, branch } = program;
  if (root === undefined || !branch && number !== 1) return;
  assert(root);
  const input = writeBoardFile(session, 'edit', runtime);
  const restored = readBoardFile(JSON.parse(input), runtime, false).session;
  assert.deepEqual(programRequest(restored.program, restored.store.getState(), 'check'),
    programRequest(program, session.store.getState(), 'check'));

  return async (answer: string, rejected: Answer, change: string, signal: AbortSignal) => {
    // Use the same negative case as the pack check. Some sparse puzzles
    // already satisfy the rules before a player makes the first mark.
    const { puzzle } = restored.store.getState();
    restored.store.setState({ puzzle: { ...puzzle, answer: rejected } });
    const changed = writeBoardFile(restored, 'play', runtime);
    const copy = readBoardFile(JSON.parse(changed), runtime, false).session;
    assert.equal(await checkProgram(copy.program, copy.store.getState(), 'judge', signal), false);
    const family = program.collection ? 'tapa' : 'engine';
    const key = digest(JSON.stringify([family, doc.key, branch?.condition, number])).slice(0, 20);
    const directory = join(root, key);
    mkdirSync(directory, { recursive: true });
    const save = (name: string, value: string) => writeFileSync(join(directory, name + '.json'), value, { flag: 'wx', mode: 0o600 });
    save('input', input);
    save('answer', answer);
    save('changed', changed);
    const { gridType, rows, cols } = JSON.parse(input).board.grid;
    save('spec', JSON.stringify({
      key, family, id: doc.id === 'custom' ? doc.key : doc.id, program: doc.key, number, change,
      name: branch ? branchTitle(branch, false) : program.name,
      en: branch ? branchTitle(branch, true) : doc.enName || program.name,
      branch: branch?.condition ?? null, gridType, rows, cols,
      files: { input: digest(input), answer: digest(answer), changed: digest(changed) },
    }, null, 2) + '\n');
  };
}
