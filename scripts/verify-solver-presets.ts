import assert from 'node:assert/strict';
import { it } from 'vitest';
import { constraintCatalog } from '../src/constraints/ConstraintCatalog';
import { createRuleSession, hasRuleExample } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import { sdkProviders, solverKitUrl } from '../src/solver/sdkInput';
import { solverKitResult } from '../src/solver/sdkResult';
import { customSources, sources, tapaProvider } from './solver-example-sources';
import { presetEvidence } from './qa-preset-files';
import { sdkKinds, viaSDK } from './solver-kit-browser';

const capture = process.env.KIT_QA_BOARDS ? presetEvidence(process.env.KIT_QA_BOARDS) : undefined;
const examples = constraintCatalog.getPuzzleIds().filter(hasRuleExample);
it('covers each example and SDK provider exactly once across fixture sources', () => {
  const fixtures: string[] = [...sources, ...customSources].map(([, pid]) => pid);
  fixtures.push(tapaProvider);
  assert.equal(new Set(fixtures).size, fixtures.length, 'Duplicate fixture provider');
  assert.deepEqual(new Set(fixtures), sdkProviders);
  assert.deepEqual(new Set(examples), sdkProviders);
  for (const pid of examples) assert.equal(constraintCatalog.getProvider(pid), pid);
});

function verifyKinds(names: string[], expected: string[], actual: (string | null)[]) {
  assert.equal(names.length, actual.length);
  const presets = new Map<string,string>();
  for (const [i, kind] of actual.entries()) {
    assert(kind, 'Unsupported solver-kit URL from ' + names[i]);
    assert(!presets.has(kind), 'Duplicate solver-kit kind ' + kind + ' for ' + presets.get(kind) + ' and ' + names[i]);
    presets.set(kind,names[i]);
  }
  assert.deepEqual(new Set(presets.keys()), new Set(expected), 'Missing or unexpected solver-kit kinds');
}

it('matches all bundled SDK kinds exactly once using the real preset URLs', async () => {
  const urls = examples.map(pid => {
    const { store } = createRuleSession(constraintCatalog.getSchema(pid)!, true);
    const { grid, problem } = solverBoard(store.getState());
    return solverKitUrl(pid, grid, problem);
  });
  const { expected, actual } = await sdkKinds(urls);
  verifyKinds(examples, expected, actual);
  console.log(JSON.stringify({ sdkKinds:expected.length, presetUrls:urls.length }));
},60_000);

it('reports aliases that collide, unsupported URLs and a new SDK kind with no preset', async () => {
  const { actual } = await sdkKinds(['masyu/2/2/00','pearl/2/2/00','unknown-preset/']);
  assert.deepEqual(actual, ['masyu','masyu',null]);
  assert.throws(() => verifyKinds(['one','two'], ['masyu'], actual.slice(0,2)), /Duplicate.*masyu.*one and two/);
  assert.throws(() => verifyKinds(['unknown'], [], actual.slice(-1)), /Unsupported.*unknown/);
  assert.throws(() => verifyKinds(['mashu'], ['masyu','new'], actual.slice(0,1)), /Missing or unexpected/);
});

it.each(examples)('checks the built-in %s example via solver-kit and the editor', async pid => {
  const schema = constraintCatalog.getSchema(pid)!;
  const session = createRuleSession(schema, true);
  const { store } = session;
  const source = store.getState();
  const view = solverBoard(source);
  const url = solverKitUrl(pid, view.grid, view.problem);
  const raw = await viaSDK(url);
  assert.equal(raw.status, 'ok');
  const result = view.result(solverKitResult(pid, view.grid, view.problem, raw));
  assert.equal(result.status, 'solved');
  assert(result.success && result.answer);
  const saveAnswer = capture?.(session, url, raw);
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
  const saveChanged = saveAnswer?.(edited);
  store.setState({ puzzle: { ...source.puzzle, answer: edited } });
  const bad = store.getState().checkAnswer();
  assert(bad && !bad.complete && bad.errors.some(e => e.failcode !== 'unavailable'), JSON.stringify(bad));
  saveChanged?.(bad);
  console.log(JSON.stringify({ preset: pid, solved: 1, rejectedEdits: 1 }));
}, 60_000);
