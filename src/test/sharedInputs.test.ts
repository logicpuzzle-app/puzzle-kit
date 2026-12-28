import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { programRequest } from '../rule-kit/programCheck';
import { createProgramSession } from '../rule-kit/session';
import { inputView, writeClues, writeClue, writeAnswers, writeGrowth } from '../rule-kit/shared/actions';
import { readAnswer } from '../rule-kit/shared/answer';
import { clue, growthArrow } from '../rule-kit/shared/marks';
import type { InputModule, Mark } from '../rule-kit/shared/profile';
import { hit, neighbor, sites } from '../rules/shared/sites';

const revision = '7'.repeat(64);
const genre = 'tentaisho';
const profile = { edgeClue: ['white', 'black'], vertexClue: ['white', 'black'] };
const tools = ['white', 'black', 'edge-white', 'edge-black', 'vertex-white', 'vertex-black', 'unused'];
const constraints = [
  ...tools.map(tool => ({ type: 'tool', tool })), { type: 'output', layer: 'border' },
  { type: 'relation', operator: 'boundary_rooms::Division::Stars' },
];
const refs = constraints.map((_, i) => '/constraints/' + i);
const blank = (n: number) => Array<Mark>(n).fill(null);
const row = {
  id: genre, source: 'native', name: 'Different title', enName: 'Example', ja: ['白と黒'], en: ['White and black'],
  editor: { tools, profile }, player: { layers: ['border'] }, examples: { base: 1, variants: 0 },
  solver: { genre, constraints }, constraintRefs: { ja: [refs], en: [refs] },
  boardSample: { h: 2, w: 2, cells: blank(4), edgeClues: blank(4), vertexClues: blank(9) },
};

// No installed pack or external editor is required for identity tests.
const api: InputModule = {
  revision, profile: () => profile,
  fresh: (genre, h, w) => ({ genre, h, w, cells: blank(h * w) }),
  initial: ({ h, w, edgeClues }) => ({ border: Array.from({ length: h * (w - 1) + (h - 1) * w },
    (_, i) => edgeClues?.[i] === 'black' ? 1 : null) }),
  validPuzzle: b => !b.cells.includes('invalid'),
  genreOptions: () => ({}), numberInput: () => null, toolValue: t => t,
  clueLabel: (_, t) => t, markIcon: () => '', viewBox: () => '0 0 96 96',
  boardContent: () => '', outsideSpaces: () => [],
  center: ({ w }, i, vertex) => {
    const width = w + Number(!!vertex), k = vertex ? 0 : 24;
    return [i % width * 48 + k, Math.floor(i / width) * 48 + k];
  },
};
function install(input?: InputModule, change: object = {}, marker = revision) {
  return readRuleRuntime({ format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    inputs: marker, records: [{ ...row, ...change }] }, puzzleKitHost, 'engine', input);
}
const runtime = install(api);
const [program] = runtime.programs;
const original = JSON.stringify(opaque);

function open(file = original) {
  const session = createProgramSession(program, 'Opaque', true);
  const { store } = session;
  expect(store.getState().importPuzzle(file)).toBe(true);
  const problem = createEmptyElements();
  problem.ruleParameters = { inputs: { arrays: ['vertexClues', 'edgeClues'], values: {} } };
  store.setState({ puzzle: { ...store.getState().puzzle, problem, answer: createEmptyElements() },
    currentSchemaId: null, activeLayer: 'problem' });
  const current = () => inputView(store.getState(), program.board!.shared!, api);
  const project = () => programRequest(program, store.getState(), 'check');
  return { store, current, project, session };
}

it('requires matching installed capabilities and a validated preview', () => {
  expect(program.board?.shared?.tools).toEqual(tools);
  expect(program.board?.shared).toMatchObject({ layer: 'border', layers: ['border'] });
  for (const pack of [
    install(), install({ ...api, revision: 'a'.repeat(64) }), install(api, {}, 'invalid'),
    install(api, { editor: { tools, profile: {} } }),
    install(api, { boardSample: { ...row.boardSample, cells: ['invalid', null, null, null] } }),
    install(api, { boardSample: { ...row.boardSample, edgeClues: blank(3) } }),
    install(api, { boardSample: { ...row.boardSample, extra: [] } }),
    install(api, { boardSample: { ...row.boardSample, cells: [null, null, '<svg/>', null] } }),
    install({ ...api, genreOptions: () => ({ rimLines: true }) }),
    install({ ...api, genreOptions: () => ({ canPlace: () => false }) },
      { boardSample: { ...row.boardSample, edgeClues: ['white', null, null, null] } }),
    install({ ...api, center: undefined } as unknown as InputModule),
    install({ ...api, initial: () => ({ border: [0, 1] }) }),
    install({ ...api, initial: () => ({ border: [0, 1, null, -1] }) }),
    install(api, { boardSample: { ...row.boardSample, cells: new Array(4) } }),
  ]) {
    expect(pack.programs).toHaveLength(1);
    expect(pack.programs[0].board).toBeUndefined();
    expect(pack.programs[0].inputs).toBeUndefined();
  }
});

