import assert from 'node:assert/strict';
import type { ProgramSession } from '../src/rule-kit/session';
import {
  deleteFigure, setFigures, setInputFields, writeAnswers, writeClue, writeGrowth, type InputView,
} from '../src/rule-kit/shared/actions';
import { zukeiShapes, type Drawing } from '../src/rule-kit/shared/shapes';
import type { Fields } from '../src/rule-kit/shared/profile';

export function verifyFields(store: ProgramSession['store'], view: () => InputView, request: () => unknown) {
  const state = store.getState(), initial = request();
  const fields = view().spec.fields!;
  const change = (fields: Fields) => setInputFields(store, view(), fields);
  const enter = (n: number) => {
    const v = view();
    return writeAnswers(store, v, new Map([[v.answer.layers[0].targets.items[0], n]]));
  };
  const restore = () => {
    const edited = request();
    assert.notDeepEqual(initial, edited);
    state.undo();
    assert.deepEqual(request(), initial);
    state.redo();
    assert.deepEqual(request(), edited);
    state.undo();
  };
  if (fields.includes('brickLayout')) {
    for (const brickLayout of [-1, 4, 1.5, '3', true]) assert(!change({ brickLayout }));
    for (const brickLayout of [0, 1, 2, 3]) {
      assert(change({ brickLayout }));
      assert.equal(view().board.brickLayout, brickLayout);
      restore();
    }
  } else if (view().spec.genre === 'starry-knights') {
    for (const pieceCount of [0, 145, 2.5, '2']) {
      assert(!change({ pieceCount }));
      assert.deepEqual(request(), initial);
    }
    for (const pieceCount of [2, 144]) {
      assert(change({ pieceCount }));
      assert.equal(view().board.pieceCount, pieceCount);
      restore();
    }
  } else if (view().spec.genre === 'japanese-sums') {
    for (const numbers of [[], [0], [1, 1], [1, 3], ['1'], Array.from({ length: 10 }, (_, i) => i + 1)]) {
      assert(!change({ numbers }));
      assert.deepEqual(request(), initial);
    }
    for (const limit of [1, 3, 9]) {
      const numbers = Array.from({ length: limit }, (_, i) => i + 1);
      assert(change({ numbers }));
      assert.equal(view().answer.layers.find(l => l.layer === 'value')?.max, limit);
      restore();
    }
  } else if (view().spec.genre === 'zukei') {
    for (const shape of ['__proto__', 'new', 'classic', '#.#', true, ['square']]) {
      assert(!change({ shape }));
      assert.deepEqual(request(), initial);
    }
    assert.equal(Object.keys(zukeiShapes).length, 22);
    for (const shape of Object.keys(zukeiShapes)) {
      if (view().board.shape === shape) continue;
      assert(change({ shape }), shape);
      assert.equal(view().board.shape, shape);
      restore();
    }
  } else if (view().spec.genre === 'magic-shape') {
    for (const shape of ['classic', 'liar', '#.#', '#./.#', '/##', '#/'.repeat(12) + '#', ['#']]) {
      assert(!change({ shape, pieceCount: 7 }));
      assert.deepEqual(request(), initial);
    }
    for (const pieceCount of [0, 145, 1.5, '2']) assert(!change({ shape: '#', pieceCount }));
    // A legal 12×12 sample is longer than the generic scalar token limit.
    for (const shape of ['###/.#.', Array(12).fill('#'.repeat(12)).join('/')]) {
      assert(change({ shape, pieceCount: 7 }));
      assert.equal(view().board.shape, shape);
      assert.equal(view().board.pieceCount, 7);
      restore();
    }
  } else if (view().spec.genre === 'la-paz') {
    assert(!change({ shape: 'classic' }));
    assert(!change({ shape: true }));
    assert(change({ shape: 'liar' }));
    assert.equal(view().board.shape, 'liar');
    restore();
  } else if (fields.includes('outsideShading')) {
    for (const field of fields) {
      assert(!change({ [field]: 'true' }));
      assert(change({ [field]: true }));
      assert.equal(view().board[field], true);
      restore();
    }
  } else if (fields.includes('figures')) {
    const drawings = state.puzzle.problem.ruleParameters!.inputs!.figures!;
    const extra: Drawing = { h: 1, w: 3, segments: [[[0, 1], [0, 2]], [[0, 0], [0, 1]]] };
    assert(!setFigures(store, view(), [{ h: 2, w: 2, segments: [[[0, 0], [1, 1]]] }]));
    assert(!change({ figures: [] }));
    assert(setFigures(store, view(), [...drawings, extra]));
    assert.deepEqual(view().board.figures?.at(-1), { h: 1, w: 3, edges: [1, 0] });
    const v = view();
    assert(writeClue(store, v, 'cells', v.mapping.problem.cells.items[0], drawings.length + 1));
    const before = request();
    assert(!deleteFigure(store, view(), drawings.length));
    assert(!deleteFigure(store, v, 0));
    assert(!setFigures(store, view(), drawings));
    assert.deepEqual(request(), before);
    assert(deleteFigure(store, view(), 0));
    assert.equal(view().board.cells[0], drawings.length);
    assert.deepEqual(view().board.figures?.at(-1)?.edges, [1, 0]);
    state.undo();
    assert.deepEqual(request(), before);
    state.undo();
    restore();
  } else if (fields.includes('growthArrows')) {
    const v = view(), c = v.mapping.problem.cells.items;
    assert(!change({ growthArrows: [1, 2] }));
    assert(!writeGrowth(store, v, [c[1], c[3]]));
    assert(writeGrowth(store, v, [c[2], c[1], c[1 + v.board.w]]));
    const after = view();
    assert.deepEqual(after.board.growthArrows, [[2, 1, 1 + v.board.w]]);
    assert(!writeClue(store, after, 'cells', after.mapping.problem.cells.items[2], 'unused'));
    restore();
  } else if (fields.includes('wordBank')) {
    assert(!change({ alphabet: 'BZ', wordBank: ['CAT'] }));
    assert(change({ alphabet: 'BCZ', wordBank: ['CZ', 'ZC'] }));
    state.setActiveLayer('answer');
    assert(!enter(1));
    assert(enter(3));
    const prior = request();
    const input = view();
    const bad = Array(input.answer.layers[0].fixed.length).fill(null);
    bad[0] = 1;
    assert.throws(() => input.result({ status: 'multiple', facts: { value: bad } }));
    state.setActiveLayer('problem');
    assert(change({ alphabet: 'BZ', wordBank: [] }));
    assert.equal(view().answer.layers[0].values[0], null);
    state.undo();
    assert.deepEqual(request(), prior);
    state.undo();
    restore();
  } else if (fields.includes('pieceCount')) {
    const extra: Fields = fields.includes('pieceSize') ? { pieceSize: 9 } : {};
    assert(!change({ ...extra, pieceCount: 0 }));
    assert(!change({ ...extra, pieceCount: 145 }));
    assert(change({ ...extra, pieceCount: 7 }));
    restore();
  } else if (fields.includes('linkMode')) {
    assert(!change({ linkMode: 'unknown' }));
    for (const linkMode of ['magnetic', 'crossing']) {
      assert(change({ linkMode }));
      restore();
    }
  }
  assert.deepEqual(request(), initial);
}
