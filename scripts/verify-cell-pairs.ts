import assert from 'node:assert/strict';
import { it } from 'vitest';
import opaque from '../e2e/fixtures/slitherlink-opaque-board.json' with { type: 'json' };
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { programRequest } from '../src/rule-kit/programCheck';
import type { RuleRuntime } from '../src/rule-kit/runtime';
import { createProgramSession } from '../src/rule-kit/session';
import { inputView, writeAnswers, writeClue, writeClues } from '../src/rule-kit/shared/actions';
import { clueTools, numberRange } from '../src/rule-kit/shared/tools';
import { createEmptyElements } from '../src/store/slices/elements/state';
import { readAnswer, solution } from '../src/rule-kit/shared/answer';
import { mixedEdges, shadedNumbers } from '../src/rules/shared/diagram';

export function verifyCellPairs(runtime: RuleRuntime) {
  function open(genre: string, file = JSON.stringify(opaque)) {
    const program = runtime.programs.find(p => p.doc.id === genre)!;
    const session = createProgramSession(program, program.name);
    const { store, plan: { shared } } = session;
    assert(shared && program.inputs && store.getState().importPuzzle(file));
    const problem = createEmptyElements();
    problem.ruleParameters = { inputs: { arrays: [], values: {} } };
    store.setState({ puzzle: { ...store.getState().puzzle, problem, answer: createEmptyElements() },
      currentSchemaId: null, activeLayer: 'answer' });
    const view = () => inputView(store.getState(), shared, program.inputs!);
    const target = (v: ReturnType<typeof view>, name: 'shade' | 'value', id: string) => {
      const { targets } = v.answer.layers.find(l => l.layer === name)!;
      const at = targets.index.cell.get(id);
      assert(at !== undefined);
      return targets.items[at];
    };
    const check = () => programRequest(program, store.getState(), 'check');
    return { session, store, view, target, check };
  }

  type View = ReturnType<ReturnType<typeof open>['view']>;
  function edge(v: View, layer: 'line' | 'border', id: string) {
    const table = v.mapping.answer(layer);
    const at = table.index.edge.get(id);
    assert(at !== undefined);
    return table.items[at];
  }

  it('keeps path and wall crosses on one Pencils edge independent, even with colliding IDs', () => {
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"border / 1"', '"a"');
    const moved = original.replaceAll('"border / 1"', '"other"').replaceAll('"border / 2"', '"border / 1"');
    function enter(file: string, id: string) {
      const { view, store, session, check } = open('pencils', file);
      const v = view(), line = edge(v, 'line', id), wall = edge(v, 'border', id);
      const { edgeClues, vertexClues, cells } = v.mapping.problem;
      const clue = edgeClues.items[edgeClues.index.edge.get(id)!];
      const foreign = edge(open('pencils', file).view(), 'line', id);
      const bad = [clue, foreign, { ...wall }, edge(view(), 'line', id)];
      if (id === 'a') {
        assert(cells.index.cell.has(id) && vertexClues.index.vertex.has(id));
        bad.push(cells.items[cells.index.cell.get(id)!], vertexClues.items[vertexClues.index.vertex.get(id)!]);
      }
      const empty = check();
      for (const other of bad) {
        assert(!writeAnswers(store, v, new Map([[line, 0], [other, 0]])));
        assert.deepEqual(check(), empty);
      }
      assert.notEqual(wall, line);
      assert(writeAnswers(store, v, new Map([[line, 0], [wall, 0]])));
      const both = check(), current = view();
      const { answer } = store.getState().puzzle;
      const crosses = Object.values(answer.symbols);
      assert.deepEqual(crosses.map(s => [s.cellId, s.objectKey]), [[id, 'line'], [id, 'border']]);
      const raw = JSON.parse(writeBoardFile(session, 'edit', runtime));
      const { session: copy } = readBoardFile(raw, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), both);
      for (const defect of [{ objectKey: undefined }, { objectKey: 'border' }, { cellId: 'e-0-0-h' }]) {
        const broken = structuredClone(answer);
        Object.assign(broken.symbols[crosses[0].id], defect);
        assert.throws(() => readAnswer(current.layout, broken, 'check'));
      }
      assert(writeAnswers(store, current, new Map([[edge(current, 'line', id), 1]])));
      const replaced = store.getState().puzzle.answer;
      assert.deepEqual(Object.values(replaced.symbols), [crosses[1]]);
      assert.equal(Object.values(replaced.lines)[0].lineTarget, 'cell');
      const malformed = structuredClone(replaced);
      delete Object.values(malformed.lines)[0].lineTarget;
      assert.throws(() => readAnswer(current.layout, malformed, 'check'));
      const next = view();
      assert(writeAnswers(store, next, new Map([[edge(next, 'border', id), 1]])));
      assert.deepEqual(Object.values(store.getState().puzzle.answer.lines).map(l => l.lineTarget), ['cell', 'edge']);
      assert.equal(Object.keys(store.getState().puzzle.answer.symbols).length, 0);
      store.getState().undo();
      assert.deepEqual(store.getState().puzzle.answer, replaced);
      store.getState().undo();
      assert.deepEqual(check(), both);
      return both;
    }
    const base = enter(original, 'border / 1');
    assert.deepEqual(enter(renamed, 'a'), base);
    const changed = enter(moved, 'border / 1');
    const value = Array(4).fill(null);
    const before = [0, null, null, null], after = [null, null, 0, null];
    assert.deepEqual(base.state, { value, line: before, border: before });
    assert.deepEqual(changed.state, { value, line: after, border: after });
  });

  it('rejects the entire mixed gesture when a live edge becomes ambiguous, deleted or out of scope', () => {
    const { view, store } = open('pencils');
    const v = view(), id = 'border / 1';
    const marks = new Map([[edge(v, 'line', id), 1], [edge(v, 'border', id), 0]]);
    store.setState({ useTopology: false });
    assert(!writeAnswers(store, v, marks));
    store.setState({ useTopology: true });
    const { edges } = store.getState().topology!;
    edges.set('duplicate', { ...edges.get(id)!, id: 'duplicate' });
    assert.throws(view);
    assert(!writeAnswers(store, v, marks));
    edges.delete('duplicate');
    edges.delete(id);
    assert.throws(view);
    assert(!writeAnswers(store, v, marks));
    assert.deepEqual(store.getState().puzzle.answer, createEmptyElements());
  });

  it('requires complete layers and scopes partial Pencils facts, dots and trial colors to each channel', () => {
    const v = open('pencils').view();
    const facts = { value: [0, null, null, null], line: [0, null, 1, null], border: [0, 1, null, null] };
    const partial = solution(v.layout, { status: 'multiple', facts }).partialAnswer!;
    const { state, values } = readAnswer(v.layout, partial, 'check');
    assert.deepEqual(values, facts);
    const art = mixedEdges(v, v.board, state, values, { levels: { line: [1], border: [2], value: [0] } });
    assert.equal(art.match(/class="kit-no-line trial"/g)?.length, 1);
    assert.equal(art.match(/class="kit-no-border trial trial2"/g)?.length, 1);
    assert.equal(art.match(/class="kit-explicit-dot"/g)?.length, 1);
    assert.throws(() => solution(v.layout, { status: 'unique', facts }));
    for (const broken of [{ line: facts.line, border: facts.border }, { ...facts, shade: facts.line },
      { ...facts, value: [5, null, null, null] }, { ...facts, line: [0] }]) {
      assert.throws(() => solution(v.layout, { status: 'multiple', facts: broken }));
    }
  });

  it('does not draw or edit a fixed Balloon Box zero as a player cross', () => {
    const { store, view } = open('balloon-box');
    const v = view(), id = 'border / 1';
    assert.deepEqual(v.answer.state.border, [0, 0, 0, 0]);
    assert(!writeAnswers(store, v, new Map([[edge(v, 'border', id), 1]])));
    assert(writeAnswers(store, v, new Map([[edge(v, 'line', id), 0]])));
    const next = view();
    const art = mixedEdges(next, next.board, next.answer.state, next.answer.values);
    assert(art.includes('class="kit-no-line"'));
    assert(!art.includes('class="kit-no-border"'));
    assert.throws(() => solution(v.layout, { status: 'multiple',
      facts: { line: [0, null, null, null], border: [1, null, null, null] } }));
  });

  it('links Japanese Sums digits, shading and outside sums to independent live targets', () => {
    // This fixture intentionally uses the same key for a cell, a corner and a frame edge.
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '"old / κ"');
    const moved = renamed.replaceAll('"a"', '"a|b"');
    function enter(file: string, id: string) {
      const { session, store, view, target, check } = open('japanese-sums', file);
      const state = store.getState();
      const v = view();
      const shade = target(v, 'shade', id), digit = target(v, 'value', id);
      const { cells, vertexClues, outside } = v.mapping.problem;
      assert.notEqual(shade, digit);
      assert(cells.index.cell.has(id) && vertexClues.index.vertex.has(id));
      const stale = target(view(), 'value', id);
      const corner = vertexClues.items[vertexClues.index.vertex.get(id)!];
      const clue = cells.items[cells.index.cell.get(id)!];
      const empty = check();
      for (const bad of [corner, stale, clue, { ...digit }]) {
        assert(!writeAnswers(store, v, new Map([[shade, 1], [bad, 0]])));
        assert.deepEqual(check(), empty);
      }
      if (outside.index.edge.has(id)) {
        const frame = outside.items[outside.index.edge.get(id)!];
        assert(!writeAnswers(store, v, new Map([[frame, 0]])));
        state.setActiveLayer('problem');
        assert(!writeClue(store, view(), 'outside', digit, 'seq:1,?'));
        assert(writeClue(store, v, 'outside', frame, 'seq:1,?'));
        assert.deepEqual(view().board.outside, ['seq:1,?', ...Array(7).fill(null)]);
        state.undo();
        state.setActiveLayer('answer');
      }
      const current = view();
      const black = target(current, 'shade', id), blank = target(current, 'value', id);
      assert(writeAnswers(store, current, new Map([[black, 1], [blank, 0]])));
      assert(!writeAnswers(store, current, new Map([[black, null]])));
      const marked = check();
      assert.equal(Object.values(store.getState().puzzle.answer.surfaces)[0].cellId, id);
      assert.equal(Object.values(store.getState().puzzle.answer.numbers)[0].cellId, id);
      const raw = JSON.parse(writeBoardFile(session, 'edit', runtime));
      const { session: copy } = readBoardFile(raw, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), marked);
      const next = view();
      assert(writeAnswers(store, next, new Map([[target(next, 'value', id), null]])));
      assert.deepEqual(view().answer.state.shade, marked.state.shade);
      assert.deepEqual(view().answer.state.value, empty.state.value);
      state.undo();
      assert.deepEqual(check(), marked);
      state.undo();
      assert.deepEqual(check(), empty);
      state.redo();
      assert.deepEqual(check(), marked);
      return marked;
    }
    const base = enter(original, 'a|b');
    assert.deepEqual(base.state.shade, [1, null, null, null]);
    assert.deepEqual(base.state.value, [0, null, null, null]);
    assert.deepEqual(enter(renamed, 'old / κ'), base);
    const changed = enter(moved, 'a|b');
    assert.deepEqual(changed.state.shade, [null, null, null, 1]);
    assert.deepEqual(changed.state.value, [null, null, null, 0]);
  });

  it('invalidates a gesture on mode changes, missing cells and ambiguous coordinates', () => {
    const { view, store, target } = open('falling-letters');
    const v = view(), at = target(v, 'value', 'a|b');
    store.setState({ useTopology: false });
    assert(!writeAnswers(store, v, new Map([[at, 2]])));
    store.setState({ useTopology: true });
    const topology = store.getState().topology!;
    const cell = topology.cells.get(at.id)!;
    topology.cells.set('duplicate', { ...cell, id: 'duplicate' });
    assert.throws(view);
    assert(!writeAnswers(store, v, new Map([[at, 2]])));
    topology.cells.delete('duplicate');
    topology.cells.delete(at.id);
    assert.throws(view);
    assert(!writeAnswers(store, v, new Map([[at, 2]])));
  });

  it('rechecks the digit range and givens after editing a Falling Letters room', () => {
    const { view, store, target, check } = open('falling-letters');
    const state = store.getState();
    const v = view(), id = 'a|b';
    assert.deepEqual(numberRange(v, 'number'), [1, 3]);
    assert(writeAnswers(store, v, new Map([[target(v, 'shade', id), 0], [target(v, 'value', id), 3]])));
    const full = check();
    state.setActiveLayer('problem');
    const split = view();
    assert(writeClues(store, split, 'borders', new Map(split.mapping.problem.borders.items.map(t => [t, 1]))));
    assert.deepEqual(numberRange(view(), 'number'), [1, 1]);
    assert.deepEqual(view().answer.values.value, Array(4).fill(null));
    assert.deepEqual(view().answer.values.shade, [0, null, null, null]);
    state.undo();
    assert.deepEqual(check(), full);
    for (const clue of ['white', 'black', 2]) {
      const current = view();
      const { cells } = current.mapping.problem;
      assert(writeClue(store, current, 'cells', cells.items[cells.index.cell.get(id)!], clue));
      const edited = view();
      assert.deepEqual(edited.answer.values.shade, Array(4).fill(null));
      assert.equal(edited.answer.values.value[0], clue === 'white' ? 3 : null);
      assert.equal(edited.answer.state.value[0], clue === 'black' ? 0 : clue === 'white' ? 3 : 2);
      state.setActiveLayer('answer');
      assert(!writeAnswers(store, edited, new Map([[target(edited, 'shade', id), 1]])));
      state.setActiveLayer('problem');
      state.undo();
      assert.deepEqual(check(), full);
    }
  });

  it('distinguishes two explicit zeros from unset or fixed values, including in trial mode', () => {
    const { view, store, target, session } = open('doppelblock');
    const v = view(), id = 'a|b';
    assert.deepEqual(clueTools(v), ['outside-sum']);
    assert(!writeAnswers(store, v, new Map([[target(v, 'value', id), 1]])));
    assert(writeAnswers(store, v, new Map([[target(v, 'shade', id), 0], [target(v, 'value', id), 0]])));
    const { api, board, answer } = view();
    const art = shadedNumbers(api, board, answer.state, answer.values, { levels: { shade: [1], value: [2] } });
    assert.equal(art.match(/class="kit-explicit-dot trial"/g)?.length, 1);
    assert.equal(art.match(/class="kit-blank-value trial trial2"/g)?.length, 1);
    assert(!shadedNumbers(api, board, answer.state).includes('kit-'));
    assert.deepEqual(answer.values.value, [0, null, null, null]);
    assert.deepEqual(answer.values.shade, [0, null, null, null]);
    const submitted = programRequest(session.program, store.getState(), 'judge');
    assert.deepEqual(submitted.state.value, [0, 0, 0, 0]);
    const raw = JSON.parse(writeBoardFile(session, 'edit', runtime));
    raw.board.grid.cols = 3;
    assert.throws(() => readBoardFile(raw, runtime, false));
  });
}
