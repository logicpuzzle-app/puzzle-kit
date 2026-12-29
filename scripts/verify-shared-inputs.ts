import assert from 'node:assert/strict';
import { afterAll, it } from 'vitest';
import { loadManifest } from './pack-input';
import { readRuleRuntime } from '../src/rule-kit/runtime';
import { puzzleKitHost } from '../src/rule-kit/host';
import { attachRuntime, filters } from '../src/rules/database';
import { coverageOf } from '../src/rules/ruleCoverage';
import signatures from '../src/rule-kit/shared/profiles.json' with { type: 'json' };
import { replayClues } from './verify-input-entries';
import { createProgramSession } from '../src/rule-kit/session';
import { inputView, setInputFields, writeAnswers, writeClue } from '../src/rule-kit/shared/actions';
import { answerChoices, chooseClue, clueTools, clueValue, locationOf } from '../src/rule-kit/shared/tools';
import { verifyFields } from './verify-input-fields';
import { hit, sites } from '../src/rules/shared/sites';
import { diagram } from '../src/rules/shared/diagram';
import { programRequest } from '../src/rule-kit/programCheck';

const { dir, data, runtime } = loadManifest('engine');
const programs = runtime.programs.filter(program => program.board?.shared);
assert.deepEqual(new Set(programs.map(program => program.doc.id)), new Set(signatures.map(p => p.genre)));
let clues = 0, answers = 0, marks = 0, patterns = 0, combined = 0;

// Use identical installed records in both menus. A deployment can serve
// the new manifest before the optional module is available in the cache.
it('fills supported input, mapping and paired answer gaps and preserves every other fallback', () => {
  const rows = (pack: typeof runtime) => attachRuntime({ source: 'engine', rows: [] }, pack).rows;
  const before = rows(readRuleRuntime(data, puzzleKitHost, 'engine'));
  const after = new Map(rows(runtime).map(row => [row.key, row]));
  assert.equal(after.size, before.length);
  let installed = 0, original = 0, improved = 0;
  const changed = new Set<string>();
  let mappings = 0, paths = 0, walls = 0;
  for (const row of before) {
    const current = after.get(row.key);
    assert(current && row.program && current.program, row.key);
    assert.deepEqual(current.program.constraints, row.program.constraints);
    assert.deepEqual(current.program.examples, row.program.examples);
    const was = filters.builtin(row), now = filters.builtin(current);
    const old = coverageOf(row).map(item => item.kind);
    const gaps = coverageOf(current).map(item => item.kind);
    original += Number(was);
    installed += Number(now);
    assert(!was || now, row.key);
    if (current.board?.shared) {
      assert(!was && now, row.key);
      if (current.board.shared.layers.length === 2) {
        assert(current.board.answer === 'path', row.key);
        const additionalTools = ['whitelink', 'rb-loop', 'cross-border-parity-loop', 'kurarin', 'seiza', 'pento-loop',
          'tetritory', 'trizone'];
        assert.deepEqual(old, additionalTools.includes(current.board.shared.genre) ? ['inputs', 'layers'] : ['layers'], row.key);
        if (current.board.shared.layers.includes('border')) {
          assert.deepEqual(current.board.shared.layers, ['shade', 'border']);
          assert.equal(current.board.path, 'border');
          walls++;
        } else {
          assert.deepEqual(new Set(current.board.shared.layers), new Set(['line', 'shade']));
          assert.equal(current.board.path, 'line');
          paths++;
        }
      } else if (old[0] === 'mapping') {
        assert.deepEqual(old, ['mapping'], row.key);
        mappings++;
      } else assert.deepEqual(old, ['inputs'], row.key);
      assert.deepEqual(gaps, [], row.key);
      changed.add(current.board.shared.genre);
    } else {
      assert.equal(was, now, row.key);
      assert.deepEqual(gaps.filter(k => k !== 'inputs'), old.filter(k => k !== 'inputs'), row.key);
      assert(!gaps.includes('inputs') || old.includes('inputs'), row.key);
      if (old.includes('inputs') && !gaps.includes('inputs')) improved++;
    }
  }
  assert.deepEqual(changed, new Set(signatures.map(p => p.genre)));
  assert.equal(installed - original, changed.size);
  assert.equal(mappings, 48);
  assert.equal(paths, 15);
  assert.equal(walls, 5);
  assert.equal(changed.size - mappings - paths - walls, 158);
  console.log('Engine workspaces', { total: before.length, original, installed, improved, mappings, paths, walls });
});

function drawing(src: string, box?: string) {
  const root = new DOMParser().parseFromString(decodeURIComponent(diagram(src, box).split(',')[1]), 'image/svg+xml');
  assert(!root.querySelector('parsererror'), root.querySelector('parsererror')?.textContent?.slice(0, 180));
  assert(root.documentElement.children.length >= 2);
  const palette = root.querySelector('style')?.textContent;
  for (const [, name] of src.matchAll(/var\((--[\w-]+)\)/g))
    assert(palette?.includes(name + ':'), 'Missing color: ' + name);
}

