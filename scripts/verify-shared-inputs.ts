import assert from 'node:assert/strict';
import { afterAll, it } from 'vitest';
import opaque from '../e2e/fixtures/slitherlink-opaque-board.json' with { type: 'json' };
import { createEmptyElements } from '../src/store/slices/elements/state';
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { loadManifest } from './pack-input';
import { readRuleRuntime } from '../src/rule-kit/runtime';
import { puzzleKitHost } from '../src/rule-kit/host';
import { attachRuntime, filters } from '../src/rules/database';
import { isMovePattern } from '../src/rule-kit/shared/moves';
import { coverageOf } from '../src/rules/ruleCoverage';
import signatures from '../src/rule-kit/shared/profiles.json' with { type: 'json' };
import { replayClues } from './verify-input-entries';
import { createProgramSession } from '../src/rule-kit/session';
import { inputView, setInputFields, writeAnswers, writeClue } from '../src/rule-kit/shared/actions';
import { answerChoices, chooseClue, clueTools, clueValue, locationOf } from '../src/rule-kit/shared/tools';
import { verifyCellPairs } from './verify-cell-pairs';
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
  const mixed = new Map<string, string[]>([
    ['pencils', ['value', 'line', 'border']], ['balloon-box', ['line', 'border']],
    ['kazuburo', ['value', 'border']], ['topo', ['value', 'border']],
    ['key-west', ['value', 'line']], ['fire-walk', ['value', 'line']],
  ]);
  const diagonals = new Set(['kin-kon-kan', 'wagiri', 'crossstitch', 'nanameguri', 'slash-pack', 'nikuzuke']);
  const vertices = new Set([
    'mejilink', 'heyapin', 'decoration-tree', 'crosswall', 'line-of-sight',
    'diamond-chain', 'myopia', 'redemption', 'sheep-wolf-slitherlink', 'venn',
  ]);
  const hexPrograms = new Set([
    'tawamurenga', 'pointing-at-the-crowd', 'honey-circuit', 'arrow-loop', 'hex-loop', 'hex-turn',
    'bouba-kiki-loop', 'ornamented-tree', 'rgb-loop', 'tring-tring', 'honey-dozen', 'slicy', 'turtle-shell-loop',
  ]);
  const segmentsAtVertices = new Set([
    'kouchoku', 'oddstitch', 'unparalleled', 'taj-mahal', 'unrectangles', 'untangram',
  ]);
  const pointLines = new Set([
    'dot-square', 'dot-triangle', 'non-crossing', 'tricky-tour', 'try-angles',
    'zig-zag', 'zukei', 'house', 'tectonic-squares', 'dream-sequence',
  ]);
  const slopingEdges = new Set([
    'subwhirl', 'barbed-wire', 'field-trespass', 'roost', 'shape-grid', 'subway', 'tumbleweed',
  ]);
  const connections = new Set([
    'ice-dance-pair', 'dance-and-dance', '2-3-mazes', 'knight-loop', 'knight-tour',
    'knights-tour-closed', 'achtelwenden', 'jump-rope', 'legalese', 'line-segment',
    'mountain-climber', 'one-good-turn-deserves-another', 'palindrome-path', 'perplexing-path',
    'slow-turn', 'starry-knights', 'thats-not-right',
  ]);
  const layoutOnly = new Set(['knight-loop', 'knights-tour-closed', 'achtelwenden', 'dance-and-dance', 'jump-rope', 'legalese']);
  let mappings = 0, paths = 0, walls = 0, pairedCells = 0;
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
      const { genre, layers } = current.board.shared;
      assert.equal(!!current.board.shared.vertexSegments, segmentsAtVertices.has(genre));
      if (hexPrograms.has(genre)) {
        const brick = genre === 'tawamurenga';
        const shade = brick || genre === 'pointing-at-the-crowd' || genre === 'slicy';
        const value = genre === 'honey-dozen';
        const both = genre === 'rgb-loop';
        const ready = genre === 'honey-circuit' || genre === 'tring-tring' || genre === 'slicy';
        assert.deepEqual(old, ready ? ['layout'] : both ? ['layout', 'inputs', 'layers'] : ['layout', 'inputs'], row.key);
        assert.deepEqual(layers, both ? ['shade', 'line'] :
          [shade ? 'shade' : value ? 'value' : genre === 'turtle-shell-loop' ? 'vertexLine' : 'line']);
        assert.equal(current.board.shared.topology, brick ? 'hex-staggered' : 'hexo');
        assert.equal(current.board.answer, shade ? 'shade' : value ? 'number' : 'path');
      } else if (genre === 'tachiawase-block') {
        assert.deepEqual(old, ['layout']);
        assert.deepEqual(layers, ['border']);
        assert.equal(current.board.shared.topology, 'paired-square');
        assert.equal(current.board.answer, 'path');
      } else if (genre === 'bunnyhop') {
        assert.deepEqual(old, ['layout', 'layers']);
        assert.deepEqual(layers, ['cellArc']);
        assert.equal(current.board.shared.topology, 'cell-arcs');
        assert.equal(current.board.answer, 'number');
      } else if (genre === 'ququ') {
        assert.deepEqual(old, ['layout', 'layers']);
        assert.deepEqual(layers, ['triangleShade']);
        assert.equal(current.board.shared.topology, 'triangle-four');
        assert.equal(current.board.answer, 'shade');
      } else if (segmentsAtVertices.has(genre)) {
        // Check the Engine menu by itself, before any optional catalog has supplied additional tools.
        assert.deepEqual(old, genre === 'unrectangles' ? ['layout'] : ['layout', 'inputs'], row.key);
        assert.deepEqual(layers, ['vertexLine']);
        assert.equal(current.board.shared.topology, 'vertex');
        assert.equal(current.board.answer, 'path');
      } else if (pointLines.has(genre)) {
        const shaded = genre === 'dream-sequence';
        assert.deepEqual(old, shaded ? ['layout', 'inputs', 'layers'] : ['layout', 'inputs'], row.key);
        assert.equal(current.board.shared.topology, 'pairs');
        assert.deepEqual(layers, shaded ? ['shade', 'line'] : ['line']);
        assert.equal(current.board.answer, 'path');
      } else if (slopingEdges.has(genre)) {
        assert.deepEqual(old, genre === 'field-trespass' ? ['layout'] : ['layout', 'inputs'], row.key);
        assert.equal(current.board.shared.topology, 'octovertex');
        assert.deepEqual(layers, ['vertexLine']);
        assert.equal(current.board.answer, 'path');
      } else if (connections.has(genre)) {
        assert.deepEqual(old, layoutOnly.has(genre) ? ['layout'] : ['layout', 'inputs'], row.key);
        assert(isMovePattern(current.board.shared.topology));
        assert.deepEqual(layers, ['line']);
        assert.equal(current.board.answer, 'path');
      } else if (vertices.has(genre)) {
        const marks = genre === 'heyapin' || genre === 'diamond-chain';
        assert.deepEqual(old, ['layout', marks ? 'layers' : 'inputs'], row.key);
        assert.equal(current.board.shared.topology, 'vertex');
        assert.deepEqual(layers, [marks ? 'vertexMark' : 'vertexLine']);
        assert.equal(current.board.answer, marks ? 'vertexMark' : 'path');
      } else if (diagonals.has(genre)) {
        assert.deepEqual(old, genre === 'slash-pack' ? ['layout'] : ['layout', 'inputs'], row.key);
        assert.equal(current.board.shared.topology, genre === 'nikuzuke' ? 'square-with-diagonal-links' : 'square-diagonal');
        assert.equal(layers.length, 1);
      } else if (mixed.has(genre)) {
        assert.deepEqual(layers, mixed.get(genre), row.key);
        const tools = ['pencils', 'fire-walk', 'topo'].includes(genre);
        assert.deepEqual(old, tools ? ['inputs', 'layers'] : ['layers'], row.key);
        assert.equal(current.board.answer, layers.includes('value') ? 'number' : 'path');
      } else if (layers.length === 2) {
        const additionalTools = ['whitelink', 'rb-loop', 'cross-border-parity-loop', 'kurarin', 'seiza', 'pento-loop',
          'tetritory', 'trizone', 'heyajirimisaki', 'bonsai', 'lix-loop', 'magic-shape', 'japanese-sums'];
        assert.deepEqual(old, additionalTools.includes(current.board.shared.genre) ? ['inputs', 'layers'] : ['layers'], row.key);
        if (current.board.shared.layers.includes('value')) {
          assert.deepEqual(current.board.shared.layers, ['shade', 'value']);
          assert.equal(current.board.answer, 'number');
          assert(!('path' in current.board));
          pairedCells++;
        } else if (current.board.shared.layers.includes('border')) {
          assert(current.board.answer === 'path', row.key);
          assert.deepEqual(current.board.shared.layers, ['shade', 'border']);
          assert.equal(current.board.path, 'border');
          walls++;
        } else {
          assert(current.board.answer === 'path', row.key);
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
  assert.equal(paths, 19);
  assert.equal(walls, 5);
  assert.equal(pairedCells, 3);
  for (const genre of mixed.keys()) assert(changed.has(genre), genre);
  for (const genre of diagonals) assert(changed.has(genre), genre);
  for (const genre of vertices) assert(changed.has(genre), genre);
  for (const genre of connections) assert(changed.has(genre), genre);
  for (const genre of slopingEdges) assert(changed.has(genre), genre);
  for (const genre of pointLines) assert(changed.has(genre), genre);
  for (const genre of segmentsAtVertices) assert(changed.has(genre), genre);
  for (const genre of hexPrograms) assert(changed.has(genre), genre);
  const splitCells = ['ququ', 'bunnyhop', 'tachiawase-block'];
  for (const genre of splitCells) assert(changed.has(genre), genre);
  const segments = connections.size + slopingEdges.size + pointLines.size + segmentsAtVertices.size;
  assert.equal(changed.size - splitCells.length - hexPrograms.size - segments - mappings - paths - walls - pairedCells - mixed.size - diagonals.size - vertices.size, 158);
  console.log('Engine workspaces', { total: before.length, original, installed, improved, mappings, paths, walls, pairedCells, mixed: mixed.size });
});