it('keeps a cell, vertex and interior edge separate across a native save and import', () => {
  const { store, current, project, session } = open();
  const give = (field: 'cells' | 'edgeClues' | 'vertexClues', slot: number, id: string, value: string) => {
    const v = current(), target = v.mapping.problem[field].items[slot];
    expect(target.id).toBe(id);
    expect(writeClue(store, v, field, target, value)).toBe(true);
  };
  give('cells', 3, 'a', 'white');
  give('vertexClues', 4, 'a', 'black');
  give('edgeClues', 0, 'border / 1', 'white');
  const before = project();
  expect(before.puzzle).toMatchObject({
    cells: [null, null, null, 'white'], edgeClues: ['white', null, null, null],
    vertexClues: [null, null, null, null, 'black', null, null, null, null],
  });
  const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
  const { session: reopened } = readBoardFile(saved, runtime, false);
  expect(programRequest(reopened.program, reopened.store.getState(), 'check')).toEqual(before);
  expect(() => readBoardFile(saved, install(), false)).toThrow();
  const invalid = structuredClone(saved);
  const marks = Object.values(invalid.board.state.problem.symbols) as { cellId: string }[];
  marks[0].cellId = 'cell-1-1';
  expect(() => readBoardFile(invalid, runtime, false)).toThrow();
  expect(project()).toEqual(before);
});

it('moves the same edge with its endpoints and rejects missing, duplicate and stale references', () => {
  const renamed = original.replaceAll('"border / 1"', '"0003"');
  const moved = renamed.replaceAll('"border / 2"', '"border / 1"');
  const read = (file: string, id: string) => {
    const { store, project } = open(file);
    const annotation = clue({ id, kind: 'edge' }, 'edgeClues', 'white');
    const { puzzle } = store.getState();
    puzzle.problem.symbols[annotation.id] = annotation;
    return project().puzzle;
  };
  expect(read(original, 'border / 1')).toEqual(read(renamed, '0003'));
  expect(read(moved, 'border / 1').edgeClues).toEqual([null, null, 'white', null]);
  for (const id of ['border / 1', 'edge-0-0', '0003 ', 'a']) expect(() => read(renamed, id)).toThrow();

  const { store, current } = open();
  const old = current(), edge = old.mapping.problem.edgeClues.items[0];
  const fresh = open().current();
  expect(writeClue(store, old, 'edgeClues', fresh.mapping.problem.edgeClues.items[0], 'white')).toBe(false);
  expect(writeClue(store, old, 'edgeClues', edge, 'white')).toBe(true);
  expect(writeClue(store, old, 'edgeClues', edge, 'black')).toBe(false);
  const topology = store.getState().topology!;
  topology.edges.set('extra', { ...topology.edges.get(edge.id)!, id: 'extra' });
  expect(current).toThrow();
  topology.edges.delete('extra');
  topology.edges.delete(edge.id);
  expect(current).toThrow();
});