for (const program of programs) it(program.doc.id!, () => {
  const { store, plan: { shared } } = createProgramSession(program, program.name);
  const api = program.inputs;
  assert(shared && api);
  const view = () => inputView(store.getState(), shared, api);
  const request = () => programRequest(program, store.getState(), 'check');
  const blank = request();
  if (shared.fields) verifyFields(store, view, request);
  const failed: string[] = [];
  const sample = createProgramSession(program, program.name, true);
  const initial = inputView(sample.store.getState(), shared, api);
  assert(program.exampleDigest);
  const replay = replayClues(dir, initial, program.exampleDigest, program.examples.base);
  marks += replay.marks;
  patterns += replay.patterns;
  combined += replay.combined;
  drawing(api.boardContent(initial.board, initial.answer.state), api.viewBox(initial.board));
  for (const tool of shared.tools) {
    const four = !clueTools(view()).includes(tool) && shared.fields?.includes('pieceSize');
    if (four) {
      assert(setInputFields(store, view(), { pieceSize: 4 }));
    }
    const v = view();
    const start = request();
    assert(clueTools(v).includes(tool), 'No input tool: ' + tool);
    const field = locationOf(tool);
    const choice = chooseClue(v, tool);
    const label = api.clueLabel({ id: shared.genre }, tool, v.board);
    const icon = api.markIcon(tool, shared.genre, v.board);
    if (icon) drawing(icon);
    assert(label, tool);
    let found = false;
    const items = sites(v, field, false);
    for (const site of items) {
      const { target, slot } = site;
      assert.equal(hit(items, site.point), site);
      const next = clueValue(v, choice, v.board[field]?.[slot] ?? null);
      if (next == null || !writeClue(store, v, field, target, next)) continue;
      const edited = view();
      assert.equal(edited.board[field]?.[slot], next);
      drawing(api.boardContent(edited.board, edited.answer.state), api.viewBox(edited.board));
      assert.notDeepEqual(request(), start);
      store.getState().undo();
      assert.deepEqual(request(), start);
      clues++;
      found = true;
      break;
    }
    if (!found) failed.push(tool);
    if (four) {
      store.getState().undo();
      assert.deepEqual(request(), blank);
    }
  }
  // Some choices apply only to a given lamp, tree or number frame.
  // Exercise them on a real puzzle, never treating fixed slots as editable.
  const player = sample.store;
  player.getState().setActiveLayer('answer');
  const answerView = () => inputView(player.getState(), shared, api);
  const check = () => programRequest(program, player.getState(), 'check');
  const empty = check();
  for (const { layer } of answerView().answer.layers) {
    const part = (input: ReturnType<typeof answerView>) => input.answer.layers.find(item => item.layer === layer)!;
    const initial = answerView();
    let first = true;
    for (const [n, label] of answerChoices(initial, false, part(initial))) {
      const v = answerView();
      assert(label);
      const items = sites(v, undefined, false, part(v));
      const site = items.find(t => !t.locked);
      if (!site) { failed.push('answer=' + n); continue; }
      assert.equal(hit(items, site.point), site);
      assert(writeAnswers(player, v, new Map([[site.target, n]])));
      const edited = answerView();
      drawing(api.boardContent(edited.board, edited.answer.state), api.viewBox(edited.board));
      assert.equal(part(edited).values[site.slot], n);
      assert.deepEqual(edited.answer.state, { ...initial.answer.state, [layer]: initial.answer.state[layer].with(site.slot, n) });
      if (first) {
        first = false;
        const marked = check();
        player.getState().setActiveLayer('problem');
        player.getState().clearLayer('problem');
        const cleared = answerView();
        assert(cleared.board.cells.every(v => v === null));
        assert(Object.values(cleared.refs).every(refs => !refs.size));
        if (shared.fields?.includes('growthArrows')) assert.deepEqual(cleared.board.growthArrows, []);
        assert.deepEqual(cleared.source.puzzle.problem.ruleParameters, edited.source.puzzle.problem.ruleParameters);
        if (part(cleared).fixed[site.slot] !== null) assert(!part(cleared).entries.has(site.slot));
        player.getState().undo();
        assert.deepEqual(check(), marked);
        player.getState().setActiveLayer('answer');
      }
      player.getState().undo();
      assert.deepEqual(check(), empty);
      answers++;
    }
  }
  store.getState().clearAll();
  assert.deepEqual(request(), blank);
  store.getState().newPuzzle({ gridType: 'square', rows: 6, cols: 7 });
  assert.equal(view().board.cells.length, 42);
  if (failed.length) console.log('unsupported', shared.genre, JSON.stringify(failed));
  assert.deepEqual(failed, []);
});
afterAll(() => console.log('Inputs', { programs: programs.length, clues, answers, marks, patterns, combined }));