verifyCellPairs(runtime);

it('Magic Shape binds each bar or join to the live edge, including after an ID collision', () => {
  const program = programs.find(p => p.doc.id === 'magic-shape')!;
  const original = JSON.stringify(opaque);
  const renamed = original.replaceAll('"border / 1"', '"a"');
  const moved = original.replaceAll('"border / 1"', '"other"').replaceAll('"border / 2"', '"border / 1"');
  function open(file: string) {
    const session = createProgramSession(program, program.name);
    const { store, plan: { shared } } = session;
    assert(shared && program.inputs);
    assert(store.getState().importPuzzle(file));
    const problem = createEmptyElements();
    problem.ruleParameters = { inputs: { arrays: ['edgeClues'], values: { pieceCount: 1, shape: '##/#.' } } };
    store.setState({ puzzle: { ...store.getState().puzzle, problem, answer: createEmptyElements() },
      currentSchemaId: null, activeLayer: 'problem' });
    const current = () => inputView(store.getState(), shared, program.inputs!);
    const mark = (id: string) => {
      const v = current();
      const { edgeClues } = v.mapping.problem;
      const slot = edgeClues.index.edge.get(id);
      assert(slot !== undefined);
      assert(writeClue(store, v, 'edgeClues', edgeClues.items[slot], 'join'));
      return programRequest(program, store.getState(), 'check');
    };
    return { session, store, current, mark };
  }
  const a = open(original), b = open(renamed), c = open(moved);
  const reference = a.current().mapping.problem.edgeClues.items[0].id;
  const view = b.current();
  const { cells, vertexClues, edgeClues } = view.mapping.problem;
  assert(cells.index.cell.has('a') && vertexClues.index.vertex.has('a') && edgeClues.index.edge.has('a'));
  const cell = cells.items[cells.index.cell.get('a')!];
  assert(!writeClue(b.store, view, 'edgeClues', cell, 'bar'));
  assert(!writeClue(b.store, view, 'edgeClues', a.current().mapping.problem.edgeClues.items[0], 'join'));
  const expected = a.mark(reference);
  assert.deepEqual(b.mark('a'), expected);
  assert(!writeClue(b.store, view, 'edgeClues', edgeClues.items[0], 'bar'));
  const raw = JSON.parse(writeBoardFile(b.session, 'edit', runtime));
  const { session: reopened } = readBoardFile(raw, runtime, false);
  assert.deepEqual(programRequest(reopened.program, reopened.store.getState(), 'check'), expected);
  const movedRequest = c.mark(reference);
  assert.notDeepEqual(movedRequest, expected);
  assert.deepEqual(c.current().board.edgeClues, [null, null, 'join', null]);
  const topology = c.store.getState().topology!;
  topology.edges.set('duplicate', { ...topology.edges.get(reference)!, id: 'duplicate' });
  assert.throws(c.current);
  topology.edges.delete('duplicate');
  topology.edges.delete(reference);
  assert.throws(c.current);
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
    const field = locationOf(tool, v.spec);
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
      const { targets, fixed } = part(v);
      const slot = fixed.indexOf(null);
      const site = targets.pairs || v.mapping.mesh
        ? slot < 0 ? undefined : { slot, target: targets.items[slot] }
        : items.find(t => !t.locked);
      if (!site) { failed.push('answer=' + n); continue; }
      if ('point' in site) assert.equal(hit(items, site.point), site);
      else if (v.mapping.mesh) {
        const [a, b] = v.mapping.hex!.mesh!.segments[site.slot].vertices;
        assert.equal(v.mapping.mesh.links.get(a)?.get(b), site.slot);
        assert.equal(v.mapping.mesh.links.get(b)?.get(a), site.slot);
        for (const endpoint of [items[a], items[b]]) {
          assert(!endpoint.locked);
          assert.equal(hit(items, endpoint.point), endpoint);
        }
      } else {
        for (const id of [site.target.id, site.target.peer]) {
          const endpoint = items.find(t => t.target.kind === targets.pairKind && t.target.id === id);
          assert(endpoint && !endpoint.locked);
          assert.equal(hit(items, endpoint.point), endpoint);
        }
      }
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
  if (shared.genre === 'doppelblock') {
    for (const [rows, cols] of [[6, 7], [1, 1], [51, 51]]) {
      store.getState().newPuzzle({ gridType: 'square', rows, cols });
      assert.deepEqual(request(), blank);
    }
    for (const side of [2, 6]) {
      store.getState().newPuzzle({ gridType: 'square', rows: side, cols: side });
      const current = view();
      assert.equal(current.board.cells.length, side * side);
      assert.equal(current.answer.layers.find(l => l.layer === 'value')?.max, side - 2);
    }
  } else {
    store.getState().newPuzzle({ gridType: 'square', rows: 6, cols: 7 });
    assert.equal(view().board.cells.length, 42);
  }
  if (failed.length) console.log('unsupported', shared.genre, JSON.stringify(failed));
  assert.deepEqual(failed, []);
});
afterAll(() => console.log('Inputs', { programs: programs.length, clues, answers, marks, patterns, combined }));