it('groups edits, rejects partial writes, and undoes locking a player mark in the same step', () => {
  const { store, current, project } = open(), state = store.getState();
  const blank = project();
  let v = current();
  const cells = v.mapping.problem.cells.items;
  expect(writeClues(store, v, 'cells', new Map([[cells[0], 'white'], [cells[1], 'invalid']]))).toBe(false);
  expect(project()).toEqual(blank);
  expect(writeClues(store, v, 'cells', new Map([[cells[0], 'white'], [cells[1], 'black']]))).toBe(true);
  expect(project().puzzle.cells).toEqual(['white', 'black', null, null]);
  state.undo();
  expect(project()).toEqual(blank);
  state.setActiveLayer('answer');
  v = current();
  const edges = v.answer.layers[0].targets.items;
  expect(writeAnswers(store, v, new Map([[edges[0], 0], [edges[1], 2]]))).toBe(false);
  expect(project()).toEqual(blank);
  expect(writeAnswers(store, v, new Map([[edges[0], 0], [edges[1], 1]]))).toBe(true);
  const prior = project();
  expect(prior.state).toEqual({ border: [0, 1, null, null] });
  state.setActiveLayer('problem');
  v = current();
  expect(writeClue(store, v, 'edgeClues', v.mapping.problem.edgeClues.items[0], 'black')).toBe(true);
  expect(project().state).toEqual({ border: [1, 1, null, null] });
  expect(current().answer.layers[0].entries.has(0)).toBe(false);
  state.undo();
  expect(project()).toEqual(prior);
  state.redo();
  state.setActiveLayer('answer');
  v = current();
  expect(writeAnswers(store, v, new Map([[v.answer.layers[0].targets.items[0], 0]]))).toBe(false);
  expect(readAnswer(v.layout, store.getState().puzzle.answer, 'judge').state).toEqual({ border: [1, 1, 0, 0] });
});

it('scopes pending gestures and givens to live trial snapshots', () => {
  const { store, current, project } = open();
  const state = store.getState();
  state.setActiveLayer('answer');
  const mark = (v: ReturnType<typeof current>, slot: number, value: number | null) =>
    writeAnswers(store, v, new Map([[v.answer.layers[0].targets.items[slot], value]]));
  expect(mark(current(), 0, 1)).toBe(true);
  const committed = current();
  const before = project();
  state.enterTrial();
  expect(mark(committed, 1, 0)).toBe(false);
  expect(mark(current(), 0, null)).toBe(true);
  expect(mark(current(), 1, 0)).toBe(true);
  expect(current().trial?.levels.border).toEqual([0, 1, 0, 0]);
  state.enterTrial();
  expect(mark(current(), 2, 1)).toBe(true);
  expect(current().trial?.levels.border).toEqual([0, 1, 2, 0]);
  state.setActiveLayer('problem');
  const v = current();
  expect(writeClue(store, v, 'edgeClues', v.mapping.problem.edgeClues.items[0], 'black')).toBe(false);
  state.rejectTrial();
  expect(project()).toEqual(before);
  expect(current().trial).toBeUndefined();
});

it('uses the live cell or vertex positions for pointing and keyboard navigation', () => {
  const view = open().current();
  const cells = sites(view, 'cells', false);
  const corners = sites(view, 'vertexClues', true);
  const edges = sites(view, undefined, true);
  expect(hit(cells, [72, 72])?.target).toEqual({ id: 'a', kind: 'cell', position: { row: 1, col: 1 } });
  expect(hit(corners, [48, 48])?.target).toEqual({ id: 'a', kind: 'vertex', position: { row: 1, col: 1 } });
  expect(hit(edges, [48, 24])?.target.id).toBe('border / 1');
  expect(neighbor(cells, cells[0], 'ArrowRight')).toBe(cells[1]);
  expect(neighbor(cells, cells[0], 'ArrowUp')).toBe(cells[0]);
});

const evolution: InputModule = {
  ...api, profile: () => ({}),
  initial: b => ({ shade: blank(b.h * b.w).map(() => null) }),
  validPuzzle: b => !b.growthArrows?.some(path => path.some(i => b.cells[i] === 'unused')),
};

function growthBoard(file = original) {
  const tools = ['black', 'unused'];
  const constraints = [
    ...tools.map(tool => ({ type: 'tool', tool })), { type: 'output', layer: 'shade' },
    { type: 'relation', operator: 'evolmino::Evolmino' },
  ];
  const refs = constraints.map((_, i) => '/constraints/' + i);
  const pack = install(evolution, {
    id: 'evolmino', editor: { tools, profile: {} }, player: { layers: ['shade'] },
    solver: { genre: 'evolmino', constraints }, constraintRefs: { ja: [refs], en: [refs] },
    boardSample: { h: 2, w: 2, cells: blank(4), growthArrows: [] },
  });
  const [entry] = pack.programs;
  const session = createProgramSession(entry, 'Growth', true);
  const { store } = session;
  expect(store.getState().importPuzzle(file)).toBe(true);
  const problem = createEmptyElements();
  problem.ruleParameters = { inputs: { arrays: [], values: {}, growth: true } };
  store.setState({ puzzle: { ...store.getState().puzzle, problem, answer: createEmptyElements() },
    currentSchemaId: null, activeLayer: 'problem' });
  const current = () => inputView(store.getState(), entry.board!.shared!, evolution);
  const project = () => programRequest(entry, store.getState(), 'check').puzzle;
  return { store, current, project, session, pack };
}

