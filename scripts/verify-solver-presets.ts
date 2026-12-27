import assert from 'node:assert/strict';
import { it } from 'vitest';
import { constraintCatalog } from '../src/constraints/ConstraintCatalog';
import { createRuleSession, hasRuleExample } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import { sdkProviders, solverKitUrl } from '../src/solver/sdkInput';
import { solverKitResult } from '../src/solver/sdkResult';
import { customSources, sources, tapaProvider } from './solver-example-sources';
import { viaSDK } from './solver-kit-browser';

const examples = constraintCatalog.getPuzzleIds().filter(hasRuleExample);
it('covers each example and SDK provider exactly once across fixture sources', () => {
  const fixtures: string[] = [...sources, ...customSources].map(([, pid]) => pid);
  fixtures.push(tapaProvider);
  assert.equal(new Set(fixtures).size, fixtures.length, 'Duplicate fixture provider');
  assert.deepEqual(new Set(fixtures), sdkProviders);
  assert.deepEqual(new Set(examples), sdkProviders);
  for (const pid of examples) assert.equal(constraintCatalog.getProvider(pid), pid);
});

it.each(examples)('checks the built-in %s example via solver-kit and the editor', async pid => {
  const schema = constraintCatalog.getSchema(pid)!;
  const { store } = createRuleSession(schema, true);
  const source = store.getState();
  const view = solverBoard(source);
  const raw = await viaSDK(solverKitUrl(pid, view.grid, view.problem));
  assert.equal(raw.status, 'ok');
  const result = view.result(solverKitResult(pid, view.grid, view.problem, raw));
  assert.equal(result.status, 'solved');
  assert(result.success && result.answer);
  source.enterSolverMode(result);
  assert.equal(store.getState().checkAnswer()?.complete, true);
  store.getState().exitSolverMode();

  // Reuse only the answer restored for this board. Check the same answer
  // in manual mode, then change one mark.
  store.setState({ puzzle: { ...source.puzzle, answer: result.answer } });
  assert.equal(store.getState().checkAnswer()?.complete, true);
  const edited = structuredClone(result.answer);
  if (pid === 'fillomino') {
    // Either complete borders or complete digits suffice. Contradict
    // a region's size rather than removing redundant information.
    const n = Object.values(edited.numbers)[0];
    assert(n);
    n.value = n.value === '1' ? '2' : '1';
  } else {
    const layer = [edited.lines, edited.numbers, edited.symbols, edited.surfaces]
      .find(marks => Object.keys(marks).length > 0);
    assert(layer);
    const [key] = Object.keys(layer);
    delete layer[key];
  }
  store.setState({ puzzle: { ...source.puzzle, answer: edited } });
  const bad = store.getState().checkAnswer();
  assert(bad && !bad.complete && bad.errors.some(e => e.failcode !== 'unavailable'), JSON.stringify(bad));
  console.log(JSON.stringify({ preset: pid, solved: 1, rejectedEdits: 1 }));
}, 60_000);
