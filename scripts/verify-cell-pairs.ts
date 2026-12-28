import assert from 'node:assert/strict';
import { it } from 'vitest';
import opaque from '../e2e/fixtures/slitherlink-opaque-board.json' with { type: 'json' };
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { programRequest } from '../src/rule-kit/programCheck';
import type { RuleRuntime } from '../src/rule-kit/runtime';
import { createProgramSession } from '../src/rule-kit/session';
import { hit, neighbor, sites } from '../src/rules/shared/sites';
import { inputView, setInputFields, writeAnswers, writeClue, writeClues } from '../src/rule-kit/shared/actions';
import { acceptedBoard, initialLayers, type Answers } from '../src/rule-kit/shared/profile';
import { clueTools, clueValue, mirrorLetters, numberRange } from '../src/rule-kit/shared/tools';
import { createEmptyElements } from '../src/store/slices/elements/state';
import { checkedLayers, readAnswer, solution } from '../src/rule-kit/shared/answer';
import { diagonalVertices, linkBoard, mirrorBoard, mixedEdges, pointLines, shadedNumbers } from '../src/rules/shared/diagram';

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

  it('Tachiawase Block keeps two independent borders on the same live edge', () => {
    function exercise(file: string, id: string) {
      const { store, session, view, check } = open('tachiawase-block', file);
      function wall(v: View, panel: 'left' | 'right') {
        const table = v.mapping.answer('border');
        const slot = table.byPanel?.[panel].get(id);
        assert(slot !== undefined);
        return table.items[slot];
      }
      const v = view(), left = wall(v, 'left'), right = wall(v, 'right');
      const both = new Map([[left, 1], [right, 0]]);
      assert.equal(left.id, right.id);
      assert.notEqual(left, right);
      const { cells, edgeClues, vertexClues } = v.mapping.problem;
      if (id === 'a') assert(cells.index.cell.has(id) && vertexClues.index.vertex.has(id));
      for (const bad of [edgeClues.items[edgeClues.index.edge.get(id)!], cells.items[3], vertexClues.items[4],
        { ...right }, wall(view(), 'right'), wall(open('tachiawase-block', file).view(), 'right')])
        assert(!writeAnswers(store, v, new Map([[left, 1], [bad, 0]])));
      store.setState({ useTopology: false });
      assert(!writeAnswers(store, v, both));
      store.setState({ useTopology: true });
      const { edges } = store.getState().topology!;
      const edge = edges.get(id)!;
      edges.set('repeat', { ...edge, id: 'repeat' });
      assert.throws(view);
      assert(!writeAnswers(store, v, both));
      edges.delete('repeat');
      edges.delete(id);
      assert.throws(view);
      assert(!writeAnswers(store, v, both));
      edges.set(id, edge);
      assert(!writeAnswers(store, v, new Map([[left, 2]])));
      assert.deepEqual(check().state, { border: Array(8).fill(null) });
      assert(writeAnswers(store, v, both));
      const actual = check();
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const answer = store.getState().puzzle.answer;
      const line = Object.values(answer.lines)[0], cross = Object.values(answer.symbols)[0];
      assert.equal(line.rulePanel, 'left');
      assert.equal(cross.rulePanel, 'right');
      for (const change of [{ rulePanel: undefined }, { rulePanel: 'left' }, { rulePanel: 'unknown' },
        { cellId: 'absent' }, { pointType: 'cell' }, { objectKey: 'line' }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.symbols[cross.id], change);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      for (const change of [{ rulePanel: undefined }, { rulePanel: 'right' }, { rulePanel: 'unknown' },
        { edgeId: 'absent' }, { from: 'absent' }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.lines[line.id], change);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      const pair = view();
      assert(writeAnswers(store, pair, new Map([[wall(pair, 'right'), 1]])));
      assert.deepEqual(Object.values(store.getState().puzzle.answer.lines).map(l => l.rulePanel), ['left', 'right']);
      const again = view();
      assert(writeAnswers(store, again, new Map([[wall(again, 'left'), null]])));
      assert.deepEqual(Object.values(store.getState().puzzle.answer.lines).map(l => l.rulePanel), ['right']);
      store.getState().undo();
      store.getState().undo();
      assert.deepEqual(check(), actual);
      return actual;
    }
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"border / 1"', '"a"');
    const moved = original.replaceAll('"border / 1"', '"other"').replaceAll('"border / 2"', '"border / 1"');
    const first = exercise(original, 'border / 1');
    assert.deepEqual(exercise(renamed, 'a'), first);
    assert.deepEqual(first.state, { border: [1, null, null, null, 0, null, null, null] });
    assert.deepEqual(exercise(moved, 'border / 1').state, { border: [null, null, 1, null, null, null, 0, null] });
  });

  it('Tachiawase Block maps clues on both sides of the gap and rejects ambiguous or stale cells', () => {
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '" 左 / 右 "');
    const moved = renamed.replaceAll('"a"', '"a|b"');
    function exercise(file: string, id: string) {
      const { store, session, view, check } = open('tachiawase-block', file);
      store.getState().setActiveLayer('problem');
      const v = view(), clues = sites(v, 'cells', false);
      const { cells, secondCells, vertexClues } = v.mapping.problem;
      const slot = cells.index.cell.get(id)!;
      assert.equal(secondCells.index.cell.get(id), slot);
      assert(vertexClues.index.vertex.has(id));
      assert.equal(clues.length, 8);
      assert.equal(neighbor(clues, clues[1], 'ArrowRight'), clues[4]);
      assert.equal(neighbor(clues, clues[4], 'ArrowLeft'), clues[1]);
      assert.equal(hit(clues, [110, 20]), undefined);
      const edges = sites(v, undefined, false);
      assert.equal(edges.length, 8);
      assert.equal(hit(edges, [110, 48]), undefined);
      assert.equal(hit(edges, [48, 24]), edges[0]);
      assert.equal(hit(edges, [172.8, 24]), edges[4]);
      const left = cells.items[slot], right = secondCells.items[slot];
      assert.equal(clues[slot].target, left);
      assert.equal(clues[slot + 4].target, right);
      const edit = () => writeClues(store, v, 'cells', new Map<typeof left, number | string>([[left, 1], [right, 'question']]));
      const boardCells = store.getState().topology!.cells;
      const prior = boardCells.get(id)!;
      boardCells.delete(id);
      assert(!edit());
      boardCells.set(id, prior);
      boardCells.set('repeat', { ...prior, id: 'repeat' });
      assert(!edit());
      boardCells.delete('repeat');
      assert(!writeClue(store, v, 'secondCells', left, 'question'));
      assert(!writeClue(store, v, 'cells', vertexClues.items[vertexClues.index.vertex.get(id)!], 1));
      for (const c of [-1, 2147483648, 'wall']) {
        assert(!writeClue(store, v, 'cells', left, c));
        assert(!writeClue(store, v, 'cells', right, c));
      }
      assert(edit());
      assert(!edit());
      const actual = check();
      const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const rightMark = Object.values(store.getState().puzzle.problem.symbols).find(m => m.ruleClue?.field === 'secondCells')!;
      const bad = structuredClone(saved);
      bad.board.state.problem.symbols[rightMark.id].ruleClue.field = 'cells';
      assert.throws(() => readBoardFile(bad, runtime, false));
      store.getState().undo();
      assert.equal(view().board.secondCells, undefined);
      store.getState().redo();
      assert.deepEqual(check(), actual);
      const next = view();
      assert(writeClue(store, next, 'cells', next.mapping.problem.secondCells.items[slot], 0));
      assert.equal(view().board.cells[slot], 1);
      assert.equal(view().board.secondCells?.[slot], 0);
      const { api, spec, board } = next;
      assert.throws(() => initialLayers({ ...api, center: (_, i) => api.center(board, i % 4) }, spec, board));
      assert.throws(() => initialLayers({ ...api, initial: () => ({ border: Array(4).fill(null) }) }, spec, board));
      assert.throws(() => acceptedBoard(api, spec, { ...next.data, secondCells: [null] }));
      return actual;
    }
    const first = exercise(original, 'a|b');
    assert.deepEqual(exercise(renamed, ' 左 / 右 '), first);
    assert.deepEqual(first.puzzle, { h: 2, w: 2, cells: [1, null, null, null], secondCells: ['question', null, null, null] });
    assert.deepEqual(exercise(moved, 'a|b').puzzle,
      { h: 2, w: 2, cells: [null, null, null, 1], secondCells: [null, null, null, 'question'] });
  });

  it('Bunnyhop keeps opposite arcs on their own live cells even when they share both endpoints', () => {
    function exercise(file: string, first: string, last: string) {
      const { store, session, view, check } = open('bunnyhop', file);
      const v = view(), arcs = v.mapping.answer('cellArc').items;
      assert.deepEqual(arcs.map(a => a.id), [first, 'cell-0-0', 'A', last]);
      assert.equal(v.mapping.problem.cells.index.cell.get(first), 0);
      assert(v.mapping.problem.vertexClues.index.vertex.has(first));
      const pair = new Map([[arcs[0], 2], [arcs[1], 4]]);
      const { topology } = store.getState();
      const owner = topology!.cells.get(first)!;
      topology!.cells.delete(first);
      assert.throws(view);
      assert(!writeAnswers(store, v, pair));
      topology!.cells.set(first, owner);
      topology!.cells.set('repeat', { ...owner, id: 'repeat' });
      assert.throws(view);
      assert(!writeAnswers(store, v, pair));
      topology!.cells.delete('repeat');
      for (const site of [v.mapping.problem.cells.items[0], { ...arcs[0] }, view().mapping.answer('cellArc').items[0]])
        assert(!writeAnswers(store, v, new Map([[site, 1]])));
      for (const n of [0, 1.5, 5]) assert(!writeAnswers(store, v, new Map([[arcs[0], n]])));
      assert(writeAnswers(store, v, pair));
      const values = () => (check().state as Answers).cellArc;
      assert.deepEqual(values(), [2, 4, null, null]);
      const play = view();
      assert(writeAnswers(store, play, new Map([[play.mapping.answer('cellArc').items[0], 3]])));
      assert.deepEqual(values(), [3, 4, null, null]);
      assert.equal(Object.keys(store.getState().puzzle.answer.numbers).length, 2);
      const next = view();
      assert(writeAnswers(store, next, new Map([[next.mapping.answer('cellArc').items[1], null]])));
      assert.deepEqual(values(), [3, null, null, null]);
      const judge = programRequest(session.program, store.getState(), 'judge');
      assert.deepEqual((judge.state as Answers).cellArc, [3, 0, 0, 0]);
      store.getState().undo();
      store.getState().undo();
      assert.deepEqual(values(), [2, 4, null, null]);
      store.getState().setActiveLayer('problem');
      const before = view(), cell = before.mapping.problem.cells.items[0];
      assert(!writeClue(store, before, 'cells', before.mapping.answer('cellArc').items[0], 'wall'));
      assert(!writeClue(store, before, 'cells', cell, 'black'));
      assert(writeClue(store, before, 'cells', cell, 'wall'));
      assert(!writeClue(store, before, 'cells', cell, null));
      const wall = view();
      assert.equal(wall.board.cells[0], 'wall');
      assert.deepEqual(values(), [0, 4, null, null]);
      assert.equal(wall.answer.layers[0].values[0], null);
      assert.equal(sites(wall, undefined, false)[0].label, 'マス 1行1列 黒マス 固定');
      store.getState().undo();
      assert.deepEqual(values(), [2, 4, null, null]);
      store.getState().redo();
      store.getState().setActiveLayer('answer');
      const given = view(), targets = given.mapping.answer('cellArc').items;
      assert(!writeAnswers(store, given, new Map([[targets[0], 1]])));
      assert(writeAnswers(store, given, new Map([[targets[2], 1], [targets[3], 3]])));
      const actual = check();
      assert.deepEqual(values(), [0, 4, 1, 3]);
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const mark = Object.values(store.getState().puzzle.answer.numbers).find(n => n.cellId === last)!;
      for (const change of [{ cellId: first }, { cellId: 'A' }, { cellId: 'absent' },
        { position: 'corner' }, { value: '0' }, { value: '5' }, { value: '03' }, { value: 'right' }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.numbers[mark.id], change);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      const { api, spec, board } = given;
      const options = api.genreOptions(spec.genre, board);
      for (const change of [{ answerMarks: null }, { fixed: {} }, { tools: {} }, { tools: {
        cellArc: [['1', '上'], ['3', '下'], ['2', '右'], ['4', '左']] as [string, string][],
      } }]) assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, ...change }) }, spec, board));
      assert.throws(() => initialLayers({ ...api, center: () => [24, 24] }, spec, board));
      assert.throws(() => initialLayers({ ...api, initial: () => ({ cellArc: Array(4).fill(null) }) }, spec, board));
      return actual;
    }
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '" 弧 / 左 "');
    const base = exercise(original, 'a|b', 'a');
    assert.deepEqual(exercise(renamed, ' 弧 / 左 ', 'a'), base);
    const moved = renamed.replaceAll('"a"', '"a|b"').replaceAll('" 弧 / 左 "', '"a"');
    assert.deepEqual(exercise(moved, 'a', 'a|b'), base);
  });

  it('keeps Ququ clues and both shading values on their own triangle of a live cell', () => {
    function exercise(file: string, first: string, last: string) {
      const { store, view, session, check } = open('ququ', file);
      const v = view();
      const values = () => (check().state as Answers).triangleShade;
      const places = sites(v, undefined, false);
      const clues = v.mapping.problem.triangleClues.items;
      const targets = v.mapping.answer('triangleShade').items;
      assert.equal(targets.length, 16);
      assert.deepEqual(targets.slice(0, 4).map(t => [t.id, t.part]),
        ['top', 'right', 'bottom', 'left'].map(face => [first, face]));
      assert.equal(targets[15].id, last);
      for (const site of places) {
        assert.equal(hit(places, site.point), site);
        assert.equal(site.target, targets[site.slot]);
      }
      assert.deepEqual(numberRange(v, 'number'), [1, 16]);
      for (const [x, y, slot] of [[24, 24, 0], [47, 1, 0], [47, 47, 2], [48, 24, 7], [24, 48, 8]])
        assert.equal(hit(places, [x, y]), places[slot]);
      assert.equal(hit(places, [96, 24]), undefined);
      assert.equal(neighbor(places, places[1], 'ArrowRight'), places[7]);
      assert.equal(neighbor(places, places[7], 'ArrowLeft'), places[1]);
      const changes = new Map([[targets[0], 1], [targets[1], 0], [targets[2], 1], [targets[15], 0]]);
      const { topology } = store.getState();
      const owner = topology!.cells.get(first)!;
      assert(topology!.vertices.has(first) && topology!.edges.has(first));
      topology!.cells.delete(first);
      assert.throws(view);
      assert(!writeAnswers(store, v, changes));
      topology!.cells.set(first, owner);
      topology!.cells.set('repeat', { ...owner, id: 'repeat' });
      assert.throws(view);
      assert(!writeAnswers(store, v, changes));
      topology!.cells.delete('repeat');
      for (const target of [clues[0], { ...targets[0] }, view().mapping.answer('triangleShade').items[0]])
        assert(!writeAnswers(store, v, new Map([[target, 1]])));
      assert(!writeAnswers(store, v, new Map([[targets[2], 2]])));
      assert(writeAnswers(store, v, changes));
      assert(!writeAnswers(store, v, changes));
      const marked = Array(16).fill(null).with(0, 1).with(1, 0).with(2, 1).with(15, 0);
      assert.deepEqual(values(), marked);
      store.getState().setActiveLayer('problem');
      const before = view(), inputs = before.mapping.problem.triangleClues.items;
      assert(!writeClue(store, before, 'triangleClues', before.mapping.answer('triangleShade').items[3], 'question'));
      for (const value of [0, 17, '2', 'wall'])
        assert(!writeClue(store, before, 'triangleClues', inputs[0], value));
      assert(writeClues(store, before, 'triangleClues', new Map<typeof inputs[number], string | number>(
        [[inputs[0], 16], [inputs[3], 'question']])));
      const given = view();
      assert.deepEqual(check().puzzle.triangleClues, Array(16).fill(null).with(0, 16).with(3, 'question'));
      assert.deepEqual(values(), marked.with(0, 0).with(3, 0));
      assert.equal(given.answer.layers[0].values[0], null);
      assert(!writeClue(store, before, 'triangleClues', inputs[1], 1));
      assert.deepEqual(sites(given, undefined, true).slice(0, 4).map(t => t.locked), [true, false, false, true]);
      const actual = check();
      store.getState().undo();
      assert.deepEqual(values(), marked);
      store.getState().redo();
      assert.deepEqual(check(), actual);
      store.getState().setActiveLayer('answer');
      const play = view();
      assert(!writeAnswers(store, play, new Map([[play.mapping.answer('triangleShade').items[0], 1]])));
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const { puzzle } = store.getState();
      for (const side of ['problem', 'answer'] as const) {
        const marks = Object.values(puzzle[side].symbols).filter(m => m.cellId === first);
        assert.equal(marks.length, 2);
        for (const change of [{ ruleTriangle: undefined }, { ruleTriangle: 'up' }, { ruleTriangle: marks[1].ruleTriangle },
          { pointType: 'vertex' }, { cellId: 'absent' }, { ruleChord: 'diag-02' }, { rotation: 90 }]) {
          const bad = structuredClone(saved);
          Object.assign(bad.board.state[side].symbols[marks[0].id], change);
          assert.throws(() => readBoardFile(bad, runtime, false));
        }
      }
      const { api, board, spec } = given;
      const options = api.genreOptions('ququ', board);
      for (const change of [{ triangles: false }, { fixed: {} }, { answerMarks: null }])
        assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, ...change }) }, spec, board));
      assert.throws(() => initialLayers({ ...api, center: () => [24, 24] }, spec, board));
      assert.throws(() => initialLayers({ ...api, initial: () => ({ triangleShade: Array(16).fill(null) }) }, spec, board));
      return actual;
    }
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '" 三角 / 右 "');
    const base = exercise(original, 'a|b', 'a');
    assert.deepEqual(exercise(renamed, ' 三角 / 右 ', 'a'), base);
    assert.deepEqual(exercise(renamed.replaceAll('"a"', '"a|b"'), ' 三角 / 右 ', 'a|b'), base);
  });

  it('anchors every Turtle Shell Loop diagonal to its owning cell and named pair of corners', () => {
    function exercise(file: string, first: string, last: string) {
      const { store, view, check, session } = open('turtle-shell-loop', file);
      const v = view(), layout = v.answer.layers[0];
      const { mesh } = v.mapping;
      assert(mesh);
      assert.equal(mesh.nodes.items.length, 16);
      assert.equal(layout.targets.items.length, 36);
      assert.equal(layout.targets.items[1].id, first);
      assert.equal(layout.targets.items[35].id, last);
      const vertices = sites(v, undefined, false);
      for (const node of vertices) {
        assert.equal(hit(vertices, node.point), node);
        assert.equal(node.target, mesh.nodes.items[node.slot]);
        assert(node.label.includes('頂点'));
      }
      // Three long diagonals all pass through the same center.
      const lines = layout.targets.items;
      const changes = new Map([[lines[1], 1], [lines[4], 0], [lines[7], 1], [lines[35], 0]]);
      const values = () => (check().state as Answers).vertexLine;
      assert.equal(mesh.links.get(0)?.get(8), 1);
      assert.equal(mesh.links.get(8)?.get(0), 1);
      assert.equal(mesh.links.get(0)?.get(3), undefined);
      for (const wrong of [mesh.nodes.items[0], { ...lines[1] }, view().mapping.answer('vertexLine').items[1]]) {
        assert(!writeAnswers(store, v, new Map([[wrong, 1]])));
      }
      const { topology } = store.getState();
      const owner = topology!.cells.get(first)!;
      topology!.cells.delete(first);
      assert.throws(view);
      assert(!writeAnswers(store, v, changes));
      topology!.cells.set(first, owner);
      topology!.cells.set('repeat', { ...owner, id: 'repeat' });
      assert.throws(view);
      assert(!writeAnswers(store, v, changes));
      topology!.cells.delete('repeat');
      assert(writeAnswers(store, v, changes));
      const actual = check();
      assert.deepEqual(values(), Array(36).fill(null).with(1, 1).with(4, 0).with(7, 1).with(35, 0));
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const marks = Object.values(store.getState().puzzle.answer.symbols);
      const diagonal = marks.find(m => m.cellId === first && m.ruleChord === 'diag-03')!;
      assert(diagonal);
      for (const fields of [{ cellId: 'gone' }, { ruleChord: 'diag-14' }, { ruleChord: 'diag-01' },
        { ruleChord: undefined }, { pointType: 'vertex' }, { symbolType: 'rule-vertex' }, { rotation: 90 }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.symbols[diagonal.id], fields);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      store.getState().setActiveLayer('problem');
      const before = view(), clue = before.mapping.problem.cells.items[0];
      assert(writeClue(store, before, 'cells', clue, 'chords:258'));
      const given = view();
      assert.deepEqual(given.answer.layers[0].fixed.slice(0, 9), [null, 1, null, null, null, null, null, null, 1]);
      assert.equal(given.answer.layers[0].values[1], null);
      assert.equal(given.answer.layers[0].values[4], 0);
      assert.equal(given.answer.layers[0].values[7], 1);
      assert.equal(values()[8], 1);
      assert(!writeClue(store, before, 'cells', clue, 'diag-02'));
      assert(!writeClue(store, given, 'cells', given.mapping.problem.cells.items[0], 'chords:512'));
      assert(!writeClue(store, given, 'edgeClues', given.mapping.problem.edgeClues.items[1], 7));
      assert(writeClue(store, given, 'edgeClues', given.mapping.problem.edgeClues.items[1], 0));
      assert.deepEqual(check().puzzle.edgeClues, [null, 0, null, null, null]);
      store.getState().undo();
      store.getState().undo();
      assert.deepEqual(check(), actual);
      const { api, board, spec } = v;
      const options = api.genreOptions(spec.genre, board);
      assert(typeof options.vertexMesh === 'function');
      const shape = options.vertexMesh(board);
      for (const change of [{ owners: [] }, { points: [...shape.points].reverse() },
        { pairs: [...shape.pairs].reverse() }, { endpointsOnly: true }]) {
        assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options,
          vertexMesh: () => ({ ...shape, ...change }) }) }, spec, board));
      }
      return actual;
    }
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '"角 / 右上"');
    const base = exercise(original, 'a|b', 'a');
    assert.deepEqual(exercise(renamed, '角 / 右上', 'a'), base);
    assert.deepEqual(exercise(renamed.replaceAll('"a"', '"a|b"'), '角 / 右上', 'a|b'), base);
  });

  it('keeps the wall and the sum of 12 independent on the same oblique hexagon side', () => {
    function exercise(file: string, first: string, last: string) {
      const { session, store, view, check, target } = open('honey-dozen', file);
      store.getState().setActiveLayer('problem');
      const v = view(), { borders, edgeClues, cells } = v.mapping.problem;
      assert.deepEqual(borders.items.map(a => [a.id, a.peer]), [
        [first, 'cell-0-0'], [first, 'A'], ['cell-0-0', 'A'], ['cell-0-0', last], ['A', last],
      ]);
      assert.deepEqual(sites(v, 'borders', false).map(s => s.slot), [0, 1, 2, 3, 4]);
      for (const field of ['borders', 'edgeClues'] as const) {
        const points = sites(v, field, false);
        for (const site of points) {
          assert(site.ends && !site.hex && site.label.startsWith('辺'));
          assert.equal(hit(points, site.point)?.target, site.target);
        }
      }
      for (const bad of [edgeClues.items[2], cells.items[1], { ...borders.items[2] }, view().mapping.problem.borders.items[2]]) {
        assert(!writeClue(store, v, 'borders', bad, 1));
      }
      const { topology } = store.getState();
      const cell = topology!.cells.get('A')!;
      topology!.cells.set('ambiguous', { ...cell, id: 'ambiguous' });
      assert.throws(view);
      assert(!writeClue(store, v, 'borders', borders.items[2], 1));
      topology!.cells.delete('ambiguous');
      topology!.cells.delete('A');
      assert.throws(view);
      assert(!writeClue(store, v, 'edgeClues', edgeClues.items[2], 'dozen'));
      topology!.cells.set('A', cell);
      const wall = view();
      assert(writeClue(store, wall, 'borders', wall.mapping.problem.borders.items[2], 1));
      assert(!writeClue(store, v, 'edgeClues', edgeClues.items[2], 'dozen'));
      const ink = view();
      assert(!writeClue(store, ink, 'edgeClues', ink.mapping.problem.edgeClues.items[2], 3));
      assert(writeClue(store, ink, 'edgeClues', ink.mapping.problem.edgeClues.items[2], 'dozen'));
      const numbered = view();
      assert(writeClue(store, numbered, 'cells', numbered.mapping.problem.cells.items[1], 3));
      assert.deepEqual(check().puzzle.borders, [0, 0, 1, 0, 0]);
      assert.deepEqual(check().puzzle.edgeClues, [null, null, 'dozen', null, null]);
      const erase = view();
      assert(writeClue(store, erase, 'borders', erase.mapping.problem.borders.items[2], null));
      assert.deepEqual(check().puzzle.borders, [0, 0, 0, 0, 0]);
      assert.deepEqual(check().puzzle.edgeClues, [null, null, 'dozen', null, null]);
      store.getState().undo();
      store.getState().setActiveLayer('answer');
      const play = view(), other = target(play, 'value', 'A');
      assert(!writeAnswers(store, play, new Map([[target(play, 'value', 'cell-0-0'), 5]])));
      for (const bad of [0, 10]) assert(!writeAnswers(store, play, new Map([[other, bad]])));
      assert(writeAnswers(store, play, new Map([[other, 9]])));
      const actual = check();
      assert.deepEqual(actual.state.value, [null, 3, 9, null]);
      assert.deepEqual(actual.puzzle.borders, [0, 0, 1, 0, 0]);
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const lines = Object.values(store.getState().puzzle.problem.lines);
      assert.deepEqual(new Set(lines.map(l => l.ruleSide)), new Set(['dozen', 'region']));
      const id = lines.find(l => l.ruleSide === 'dozen')!.id;
      for (const change of [
        { toType: 'vertex' }, { from: 'removed' }, { to: 'cell-0-0' }, { ruleSide: 'region' }, { edgeId: first },
        { ruleExcluded: true }, { ruleSide: undefined }, { from: first, to: last }, { ruleColor: 'red' },
      ]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.problem.lines[id], change);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      return actual;
    }
    const source = JSON.stringify(opaque);
    const base = exercise(source, 'a|b', 'a');
    const renamed = source.replaceAll('"a|b"', '" 蜂 / 端 "');
    assert.deepEqual(exercise(renamed, ' 蜂 / 端 ', 'a'), base);
    assert.deepEqual(exercise(renamed.replaceAll('"a"', '"a|b"'), ' 蜂 / 端 ', 'a|b'), base);
  });

  it('moves Slicy sides with cell positions and drops input from stale boards', () => {
    const { store, view, check } = open('slicy');
    store.getState().setActiveLayer('problem');
    const before = view(), a = before.mapping.problem.borders.items[0];
    assert(!writeClue(store, before, 'edgeClues', before.mapping.problem.edgeClues.items[1], 'dozen'));
    const current = store.getState();
    const moved = JSON.stringify(opaque).replaceAll('"a|b"', '"swap"').replaceAll('"a"', '"a|b"').replaceAll('"swap"', '"a"');
    assert(current.importPuzzle(moved));
    store.setState({ puzzle: { ...store.getState().puzzle, problem: current.puzzle.problem, answer: createEmptyElements() },
      currentSchemaId: null, activeLayer: 'problem' });
    assert(!writeClue(store, before, 'borders', a, 1));
    const after = view(), { borders } = after.mapping.problem;
    assert.equal(borders.items[0].id, 'a');
    assert.equal(borders.items[4].peer, a.id);
    assert(writeClue(store, after, 'borders', borders.items[0], 1));
    assert.deepEqual(check().puzzle.borders, [1, 0, 0, 0, 0]);
    const blocked = view();
    assert(writeClue(store, blocked, 'cells', blocked.mapping.problem.cells.items[0], 'unused'));
    assert.deepEqual(check().state.shade, [0, null, null, null]);
  });

  it('binds the two RGB layers by cell ID and rejects missing, ambiguous and stale references', () => {
    function exercise(file: string, first: string, last: string) {
      const { session, store, view, check, target } = open('rgb-loop', file);
      const v = view(), { cells, vertexClues, outside } = v.mapping.problem;
      assert(cells.index.cell.has(first) && vertexClues.index.vertex.has(first) && outside.index.edge.has(first));
      const links = v.mapping.answer('line').items;
      assert.deepEqual(links.map(t => [t.id, t.peer]), [
        [first, 'cell-0-0'], [first, 'A'], ['cell-0-0', 'A'], ['cell-0-0', last], ['A', last],
      ]);
      const at = target(v, 'shade', first);
      const all = new Map([[at, 1], [links[0], 1], [links[1], 2], [links[2], 3], [links[4], 0]]);
      for (const other of [outside.items[0], vertexClues.items[0], { ...links[0] }, view().mapping.answer('line').items[0]]) {
        assert(!writeAnswers(store, v, new Map([[at, 0], [other, 1]])));
      }
      assert(!writeAnswers(store, v, new Map([[at, 0], [links[0], 4]])));
      assert(!writeAnswers(store, v, new Map([[links[1], 1], [at, 2]])));
      store.setState({ useTopology: false });
      assert(!writeAnswers(store, v, all));
      store.setState({ useTopology: true });
      const { topology } = store.getState();
      const cell = topology!.cells.get(first)!;
      topology!.cells.set('duplicate', { ...cell, id: 'duplicate' });
      assert.throws(view);
      assert(!writeAnswers(store, v, all));
      topology!.cells.delete('duplicate');
      topology!.cells.delete(first);
      assert.throws(view);
      assert(!writeAnswers(store, v, all));
      topology!.cells.set(first, cell);
      assert.deepEqual(store.getState().puzzle.answer, createEmptyElements());
      const current = view(), items = current.mapping.answer('line').items;
      assert(writeAnswers(store, current, new Map([[target(current, 'shade', first), 1],
        [items[0], 1], [items[1], 2], [items[2], 3], [items[4], 0]])));
      const actual = check();
      assert.deepEqual(actual.state, { shade: [1, null, null, null], line: [1, 2, 3, null, 0] });
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), actual);
      const lines = Object.values(store.getState().puzzle.answer.lines);
      assert.deepEqual(lines.map(l => l.ruleColor), ['red', 'green', 'blue', undefined]);
      for (const [index, change] of [
        [0, { ruleColor: undefined }], [1, { ruleColor: 'yellow' }], [2, { toType: 'vertex' }], [2, { to: 'missing' }],
        [1, { to: last }], [3, { ruleColor: 'red' }], [2, { directed: 'midpoint', arrowDirection: 'forward' }],
      ] as const) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.lines[lines[index].id], change);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      store.getState().setActiveLayer('problem');
      const edit = view();
      assert(writeClue(store, edit, 'cells', edit.mapping.problem.cells.items[0], 'right:0'));
      assert.deepEqual(check().state, { shade: [0, null, null, null], line: [0, 0, 3, null, 0] });
      const stale = view(), printed = Object.values(store.getState().puzzle.problem.symbols)[0].ruleClue!;
      printed.value = 'down:1';
      assert(!writeClue(store, stale, 'cells', stale.mapping.problem.cells.items[0], null));
      printed.value = 'right:0';
      store.getState().undo();
      assert.deepEqual(check(), actual);
      return actual;
    }
    const source = JSON.stringify(opaque);
    const renamed = source.replaceAll('"a|b"', '" 蜂 / 端 "');
    const base = exercise(source, 'a|b', 'a');
    assert.deepEqual(exercise(renamed, ' 蜂 / 端 ', 'a'), base);
    assert.deepEqual(exercise(renamed.replaceAll('"a"', '"a|b"'), ' 蜂 / 端 ', 'a|b'), base);
  });

  it('excludes padded hexes, checks polygon tips and moves by exactly one visible row', () => {
    const { store, view } = open('hex-loop');
    store.getState().newPuzzle({ gridType: 'square', rows: 5, cols: 5 });
    const v = view(), grid = sites(v, 'cells', true);
    assert.equal(grid.length, 19);
    const first = grid[0];
    assert.equal(first.slot, 2);
    const [x, y] = first.point;
    assert.equal(hit(grid, [x - 20, y - 20]), undefined);
    assert.equal(hit(grid, [x, y - 26]), first);
    assert.equal(hit(grid, [x, y - 29]), undefined);
    assert.equal(hit(grid, [x + 23, y + 4]), first);
    assert.equal(hit(grid, [x + 25, y + 4])?.slot, 3);
    assert.equal(neighbor(grid, first, 'ArrowDown')?.slot, 7);
    assert.equal(neighbor(grid, grid.find(s => s.slot === 7)!, 'ArrowUp'), first);
    assert.equal(neighbor(grid, first, 'ArrowRight')?.slot, 3);
    assert.equal(neighbor(grid, { ...first }, 'ArrowRight'), undefined);
    const { api, spec, board } = v;
    assert.throws(() => initialLayers({ ...api, center: () => [0, 0] }, spec, board));
    const options = api.genreOptions(spec.genre, board);
    assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, rowShift: () => 0 }) }, spec, board));
  });

  it('changes the brick layout and clears only dropped marks in the same undo step', () => {
    const { store, view, check } = open('tawamurenga');
    store.getState().setActiveLayer('problem');
    assert(setInputFields(store, view(), { brickLayout: 1 }));
    const edit = view(), { cells } = edit.mapping.problem;
    assert(writeClues(store, edit, 'cells', new Map<typeof cells.items[number], string | number>([[cells.items[0], 2], [cells.items[1], 'question']])));
    store.getState().setActiveLayer('answer');
    const v = view(), answers = v.mapping.answer('shade').items;
    assert(writeAnswers(store, v, new Map([[answers[2], 1], [answers[3], 0]])));
    const initial = check();
    store.getState().setActiveLayer('problem');
    assert(setInputFields(store, view(), { brickLayout: 3 }));
    const cropped = check();
    assert.deepEqual(cropped.puzzle.cells, [2, null, null, null]);
    assert.deepEqual(cropped.state, initial.state);
    assert.deepEqual(sites(view(), 'cells', false).map(s => s.slot), [0, 2, 3]);
    assert(setInputFields(store, view(), { brickLayout: 0 }));
    assert.deepEqual(sites(view(), 'cells', false).map(s => s.slot), [0, 1, 2]);
    assert.equal(Object.keys(store.getState().puzzle.answer.surfaces).length, 1);
    store.getState().undo();
    assert.deepEqual(check(), cropped);
    store.getState().undo();
    assert.deepEqual(check(), initial);
    store.getState().redo();
    assert.deepEqual(check(), cropped);
  });

  it('retains the exact vertex segments when a new mark changes their slots', () => {
    function exercise(file: string, first: string, last: string) {
      const { session, store, view, check } = open('kouchoku', file);
      function stamp(id: string, value: 'dot' | 'A' | null) {
        store.getState().setActiveLayer('problem');
        const v = view(), points = v.mapping.problem.vertexClues;
        const at = points.index.vertex.get(id);
        assert(at !== undefined && writeClue(store, v, 'vertexClues', points.items[at], value));
        store.getState().setActiveLayer('answer');
      }
      assert.equal(view().mapping.answer('vertexLine').items.length, 0);
      stamp('c', 'A');
      stamp('b|c', 'dot');
      stamp(last, 'dot');
      const v = view();
      const [a, b, c] = v.mapping.answer('vertexLine').items;
      assert.deepEqual([a, b, c].map(t => [t.kind, t.id, t.peer]), [
        ['vertex', 'c', 'b|c'], ['vertex', 'c', last], ['vertex', 'b|c', last],
      ]);
      assert(writeAnswers(store, v, new Map([[a, 0], [b, 1], [c, 1]])));
      stamp(first, 'A');
      assert.deepEqual(check().state, { vertexLine: [null, null, null, 0, 1, 1] });
      const next = view(), link = next.mapping.answer('vertexLine').items[2];
      const { cells, outside, vertexClues } = next.mapping.problem;
      assert.deepEqual([link.id, link.peer], [first, last]);
      const prior = check();
      for (const wrong of [cells.items[cells.index.cell.get(first)!], outside.items[outside.index.edge.get(first)!],
        vertexClues.items[vertexClues.index.vertex.get(first)!], { ...link }, a, view().mapping.answer('vertexLine').items[2]]) {
        assert(!writeAnswers(store, next, new Map([[link, 1], [wrong, 0]])));
        assert.deepEqual(check(), prior);
      }
      assert(!writeAnswers(store, v, new Map([[a, 1]])));
      assert(writeAnswers(store, next, new Map([[link, 1]])));
      const updated = check();
      assert.deepEqual(updated.state, { vertexLine: [null, null, 1, 0, 1, 1] });
      const lines = Object.values(store.getState().puzzle.answer.lines);
      assert(lines.every(l => l.fromType === 'vertex' && l.toType === 'vertex' && l.lineTarget === 'edge' && !l.edgeId));
      const added = lines.find(l => l.from === first && l.to === last)!;
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), updated);
      for (const change of [{ fromType: 'cell' }, { toType: 'cell' }, { to: first }, { to: 'vertex-1-1' },
        { to: 'A' }, { from: 'c' }, { edgeId: first }, { lineTarget: 'cell' }, { ruleColor: 'red' }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.lines[added.id], change);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      stamp('c', null);
      assert.deepEqual(check().state, { vertexLine: [null, 1, 1] });
      store.getState().undo();
      assert.deepEqual(check(), updated);
      store.getState().redo();
      stamp(last, null);
      assert.deepEqual(check().state, { vertexLine: [null] });
      return updated;
    }
    const source = JSON.stringify(opaque);
    const renamed = source.replaceAll('"a|b"', '" 線 / κ "');
    const base = exercise(source, 'a|b', 'a');
    assert.deepEqual(exercise(renamed, ' 線 / κ ', 'a'), base);
    assert.deepEqual(exercise(renamed.replaceAll('"a"', '"a|b"'), ' 線 / κ ', 'a|b'), base);
  });

  it('invalidates a long segment on a stale mode, in-place clue edit, missing or duplicate vertex', () => {
    const { store, view } = open('unparalleled');
    store.getState().setActiveLayer('problem');
    const edit = view(), points = edit.mapping.problem.vertexClues;
    assert(writeClues(store, edit, 'vertexClues', new Map([0, 2, 4].map(i => [points.items[i], 'dot']))));
    store.getState().setActiveLayer('answer');
    const v = view(), [left, right] = v.mapping.answer('vertexLine').items;
    const draw = () => writeAnswers(store, v, new Map([[left, 1], [right, 0]]));
    store.setState({ useTopology: false });
    assert(!draw());
    store.setState({ useTopology: true });
    const vertices = store.getState().topology!.vertices;
    const endpoint = vertices.get(right.peer!)!;
    vertices.set('duplicate', { ...endpoint, id: 'duplicate' });
    assert.throws(view);
    assert(!draw());
    vertices.delete('duplicate');
    vertices.delete(endpoint.id);
    assert.throws(view);
    assert(!draw());
    vertices.set(endpoint.id, endpoint);
    assert.deepEqual(view().board, v.board);
    const marks = store.getState().puzzle.problem.symbols;
    const mark = Object.values(marks).find(m => m.cellId === left.id)!;
    delete marks[mark.id];
    assert(!draw());
    assert.deepEqual(store.getState().puzzle.answer, createEmptyElements());
  });

  it('keeps a square centered on the correct kind of point and rejects misordered vertex segments', () => {
    const { store, view, check } = open('taj-mahal');
    store.getState().setActiveLayer('problem');
    const edit = view();
    assert(writeClue(store, edit, 'cells', edit.mapping.problem.cells.items[0], 0));
    const v = view(), { board, api, spec, mapping } = v;
    const { pairs } = mapping.segments!;
    assert.deepEqual(pairs, [[0, 1], [0, 3], [1, 4], [3, 4]]);
    const art = pointLines(v, api.fresh(board.genre, board.h, board.w), { vertexLine: [1, 0, null, null] },
      { levels: { vertexLine: [1, 2, 0, 0] } });
    assert(art.includes('class="trail"') && art.includes('class="kit-point-cross trial trial2"'));
    const options = api.genreOptions(spec.genre, board);
    for (const bad of [{ vertexPairs: () => pairs.slice().reverse() }, { vertexRun: undefined },
      { vertexMesh: () => ({ pairs }) }, { lineJunctions: false }, { lineClass: () => 1 }])
      assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, ...bad }) }, spec, board));
    // A second center on a corner of this square invalidates its edges.
    store.getState().setActiveLayer('answer');
    const answer = view();
    assert(writeAnswers(store, answer, new Map([[answer.mapping.answer('vertexLine').items[0], 1]])));
    const prior = check();
    store.getState().setActiveLayer('problem');
    const next = view();
    assert(writeClue(store, next, 'vertexClues', next.mapping.problem.vertexClues.items[0], 'circle'));
    assert.equal(view().mapping.segments!.pairs.length, 0);
    assert.deepEqual(check().state, { vertexLine: [] });
    assert(!Object.keys(store.getState().puzzle.answer.lines).length);
    store.getState().undo();
    assert.deepEqual(check(), prior);
  });

  it('protects segment frames and gaps when cells become holes and rejects moved mesh points', () => {
    for (const genre of ['unrectangles', 'untangram']) {
      const { store, view, check } = open(genre);
      const v = view(), { board, spec, api, mapping } = v;
      const { pairs, fixed } = mapping.segments!;
      const { items } = mapping.answer('vertexLine');
      assert.equal(fixed.filter(n => n === 1).length, 8);
      const edge = pairs.findIndex(([a, b]) => a === 1 && b === 4);
      const frame = pairs.findIndex(([a, b]) => a === 0 && b === 1);
      const cut = pairs.findIndex(([a, b]) => a === 0 && b === 5);
      assert(edge >= 0 && frame >= 0 && cut >= 0 && !pairs.some(([a, b]) => a === 0 && b === 8));
      for (const n of [0, 1, null]) assert(!writeAnswers(store, v, new Map([[items[frame], n]])));
      for (const vertexLine of [fixed.with(frame, 0), fixed.with(frame, null), fixed.with(cut, 1)])
        assert.throws(() => initialLayers({ ...api, initial: () => ({ vertexLine }) }, spec, board));
      assert(writeAnswers(store, v, new Map([[items[edge], 0], [items[cut], 1]])));
      const prior = check();
      assert.deepEqual(prior.state, { vertexLine: fixed.with(edge, 0).with(cut, 1) });
      if (genre === 'untangram') {
        const options = api.genreOptions(genre, board);
        const positions = mapping.points.flat().map((_, i) => api.center(board, i, true));
        for (const extra of [{ points: positions.slice().reverse() }, { pairs: pairs.slice().reverse() }, { endpointsOnly: false }])
          assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options,
            vertexMesh: () => ({ pairs, points: positions, endpointsOnly: true, ...extra }) }) }, spec, board));
        continue;
      }
      store.getState().setActiveLayer('problem');
      const current = view();
      assert(writeClue(store, current, 'cells', current.mapping.problem.cells.items[0], 'unused'));
      assert.equal(view().mapping.segments!.fixed[edge], 1);
      assert.equal(view().mapping.segments!.fixed[frame], 0);
      assert.equal(Object.keys(store.getState().puzzle.answer.lines).length, 1);
      store.getState().setActiveLayer('answer');
      const changed = view();
      for (const n of [0, 1, null])
        assert(!writeAnswers(store, changed, new Map([[changed.mapping.answer('vertexLine').items[frame], n]])));
      store.getState().undo();
      assert.deepEqual(check(), prior);
    }
  });

  it('rejects a knight projection using the cell dimensions or bypassing the vertex grid', () => {
    const { board, mapping, api, spec } = open('oddstitch').view();
    const options = api.genreOptions(spec.genre, board);
    const pairs = mapping.segments!.pairs;
    assert.equal(pairs.length, 8);
    for (const vertexPairs of [() => pairs, (_: unknown, helpers: { knightEdges(p: object): unknown }) => helpers.knightEdges(board)])
      assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, vertexPairs }) }, spec, board));
  });

  it('reindexes point connections after adding a clue and removes only strokes touching a deleted dot', () => {
    function exercise(file: string, first: string, last: string) {
      const { session, store, view, check } = open('dot-square', file);
      function dot(id: string, value: 'dot' | null) {
        store.getState().setActiveLayer('problem');
        const v = view(), { cells } = v.mapping.problem;
        assert(writeClue(store, v, 'cells', cells.items[cells.index.cell.get(id)!], value));
        store.getState().setActiveLayer('answer');
      }
      assert.equal(view().mapping.answer('line').items.length, 0);
      for (const id of ['cell-0-0', 'A', last]) dot(id, 'dot');
      const v = view(), [ac, ab, cb] = v.mapping.answer('line').items;
      assert.deepEqual([ac, ab, cb].map(t => [t.id, t.peer]),
        [['cell-0-0', 'A'], ['cell-0-0', last], ['A', last]]);
      const { cells, outside, vertexClues } = v.mapping.problem;
      assert(cells.index.cell.has(first) && outside.index.edge.has(first) && vertexClues.index.vertex.has(first));
      const empty = check();
      for (const other of [cells.items[1], outside.items[0], vertexClues.items[0], { ...ab },
        view().mapping.answer('line').items[1]]) {
        assert(!writeAnswers(store, v, new Map([[ac, 1], [other, 0]])));
        assert.deepEqual(check(), empty);
      }
      assert(writeAnswers(store, v, new Map([[ac, 1], [ab, 0], [cb, 1]])));
      const initial = check();
      assert.deepEqual(initial.state, { line: [1, 0, 1] });
      dot(first, 'dot');
      const expanded = check();
      assert.deepEqual(expanded.state, { line: [null, null, null, 1, 0, 1] });
      assert(!writeAnswers(store, v, new Map([[ab, 1]])));
      const next = view(), links = next.mapping.answer('line');
      assert(writeAnswers(store, next, new Map([[links.items[2], 1]])));
      const marked = check();
      assert.deepEqual(marked.state, { line: [null, null, 1, 1, 0, 1] });
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), marked);
      const lines = Object.values(store.getState().puzzle.answer.lines);
      assert(lines.every(l => l.lineTarget === 'cell' && l.edgeId === undefined));
      const added = lines.find(l => l.from === first && l.to === last)!;
      for (const changes of [{ fromType: 'vertex' }, { toType: 'edge' }, { to: 'absent' }, { to: first },
        { edgeId: first }, { from: 'cell-0-0' }, { ruleColor: 'red' }, { arrowDirection: 'forward' }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.lines[added.id], changes);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      dot('A', null);
      assert.deepEqual(check().state, { line: [null, 1, 0] });
      assert.equal(Object.keys(store.getState().puzzle.answer.lines).length, 2);
      store.getState().undo();
      assert.deepEqual(check(), marked);
      store.getState().redo();
      assert.deepEqual(check().state, { line: [null, 1, 0] });
      dot('cell-0-0', null);
      dot(first, null);
      assert.deepEqual(check().state, { line: [] });
      assert.equal(Object.keys(store.getState().puzzle.answer.lines).length, 0);
      return marked;
    }
    const source = JSON.stringify(opaque);
    const renamed = source.replaceAll('"a|b"', '"〇 / next | A"');
    const base = exercise(source, 'a|b', 'a');
    assert.deepEqual(exercise(renamed, '〇 / next | A', 'a'), base);
    assert.deepEqual(exercise(renamed.replaceAll('"a"', '"a|b"'), '〇 / next | A', 'a|b'), base);
  });

  it('rejects point connections after a scope change, missing or duplicate endpoint, or edited clue', () => {
    const { store, view } = open('dot-triangle');
    store.getState().setActiveLayer('problem');
    const edit = view();
    const { cells } = edit.mapping.problem;
    assert(writeClues(store, edit, 'cells', new Map(cells.items.map(t => [t, 'dot']))));
    store.getState().setActiveLayer('answer');
    const v = view(), at = v.mapping.answer('line').items[2], marks = new Map([[at, 1]]);
    store.setState({ useTopology: false });
    assert(!writeAnswers(store, v, marks));
    store.setState({ useTopology: true });
    const topology = store.getState().topology!;
    const cell = topology.cells.get(at.id)!;
    topology.cells.set('duplicate', { ...cell, id: 'duplicate' });
    assert.throws(view);
    assert(!writeAnswers(store, v, marks));
    topology.cells.delete('duplicate');
    topology.cells.delete(at.id);
    assert.throws(view);
    assert(!writeAnswers(store, v, marks));
    topology.cells.set(at.id, cell);
    assert.deepEqual(view().board, v.board);
    const problem = store.getState().puzzle.problem;
    const clue = Object.values(problem.symbols).find(c => c.cellId === at.id)!;
    delete problem.symbols[clue.id];
    assert(!writeAnswers(store, v, marks));
    assert.deepEqual(store.getState().puzzle.answer, createEmptyElements());
  });

  it('keeps point connections visible when hiding the puzzle and validates the installed endpoint vocabulary', () => {
    const { view, store } = open('dot-square');
    store.getState().setActiveLayer('problem');
    const edit = view(), cells = edit.mapping.problem.cells.items;
    assert(writeClues(store, edit, 'cells', new Map(cells.slice(0, 3).map(t => [t, 'dot']))));
    const v = view(), { api, board, spec } = v;
    const art = pointLines(v, api.fresh(board.genre, board.h, board.w), { line: [1, 0, null] },
      { levels: { line: [1, 2, 0] } });
    assert(art.includes('class="trail"') && art.includes('class="kit-point-cross trial trial2"'));
    assert(!art.includes('class="mesh-dot"'));
    assert(art.includes('mask="url(#point-clear)"'));
    const full = pointLines(v, board, { line: [1, 0, 1] });
    assert(!full.includes('class="kit-point-cross"') && full.includes('class="trail"'));
    const options = api.genreOptions(spec.genre, board);
    for (const bad of [{ pairEndpoint: () => true }, { pairEndpoint: undefined }, { linePairs: [] },
      { answerMarks: undefined }, { lineClass: () => 'invalid' }]) {
      assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, ...bad }) }, spec, board));
    }
    for (const line of [[0, null, null], [null], [null, null, null, null]]) {
      assert.throws(() => initialLayers({ ...api, initial: () => ({ line }) }, spec, board));
    }
  });

  it('locks the incident point connections of an unused cell and undoes the change atomically', () => {
    const { view, store, check } = open('tectonic-squares');
    const v = view(), targets = v.mapping.answer('line').items;
    assert(writeAnswers(store, v, new Map([[targets[0], 0], [targets[2], 1], [targets[4], 1]])));
    const before = check();
    store.getState().setActiveLayer('problem');
    const edit = view();
    assert(writeClue(store, edit, 'cells', edit.mapping.problem.cells.items[0], 'unused'));
    store.getState().setActiveLayer('answer');
    const locked = view();
    assert.deepEqual(locked.answer.values.line, [null, null, null, null, 1, null]);
    assert.deepEqual(locked.answer.state.line, [0, 0, 0, null, 1, null]);
    assert(!writeAnswers(store, locked, new Map([[locked.mapping.answer('line').items[0], 1]])));
    assert(!pointLines(locked, locked.board, locked.answer.values).includes('kit-point-cross'));
    store.getState().undo();
    assert.deepEqual(check(), before);
  });

  it('keeps Dream Sequence shade targets separate from the clue and its point connections', () => {
    const { store, view, check, target } = open('dream-sequence');
    store.getState().setActiveLayer('problem');
    const edit = view(), cells = edit.mapping.problem.cells.items;
    assert(writeClues(store, edit, 'cells', new Map(cells.slice(1).map(t => [t, 'dot']))));
    store.getState().setActiveLayer('answer');
    const v = view(), shade = target(v, 'shade', 'cell-0-0');
    assert(!writeAnswers(store, v, new Map([[v.mapping.problem.cells.items[1], 1]])));
    assert(!writeAnswers(store, v, new Map([[target(v, 'shade', 'a|b'), 1]])));
    assert(writeAnswers(store, v, new Map([[shade, 1], [v.mapping.answer('line').items[0], 0]])));
    const before = check();
    assert.deepEqual(before.state, { shade: [0, 1, null, null], line: [0, null, null] });
    store.getState().setActiveLayer('problem');
    const change = view();
    assert(writeClue(store, change, 'cells', change.mapping.problem.cells.items[1], null));
    assert.deepEqual(check().state, { shade: [0, 0, null, null], line: [null] });
    store.getState().undo();
    assert.deepEqual(check(), before);
  });

  it('keeps crossing cell moves distinct from each other and from edges or pins with the same IDs', () => {
    function cross(file: string, first: string, last: string) {
      const { session, store, view, check } = open('mountain-climber', file);
      const v = view(), links = v.mapping.answer('line');
      const { cells, vertexClues, outside } = v.mapping.problem;
      const a = links.items.find(t => t.id === first && t.peer === last)!;
      const b = links.items.find(t => t.id === 'cell-0-0' && t.peer === 'A')!;
      assert(a && b);
      const empty = check();
      for (const wrong of [cells.items[cells.index.cell.get(first)!], vertexClues.items[vertexClues.index.vertex.get(first)!],
        outside.items[outside.index.edge.get(first)!], { ...a }, view().mapping.answer('line').items[0]]) {
        assert(!writeAnswers(store, v, new Map([[wrong, 1]])));
        assert.deepEqual(check(), empty);
      }
      assert(!writeAnswers(store, v, new Map([[a, 1], [b, 3]])));
      assert(writeAnswers(store, v, new Map([[a, 2], [b, 0]])));
      assert(!writeAnswers(store, v, new Map([[a, 0]])));
      const lines = Object.values(store.getState().puzzle.answer.lines);
      assert.equal(lines.length, 2);
      assert(lines.every(l => l.lineTarget === 'cell' && l.edgeId === undefined));
      const upper = lines.find(l => l.from === first && l.to === last)!;
      assert.equal(upper.ruleColor, 'green');
      const other = lines.find(l => l.from === 'cell-0-0' && l.to === 'A')!;
      assert.equal(other.ruleExcluded, true);
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), check());
      for (const changes of [{ fromType: 'vertex' }, { toType: 'vertex' }, { edgeId: first }, { to: first },
        { lineTarget: 'edge' }, { from: 'cell-1-1' }, { ruleColor: 'blue' }, { directed: 'midpoint' },
        { ruleExcluded: true }, { from: 'A', to: 'cell-0-0' }, { isFree: true }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.lines[upper.id], changes);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      const { state } = check();
      assert('line' in state);
      store.getState().undo();
      assert.deepEqual(check(), empty);
      return state.line;
    }
    const source = JSON.stringify(opaque);
    const renamed = source.replaceAll('"a|b"', '"眠 / | κ"');
    const state = cross(source, 'a|b', 'a');
    assert.deepEqual(state, [null, null, 2, 0, null, null]);
    assert.deepEqual(cross(renamed, '眠 / | κ', 'a'), state);
    // The old top-left ID now belongs to the bottom-right cell.
    assert.deepEqual(cross(renamed.replaceAll('"a"', '"a|b"'), '眠 / | κ', 'a|b'), state);
  });

  it('uses live vertex pairs for two crossing diagonals even when a cell and frame have the same ID', () => {
    function cross(file: string, first: string, last: string) {
      const { session, store, view, check } = open('roost', file);
      const v = view(), { cells, vertexClues, outside } = v.mapping.problem;
      const { items } = v.mapping.answer('vertexLine');
      assert.equal(items.length, 20);
      const [a, b] = items.slice(12);
      assert.deepEqual([a.kind, a.id, a.peer, b.id, b.peer], ['vertex', first, last, 'c', 'b|c']);
      const empty = check();
      for (const bad of [cells.items[cells.index.cell.get(first)!], vertexClues.items[vertexClues.index.vertex.get(first)!],
        outside.items[outside.index.edge.get(first)!], { ...a }, view().mapping.answer('vertexLine').items[12]]) {
        assert(!writeAnswers(store, v, new Map([[bad, 1]])));
        assert.deepEqual(check(), empty);
      }
      assert(!writeAnswers(store, v, new Map([[a, 1], [b, 2]])));
      assert(writeAnswers(store, v, new Map([[a, 1], [b, 0]])));
      const lines = Object.values(store.getState().puzzle.answer.lines);
      assert.equal(lines.length, 2);
      assert(lines.every(l => l.fromType === 'vertex' && l.toType === 'vertex' && l.lineTarget === 'edge' && l.edgeId === undefined));
      const stroke = lines.find(l => l.from === first && l.to === last)!;
      assert.equal(stroke.ruleExcluded, undefined);
      assert.equal(lines.find(l => l.from === 'c' && l.to === 'b|c')!.ruleExcluded, true);
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), check());
      const { state } = check();
      assert('vertexLine' in state);
      for (const changes of [{ fromType: 'cell' }, { toType: 'cell' }, { lineTarget: 'cell' }, { edgeId: first },
        { to: 'missing' }, { to: 'v/8' }, { to: first }, { from: 'b|c', to: 'c' }, { ruleColor: 'red' }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.lines[stroke.id], changes);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      store.getState().undo();
      assert.deepEqual(check(), empty);
      return state.vertexLine;
    }
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '"角 / κ"');
    const state = cross(original, 'a|b', 'a');
    assert.deepEqual(state, [...Array(12).fill(null), 1, 0, ...Array(6).fill(null)]);
    assert.deepEqual(cross(renamed, '角 / κ', 'a'), state);
    assert.deepEqual(cross(renamed.replaceAll('"a"', '"a|b"'), '角 / κ', 'a|b'), state);
  });

  it('invalidates a stroke on an ambiguous, deleted or out-of-scope endpoint', () => {
    const { view, store } = open('roost');
    const v = view(), link = v.mapping.answer('vertexLine').items[12];
    const draw = () => writeAnswers(store, v, new Map([[link, 1]]));
    store.setState({ useTopology: false });
    assert(!draw());
    store.setState({ useTopology: true });
    const vertices = store.getState().topology!.vertices;
    const endpoint = vertices.get(link.peer!)!;
    vertices.set('duplicate', { ...endpoint, id: 'duplicate' });
    assert.throws(view);
    assert(!draw());
    vertices.delete('duplicate');
    vertices.delete(link.peer!);
    assert.throws(view);
    assert(!draw());
  });

  it('locks only actual frame segments and rejects misplaced, dropped or false givens', () => {
    const { view, store, check } = open('shape-grid');
    const v = view(), { spec, api, board, mapping } = v;
    const { items } = mapping.answer('vertexLine');
    const fixed = [1, 1, null, null, 1, 1, 1, null, 1, 1, null, 1, ...Array(8).fill(null)];
    assert.deepEqual(v.answer.layers[0].fixed, fixed);
    for (const [i, value] of fixed.entries()) if (value === 1)
      for (const n of [0, 1]) assert(!writeAnswers(store, v, new Map([[items[i], n]])));
    for (const vertexLine of [fixed.with(0, 0), fixed.with(0, null), fixed.with(2, 1), fixed.with(12, 1)])
      assert.throws(() => checkedLayers(spec, { ...api, initial: () => ({ vertexLine }) }, board, mapping));
    assert(writeAnswers(store, v, new Map([[items[2], 1], [items[15], 0]])));
    assert.deepEqual(check().state, { vertexLine: fixed.with(2, 1).with(15, 0) });
    assert.equal(Object.keys(store.getState().puzzle.answer.lines).length, 2);
  });

  it('keeps both diagonal crosses off the center clue and preserves the trial colors', () => {
    const { view, store } = open('barbed-wire');
    store.getState().setActiveLayer('problem');
    const before = view();
    assert(writeClue(store, before, 'cells', before.mapping.problem.cells.items[0], 'A'));
    const v = view(), { board, api } = v;
    const vertexLine = Array(20).fill(null);
    vertexLine[12] = vertexLine[13] = 0;
    const levels = Array(20).fill(0);
    levels[12] = 1;
    levels[13] = 2;
    const art = diagonalVertices(v, board, { vertexLine }, { levels: { vertexLine: levels } });
    assert(!art.includes('class="edge-cross"'));
    assert(art.includes('class="kit-vertex-cross trial"'));
    assert(art.includes('class="kit-vertex-cross trial trial2"'));
    const [x, y] = api.center(board, 0);
    const offsets = [...art.matchAll(/<path d="M([\d.]+) ([\d.]+)l5\.2 5\.2m0/g)];
    assert.equal(offsets.length, 4);
    assert(offsets.every(([, a, b]) => Math.hypot(Number(a) + 2.6 - x, Number(b) + 2.6 - y) > 15));
  });

  it('keeps letters on the advertised clue field and combines a diagonal park with a station', () => {
    const { view, store } = open('barbed-wire');
    store.getState().setActiveLayer('problem');
    for (const [tool, field] of [['letter', 'cells'], ['vertex-letter', 'vertexClues'],
      ['edge-letter', 'edgeClues'], ['outside-letter', 'outside']] as const) {
      const v = view(), at = v.mapping.problem[field].items[0];
      const letter = clueValue(v, { tool, values: ['b'], direction: 'up', wall: 'wall' }, null);
      assert.equal(letter, 'B');
      assert(writeClue(store, v, field, at, letter));
      assert.equal(view().board[field]![0], 'B');
    }
    const metro = open('subway').view();
    const toggle = (old: string) => clueValue(metro, { tool: 'station', direction: 'up', wall: 'wall', values: [] }, old);
    assert.equal(toggle('park-sw'), 'park-sw@station');
    assert.equal(toggle('park-sw@station'), 'park-sw');
  });

  it('uses endpoint order on directed moves and rejects duplicate or absent arrow metadata', () => {
    const { view, store, check } = open('perplexing-path');
    const v = view(), { items } = v.mapping.answer('line');
    assert(writeAnswers(store, v, new Map([[items[2], 2], [items[3], 1]])));
    const { state } = check();
    assert('line' in state);
    assert.deepEqual(state.line, [null, null, 2, 1, null, null]);
    const answer = structuredClone(store.getState().puzzle.answer);
    const [line] = Object.values(answer.lines);
    [line.from, line.to] = [line.to, line.from];
    assert.deepEqual(readAnswer(v.layout, answer, 'check').state.line, [null, null, 1, 1, null, null]);
    line.arrowDirection = 'forward';
    assert.deepEqual(readAnswer(v.layout, answer, 'check').state, state);
    line.arrowDirection = undefined;
    assert.throws(() => readAnswer(v.layout, answer, 'check'));
  });

  it('discards pending moves after a mode switch, missing endpoint or ambiguous cell', () => {
    const { view, store } = open('ice-dance-pair');
    const v = view(), link = v.mapping.answer('line').items[2];
    const draw = () => writeAnswers(store, v, new Map([[link, 1]]));
    store.setState({ useTopology: false });
    assert(!draw());
    store.setState({ useTopology: true });
    const { cells } = store.getState().topology!;
    const cell = cells.get(link.peer!)!;
    cells.set('duplicate', { ...cell, id: 'duplicate' });
    assert.throws(view);
    assert(!draw());
    cells.delete('duplicate');
    cells.delete(link.peer!);
    assert.throws(view);
    assert(!draw());
  });

  it('rebuilds the move correspondence when a cell ID changes position and order', () => {
    function mark(file: string, id: string) {
      const { view, store, check } = open('ice-dance-pair', file);
      const v = view();
      const link = v.mapping.answer('line').items.find(t => t.id === id && t.peer === 'A' || t.peer === id && t.id === 'A');
      assert(link && writeAnswers(store, v, new Map([[link, 1]])));
      const { state } = check();
      assert('line' in state);
      return state.line;
    }
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '"other / κ"');
    const moved = renamed.replaceAll('"a"', '"a|b"');
    assert.deepEqual(mark(original, 'a|b'), [null, 1, null, null, null, null]);
    assert.deepEqual(mark(renamed, 'other / κ'), mark(original, 'a|b'));
    assert.deepEqual(mark(moved, 'a|b'), [null, null, null, null, null, 1]);
  });

  it('clears just the moves affected by a rock and restores them in the same undo operation', () => {
    const { view, store, check } = open('mountain-climber');
    const v = view(), links = v.mapping.answer('line');
    assert(writeAnswers(store, v, new Map([[links.items[2], 2], [links.items[3], 1]])));
    const full = check();
    store.getState().setActiveLayer('problem');
    const edit = view();
    assert(writeClue(store, edit, 'cells', edit.mapping.problem.cells.items[0], 'boulder'));
    const changed = view().answer.layers[0];
    assert.equal(changed.fixed[2], 0);
    assert.equal(changed.values[2], null);
    assert.equal(changed.values[3], 1);
    store.getState().setActiveLayer('answer');
    const next = view();
    assert(!writeAnswers(store, next, new Map([[next.mapping.answer('line').items[2], 0]])));
    store.getState().undo();
    assert.deepEqual(check(), full);
  });

  it('requires the right move geometry, drawing options and palette for the installed rule', () => {
    for (const genre of ['perplexing-path', 'mountain-climber', 'ice-dance-pair']) {
      const { api, spec, board } = open(genre).view();
      const options = api.genreOptions(genre, board);
      const { genre: id, ...raw } = board;
      assert.equal(id, genre);
      assert.throws(() => acceptedBoard({ ...api, profile: () => ({ topology: 'knight' }) }, spec, raw));
      for (const line of [Array(4).fill(null), Array(7).fill(null), [3, null, null, null, null, null]])
        assert.throws(() => initialLayers({ ...api, initial: () => ({ line }) }, spec, board));
      const choices = initialLayers(api, spec, board)[0].choices;
      if (choices) for (const wrong of [choices.slice(1), [...choices].reverse(), choices.map(() => choices[0])])
        assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, tools: { line: wrong } }) }, spec, board));
      if (spec.lineMode) assert.throws(() => initialLayers({ ...api, genreOptions: () =>
        ({ ...options, lineClass: undefined, answerMarks: undefined }) }, spec, board));
    }
  });

  it('keeps a pin, room corner and cell with the same key independent after moving or renaming a vertex', () => {
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '"pin / 角"');
    const moved = renamed.replaceAll('"a"', '"a|b"');
    function pin(file: string, id: string) {
      const { session, store, view, check } = open('heyapin', file);
      const v = view(), table = v.mapping.answer('vertexMark');
      const at = table.items[table.index.vertex.get(id)!];
      const { vertexClues, cells } = v.mapping.problem;
      const empty = check();
      for (const bad of [vertexClues.items[vertexClues.index.vertex.get(id)!], cells.items[cells.index.cell.get(id)!],
        { ...at }, view().mapping.answer('vertexMark').items[table.index.vertex.get(id)!]]) {
        assert(!writeAnswers(store, v, new Map([[bad, 1]])));
        assert.deepEqual(check(), empty);
      }
      assert(!writeAnswers(store, v, new Map([[at, 2]])));
      assert(writeAnswers(store, v, new Map([[at, 1]])));
      const entry = Object.values(store.getState().puzzle.answer.symbols)[0];
      assert.equal(entry.cellId, id);
      assert.equal(entry.pointType, 'vertex');
      const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), check());
      for (const changes of [{ pointType: 'cell' }, { cellId: 'missing' }, { symbolType: 'rule-exit' },
        { objectKey: 'border' }, { rotation: 90 }]) {
        const bad = structuredClone(saved);
        Object.assign(bad.board.state.answer.symbols[entry.id], changes);
        assert.throws(() => readBoardFile(bad, runtime, false));
      }
      const { state } = check();
      assert('vertexMark' in state);
      return state.vertexMark;
    }
    const first = pin(original, 'a|b');
    assert.deepEqual(first, [1, ...Array(8).fill(null)]);
    assert.deepEqual(pin(renamed, 'pin / 角'), first);
    assert.deepEqual(pin(moved, 'a|b'), [...Array(4).fill(null), 1, ...Array(4).fill(null)]);
  });

  it('rejects stale pins when the mode changes or a vertex is duplicated or removed', () => {
    const { store, view } = open('heyapin');
    const v = view(), marks = v.mapping.answer('vertexMark');
    const at = marks.items[marks.index.vertex.get('a|b')!];
    const put = () => writeAnswers(store, v, new Map([[at, 1]]));
    store.setState({ useTopology: false });
    assert(!put());
    store.setState({ useTopology: true });
    const vertices = store.getState().topology!.vertices;
    vertices.set('other', { ...vertices.get(at.id)!, id: 'other' });
    assert.throws(view);
    assert(!put());
    vertices.delete('other');
    vertices.delete(at.id);
    assert.throws(view);
    assert(!put());
  });

  it('scopes three branch colors to live frame segments and rejects malformed endpoints', () => {
    const { session, store, view, check } = open('decoration-tree');
    const v = view(), lines = v.mapping.answer('vertexLine');
    assert.equal(lines.items.length, 12);
    const side = lines.items[lines.index.edge.get('a|b')!];
    const { outside } = v.mapping.problem;
    const other = outside.items[outside.index.edge.get('a|b')!];
    assert(!writeAnswers(store, v, new Map([[other, 1]])));
    assert(!writeAnswers(store, v, new Map([[side, 4]])));
    assert(writeAnswers(store, v, new Map([[side, 3]])));
    const entry = Object.values(store.getState().puzzle.answer.lines)[0];
    assert.equal(entry.ruleColor, 'cyan');
    assert.equal(entry.fromType, 'vertex');
    assert.equal(entry.toType, 'vertex');
    assert.equal(entry.edgeId, 'a|b');
    const { state } = check();
    assert('vertexLine' in state);
    assert.deepEqual(state.vertexLine, [3, ...Array(11).fill(null)]);
    const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
    const { session: copy } = readBoardFile(saved, runtime, false);
    assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), check());
    for (const changes of [{ ruleColor: 'blue' }, { ruleColor: undefined }, { edgeId: 'border / 1' },
      { fromType: 'cell' }, { to: 'a' }, { from: 'missing' }]) {
      const bad = structuredClone(saved);
      Object.assign(bad.board.state.answer.lines[entry.id], changes);
      assert.throws(() => readBoardFile(bad, runtime, false));
    }
  });

  it('requires installed vertex palettes, fixed positions and the matching segment geometry', () => {
    for (const genre of ['heyapin', 'decoration-tree', 'diamond-chain', 'mejilink']) {
      const { api, board, spec } = open(genre).view();
      const { genre: id, ...raw } = board;
      const options = api.genreOptions(id, board);
      const layer = spec.layers[0];
      for (const unsupported of [{ vertexMesh: {} }, { vertexRun: true }, { vertexPairs: true }])
        assert.throws(() => acceptedBoard({ ...api, genreOptions: () => ({ ...options, ...unsupported }) }, spec, raw));
      if (id === 'diamond-chain' || id === 'mejilink')
        assert.throws(() => acceptedBoard({ ...api, genreOptions: () => ({ ...options, fixed: {} }) }, spec, raw));
      assert.throws(() => initialLayers({ ...api, initial: () => ({ [layer]: Array(4).fill(null) }) }, spec, board));
      const palette = initialLayers(api, spec, board)[0].choices;
      if (palette) for (const wrong of [palette.slice(1), [...palette].reverse(), palette.map(() => palette[0])])
        assert.throws(() => initialLayers({ ...api, genreOptions: () => ({ ...options, tools: { [layer]: wrong } }) }, spec, board));
    }
  });

  it('binds Wagiri diagonals and vertex clues to distinct targets on the current board', () => {
    const original = JSON.stringify(opaque);
    const renamed = original.replaceAll('"a|b"', '"V / 点"');
    const moved = renamed.replaceAll('"a"', '"a|b"');
    function mark(file: string, id: string) {
      const { session, store, view, target, check } = open('wagiri', file);
      store.getState().setActiveLayer('problem');
      const v = view();
      const vertices = v.mapping.problem.vertexClues;
      const corner = vertices.items[vertices.index.vertex.get(id)!];
      const cells = v.mapping.problem.cells;
      assert(!writeClue(store, v, 'vertexClues', cells.items[cells.index.cell.get(id)!], 0));
      assert(writeClue(store, v, 'vertexClues', corner, 0));
      const next = view();
      store.getState().setActiveLayer('answer');
      const diagonal = target(next, 'shade', id);
      const empty = check();
      for (const invalid of [0, 3, -1]) {
        assert(!writeAnswers(store, next, new Map([[diagonal, invalid]])));
        assert.throws(() => solution(next.layout, { status: 'unique', facts: { shade: [invalid, 2, 1, 1] } }));
      }
      for (const invalid of [corner, { ...diagonal }, target(v, 'shade', id), target(view(), 'shade', id)]) {
        assert(!writeAnswers(store, next, new Map([[invalid, 2]])));
        assert.deepEqual(check(), empty);
      }
      assert(writeAnswers(store, next, new Map([[diagonal, 2]])));
      const answer = check();
      const entry = Object.values(store.getState().puzzle.answer.numbers)[0];
      assert.equal(entry.cellId, id);
      const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
      const { session: copy } = readBoardFile(saved, runtime, false);
      assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), answer);
      saved.board.state.answer.numbers[entry.id].value = '0';
      assert.throws(() => readBoardFile(saved, runtime, false));
      return answer;
    }
    const first = mark(original, 'a|b');
    assert.deepEqual(mark(renamed, 'V / 点'), first);
    assert.deepEqual(first.state.shade, [2, null, null, null]);
    assert.deepEqual(mark(moved, 'a|b').state.shade, [null, null, null, 2]);
  });

  it('rejects diagonal palettes with missing, duplicate or out-of-order choices and fixed empty Wagiri cells', () => {
    for (const [genre, required] of [['wagiri', '12'], ['kin-kon-kan', '120'], ['crossstitch', '1230'], ['slash-pack', '120']]) {
      const { spec, board, api } = open(genre).view();
      const opts = api.genreOptions(genre, board);
      const list = initialLayers(api, spec, board)[0].choices!;
      assert.equal(list.map(([n]) => n).join(''), required);
      for (const shade of [list.slice(1), [...list, list[0]], [list[0], ...list.slice(0, -1)], [...list].reverse()]) {
        const provider = { ...api, genreOptions: () => ({ ...opts, tools: { shade } }) };
        assert.throws(() => initialLayers(provider, spec, board));
      }
      const wrong = { ...api, initial: () => ({ shade: [null, null, null, genre === 'wagiri' ? 0 : 4] }) };
      assert.throws(() => initialLayers(wrong, spec, board));
    }
  });

  it('keeps mirror identifiers case-sensitive and round-trips the installed reflection counts', () => {
    const { view, store, session, check } = open('kin-kon-kan');
    store.getState().setActiveLayer('problem');
    const v = view();
    const value = (...values: string[]) =>
      clueValue(v, { tool: 'outside-mirror-pair', direction: 'up', wall: 'wall', values }, null);
    assert.equal(new Set(mirrorLetters).size, 104);
    for (const letter of mirrorLetters) {
      for (const n of ['', '0', '1', '288']) assert.equal(value(letter, n), letter + ':' + (n || '?'));
    }
    for (const invalid of [['AA', '1'], ['2', '0'], ['A', '289'], ['a', '-1'], ['a', '1.5'], ['A'], ['A', '', '2']])
      assert.equal(value(...invalid), undefined);
    const { outside, vertexClues } = v.mapping.problem;
    const edge = outside.items[outside.index.edge.get('a|b')!];
    const corner = vertexClues.items[vertexClues.index.vertex.get('a|b')!];
    assert(!writeClue(store, v, 'outside', corner, 'A:1'));
    assert(writeClue(store, v, 'outside', edge, '2W:288'));
    const again = view();
    const image = mirrorBoard(again.api, again.board, again.answer.state);
    assert(image.includes('②W') && image.includes('>288<'));
    const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
    const { session: copy } = readBoardFile(saved, runtime, false);
    assert.deepEqual(programRequest(copy.program, copy.store.getState(), 'check'), check());
    assert.deepEqual(again.board.outside, ['2W:288', ...Array(7).fill(null)]);
    const noEditor = { ...v.api, genreOptions: () => ({}) };
    assert.throws(() => acceptedBoard(noEditor, v.spec, { h: 2, w: 2, cells: Array(4).fill(null) }));
  });

  it('rejects a frame vertex and untrusted link placement for Nikuzuke', () => {
    const { view, store } = open('nikuzuke');
    store.getState().setActiveLayer('problem');
    const v = view(), { vertexClues } = v.mapping.problem;
    const corner = vertexClues.items[vertexClues.index.vertex.get('a|b')!];
    assert(!writeClue(store, v, 'vertexClues', corner, 'cross'));
    const noPlacement = { ...v.api, genreOptions: () => ({}) };
    assert.throws(() => acceptedBoard(noPlacement, v.spec, { h: 2, w: 2, cells: Array(4).fill(null) }));
    const center = vertexClues.items.find(t => t.position?.row === 1 && t.position.col === 1)!;
    assert(writeClue(store, v, 'vertexClues', center, 'cross'));
    const crossed = view();
    assert.deepEqual(crossed.board.vertexClues, [null, null, null, null, 'cross', null, null, null, null]);
    const { cells } = crossed.mapping.problem;
    assert(writeClue(store, crossed, 'cells', cells.items[cells.index.cell.get('a|b')!], 2));
    const marked = view();
    const drawing = linkBoard(marked.api, marked.board, marked.answer.values);
    assert(drawing.includes('mask:url(#link-space)'));
    assert(drawing.includes('class="given-link"') && drawing.includes('>2</text>'));
  });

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