it('keeps directed cell references in the active mode through conversion, save and undo', () => {
  const { store, current, project, session, pack } = growthBoard();
  const state = store.getState(), before = current(), cells = before.mapping.problem.cells.items;
  expect(writeGrowth(store, before, [cells[0], cells[1], cells[3]])).toBe(true);
  expect(writeGrowth(store, before, [cells[3], cells[2]])).toBe(false);
  expect(project()).toMatchObject({ growthArrows: [[0, 1, 3]] });
  const points = () => Object.values(store.getState().puzzle.problem.specials)[0].points;
  expect(points()).toEqual(['a|b', 'cell-0-0', 'a']);
  const saved = JSON.parse(writeBoardFile(session, 'edit', pack));
  const copy = readBoardFile(saved, pack, false).session;
  expect(programRequest(copy.program, copy.store.getState(), 'check').puzzle).toEqual(project());
  const path = Object.values(saved.board.state.problem.specials)[0] as { points: string[] };
  for (const bad of ['v/6', 'border / 2', 'unknown', 'cell-0-0 ']) {
    path.points[1] = bad;
    expect(() => readBoardFile(saved, pack, false)).toThrow();
  }
  const old = current();
  expect(state.setUseTopology(false).ok).toBe(true);
  expect(writeGrowth(store, old, [old.mapping.problem.cells.items[0]])).toBe(false);
  expect(project()).toMatchObject({ growthArrows: [[0, 1, 3]] });
  expect(state.setUseTopology(true).ok).toBe(true);
  expect(points()).toEqual(['a|b', 'cell-0-0', 'a']);
  state.clearLayer('problem');
  expect(project()).toMatchObject({ growthArrows: [] });
  state.undo();
  expect(project()).toMatchObject({ growthArrows: [[0, 1, 3]] });
});

it('resolves arrows after renames and moves, never using display order or a different kind', () => {
  const rename = original.replaceAll('"a|b"', '" 004 "');
  const moved = rename.replaceAll('"a"', '"a|b"');
  function read(file: string, cell: string) {
    const { store, project } = growthBoard(file);
    const { problem } = store.getState().puzzle;
    const arrow = growthArrow([cell, 'cell-0-0'], 0, problem.specials);
    problem.specials[arrow.id] = arrow;
    return project();
  }
  expect(read(original, 'a|b')).toEqual(read(rename, ' 004 '));
  expect(read(moved, 'a|b')).toMatchObject({ growthArrows: [[3, 1]] });
  for (const id of ['a|b', '004', 'border / 1', 'β']) expect(() => read(rename, id)).toThrow();
});

it('rejects invalid and stale arrow edits atomically and preserves path order on undo', () => {
  const { store, current, project } = growthBoard(), v = current();
  const c = v.mapping.problem.cells.items;
  const elsewhere = growthBoard().current().mapping.problem.cells.items;
  const initial = project();
  for (const path of [[c[0], c[3]], [c[1], c[2]], [c[0], c[1], c[0]], [c[0], elsewhere[1]],
    [c[0], v.mapping.problem.vertexClues.items[0]]]) {
    expect(writeGrowth(store, v, path)).toBe(false);
    expect(project()).toEqual(initial);
  }
  const path = (slots: number[], erase = false) => {
    const live = current();
    return writeGrowth(store, live, slots.map(i => live.mapping.problem.cells.items[i]), erase);
  };
  expect(path([0, 1])).toBe(true);
  expect(path([1, 3])).toBe(false);
  expect(path([3, 2])).toBe(true);
  const marked = project();
  expect(marked).toMatchObject({ growthArrows: [[0, 1], [3, 2]] });
  const live = current();
  expect(writeClue(store, live, 'cells', live.mapping.problem.cells.items[3], 'unused')).toBe(false);
  expect(path([1], true)).toBe(true);
  expect(project()).toMatchObject({ growthArrows: [[3, 2]] });
  store.getState().undo();
  expect(project()).toEqual(marked);
  store.getState().redo();
  expect(path([1, 0])).toBe(true);
  expect(project()).toMatchObject({ growthArrows: [[3, 2], [1, 0]] });
});
