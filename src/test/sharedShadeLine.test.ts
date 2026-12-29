import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { programRequest } from '../rule-kit/programCheck';
import { createProgramSession } from '../rule-kit/session';
import { inputView, writeAnswers, writeClue } from '../rule-kit/shared/actions';
import { readAnswer } from '../rule-kit/shared/answer';
import type { InputModule, Mark, Palette, Vocabulary } from '../rule-kit/shared/profile';
import { sites, hit, neighbor } from '../rules/shared/sites';

const revision = '1'.repeat(64);
const blank = (n: number) => Array<Mark>(n).fill(null);
const original = JSON.stringify(opaque);
const redBlue: Palette = [['1', '赤の線'], ['2', '青の線'], ['0', '×']];
const cases = {
  border: { genre: 'la-paz', operator: 'la_paz::LaPaz', tools: ['number-zero', 'question', 'unused'] },
  diamond: { genre: 'gravel', operator: 'gravel::Gravel', tools: ['number', 'white', 'black', 'unused'] },
  color: { genre: 'rb-loop', operator: 'rb_loop::RbLoop', tools: ['red', 'blue', 'purple', 'arrow-number', 'unused'] },
  directed: { genre: 'skating', operator: 'skating::Skating', tools: ['cross', 'unused'] },
  light: { genre: 'cross-border-parity-loop', operator: 'cross_border_parity_loop::CrossBorderParityLoop',
    tools: ['number-zero', 'paired-count', 'white', 'black', 'region', 'unused'] },
};
function fixture(kind: keyof typeof cases = 'color') {
  const { genre, operator, tools } = cases[kind];
  const walls = kind === 'border' || kind === 'diamond';
  const layers = walls ? ['shade', 'border'] : kind === 'light' ? ['line', 'shade'] : ['shade', 'line'];
  const profile = kind === 'light' ? { regions: true } : {};
  const options: Vocabulary = walls ? { diamondGrid: kind === 'diamond' } : kind === 'color' ? { lineClass: () => '', tools: { line: redBlue } } :
    kind === 'directed' ? { answerMarks: () => '', tools: { line: [['1', '順方向 ↘'], ['2', '逆方向 ↖'], ['0', '×']] } } :
      { tools: { shade: [['1', '明のマス'], ['2', '暗のマス'], ['0', '通らない']] } };
  // The mock locks the first cell and the first edge together. Omit both
  // from the resulting answer, even when an explicit zero is given.
  const api: InputModule = {
    revision, profile: () => profile, genreOptions: () => options,
    fresh: (genre, h, w) => ({ genre, h, w, cells: blank(h * w) }),
    initial: ({ h, w, cells }) => {
      const shade = Array<number | null>(h * w).fill(null);
      const line = Array<number | null>(h * (w - 1) + w * (h - 1)).fill(null);
      if (cells[0] === (walls ? 'unused' : 'red')) { shade[0] = 1; line[0] = 0; }
      return { shade, [walls ? 'border' : 'line']: line };
    },
    validPuzzle: () => true, numberInput: () => null, toolValue: t => t, clueLabel: (_, t) => t,
    markIcon: () => '', viewBox: () => '0 0 96 96', boardContent: () => '', outsideSpaces: () => [],
    center: ({ w }, i, vertex = false) => {
      // These are drawing slots supplied to the mock rendering API.
      const width = w + Number(vertex), origin = vertex ? 0 : 0.5;
      const x = i % width + origin, y = Math.floor(i / width) + origin;
      return kind === 'diamond'
        ? [(x + y) * 48 / Math.SQRT2, (w + y - x) * 48 / Math.SQRT2] : [x * 48, y * 48];
    },
  };
  const constraints = [...tools.map(tool => ({ type: 'tool', tool })),
    ...layers.map(layer => ({ type: 'output', layer })), { type: 'relation', operator }];
  const refs = constraints.map((_, i) => '/constraints/' + i);
  const record = {
    id: genre, source: 'native', name: 'マスと線', enName: 'Cells and lines', ja: ['練習'], en: ['Practice'],
    editor: { tools, profile }, player: { layers }, examples: { base: 1, variants: 0 },
    solver: { genre, constraints }, constraintRefs: { ja: [refs], en: [refs] },
    boardSample: { h: 2, w: 2, cells: blank(4) },
  };
  const install = (provided: Partial<InputModule> = {}, change: object = {}) =>
    readRuleRuntime({ format: 'puzzle-engine/rule-kit', version: 1, examples: 1, inputs: revision,
      records: [{ ...record, ...change }] }, puzzleKitHost, 'engine', { ...api, ...provided });
  return { install, api, record };
}

function open(kind: keyof typeof cases = 'color', file = original) {
  const { api, install } = fixture(kind);
  const runtime = install();
  const [program] = runtime.programs;
  const session = createProgramSession(program, 'Opaque', true);
  const { store } = session;
  expect(store.getState().importPuzzle(file)).toBe(true);
  const problem = createEmptyElements();
  problem.ruleParameters = { inputs: { arrays: [], values: {} } };
  store.setState({ puzzle: { ...store.getState().puzzle, problem, answer: createEmptyElements() },
    currentSchemaId: null, activeLayer: 'answer' });
  const current = () => {
    const view = inputView(store.getState(), program.board!.shared!, api);
    const cell = view.answer.layers.find(item => item.layer === 'shade')!;
    const edge = view.answer.layers.find(item => item.layer === 'line' || item.layer === 'border')!;
    return { view, cell, edge, cells: cell.targets.items, lines: edge.targets.items };
  };
  const project = () => programRequest(program, store.getState(), 'check');
  return { session, store, current, project, runtime };
}

it('requires the exact player order, both complete initial domains and the right line semantics', () => {
  const { install, record } = fixture();
  const shade = [null, 0, null, 1], line = [null, 1, 2, null];
  const active = install({ initial: () => ({ line, shade }) }).programs[0].board?.shared;
  expect(active?.layers).toEqual(['shade', 'line']);
  expect(active).not.toHaveProperty('layer');
  expect(fixture('light').install({ genreOptions: () => ({}) }).programs[0].board).toBeUndefined();
  expect(() => install({}, { player: { layers: ['shade'] } })).toThrow('constraints.interface');
  expect(() => install({}, { editor: { tools: record.editor.tools.slice(1), profile: {} } })).toThrow('constraints.interface');
  for (const pack of [
    install({}, { player: { layers: ['line', 'shade'] } }),
    install({ initial: () => ({ shade }) }),
    install({ initial: () => ({ shade, line, border: line }) }),
    install({ initial: () => ({ shade, line: line.slice(1) }) }),
    install({ initial: () => ({ shade: [2, 0, null, null], line }) }),
    install({ genreOptions: () => ({ tools: { line: redBlue }, answerMarks: () => '' }) }),
    install({ genreOptions: () => ({ tools: { line: [['1', 'red'], ['1', 'blue'], ['2', '×']] }, lineClass: () => '' }) }),
  ]) {
    expect(pack.programs[0].board).toBeUndefined();
    expect(pack.programs[0].inputs).toBeUndefined();
  }
});

it('uses independent live cell and edge targets and commits a whole gesture or nothing', () => {
  const { store, project, current, session, runtime } = open('color', original.replaceAll('"border / 1"', '"a"'));
  const { view, cell, edge, cells, lines } = current();
  const before = project();
  expect(cells[3].id).toBe('a');
  expect(lines[0].id).toBe('a');
  expect(view.mapping.problem.vertexClues.items[4].id).toBe('a');
  expect(hit(sites(view, undefined, false, cell), [72, 72])?.target).toBe(cells[3]);
  expect(hit(sites(view, undefined, false, edge), [48, 24])?.target).toBe(lines[0]);
  expect(writeAnswers(store, view, new Map([[cells[3], 1], [lines[0], 3]]))).toBe(false);
  expect(writeAnswers(store, view, new Map([[cells[3], 1], [current().lines[0], 1]]))).toBe(false);
  expect(writeAnswers(store, view, new Map([[view.mapping.problem.vertexClues.items[4], 1]]))).toBe(false);
  expect(project()).toEqual(before);
  expect(writeAnswers(store, view, new Map([[cells[3], 1], [lines[0], 2], [lines[1], 0]]))).toBe(true);
  expect(writeAnswers(store, view, new Map([[lines[0], 1]]))).toBe(false);
  const marked = project();
  expect(marked.state).toEqual({ shade: [null, null, null, 1], line: [2, 0, null, null] });
  const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
  const { session: reopened } = readBoardFile(saved, runtime, false);
  expect(programRequest(reopened.program, reopened.store.getState(), 'check')).toEqual(marked);
  store.getState().undo();
  expect(project()).toEqual(before);
  store.getState().redo();
  expect(project()).toEqual(marked);
});

it('uses the current incidence table for moves and refuses stale or ambiguous line references', () => {
  const renamed = original.replaceAll('"border / 1"', '"0003"');
  const moved = renamed.replaceAll('"border / 2"', '"border / 1"');
  const reference = open().current().lines[0].id;
  function draw(file: string, id: string) {
    const { current, project, store } = open('color', file);
    const { view, lines } = current();
    const target = lines.find(line => line.id === id)!;
    expect(writeAnswers(store, view, new Map([[target, 2]]))).toBe(true);
    return { current, project, store };
  }
  expect(draw(original, reference).project()).toEqual(draw(renamed, '0003').project());
  const { current, store, project } = draw(moved, reference);
  expect(project().state).toMatchObject({ line: [null, null, 2, null] });
  const line = Object.values(store.getState().puzzle.answer.lines)[0];
  const copy = { ...line };
  for (const bad of [{ edgeId: 'edge-0-0' }, { edgeId: '0003' }, { from: 'cell-0-0' },
    { toType: 'vertex' }, { ruleColor: 'gray' }, { ruleColor: undefined }, { directed: 'midpoint' }]) {
    Object.assign(line, copy, bad);
    expect(project).toThrow();
  }
  delete line.directed;
  Object.assign(line, copy);
  const topology = store.getState().topology!;
  topology.edges.set('extra', { ...topology.edges.get(reference)!, id: 'extra' });
  expect(current).toThrow();
  topology.edges.delete('extra');
  topology.edges.delete(reference);
  expect(current).toThrow();
});

it('removes only locked marks on clue edits, restores both on undo and protects trial levels', () => {
  const { store, current, project } = open();
  const state = store.getState();
  const { view, cells, lines } = current();
  expect(writeAnswers(store, view, new Map([[cells[0], 0], [cells[1], 1], [lines[0], 2], [lines[1], 1]]))).toBe(true);
  const prior = project();
  const lock = () => {
    state.setActiveLayer('problem');
    const { view } = current();
    return writeClue(store, view, 'cells', view.mapping.problem.cells.items[0], 'red');
  };
  expect(lock()).toBe(true);
  const mixed = project();
  expect(mixed.state).toEqual({ shade: [1, 1, null, null], line: [0, 1, null, null] });
  expect(current().cell.entries.has(0)).toBe(false);
  expect(current().edge.entries.has(0)).toBe(false);
  state.setActiveLayer('answer');
  const locked = current();
  expect(writeAnswers(store, locked.view, new Map([[locked.cells[2], 1], [locked.lines[0], 1]]))).toBe(false);
  expect(project()).toEqual(mixed);
  state.undo();
  expect(project()).toEqual(prior);
  state.redo();
  expect(project()).toEqual(mixed);
  state.undo();
  state.setActiveLayer('answer');
  state.enterTrial();
  const a = current();
  expect(writeAnswers(store, a.view, new Map([[a.cells[0], 1], [a.lines[0], null]]))).toBe(true);
  state.enterTrial();
  const b = current();
  expect(writeAnswers(store, b.view, new Map([[b.lines[2], 0]]))).toBe(true);
  expect(current().view.trial?.levels).toEqual({ shade: [1, 0, 0, 0], line: [0, 0, 2, 0] });
  expect(lock()).toBe(false);
  state.rejectTrial();
  expect(project()).toEqual(prior);
});

it('restores complete and partial solutions by name, preserving explicit zeros and fixed values', () => {
  const { current, store } = open();
  store.getState().setActiveLayer('problem');
  const old = current().view;
  expect(writeClue(store, old, 'cells', old.mapping.problem.cells.items[0], 'red')).toBe(true);
  const { view } = current();
  const facts = { line: [0, 2, 0, 1], shade: [1, 0, 1, 0] };
  const result = view.result({ status: 'unique', facts });
  const final = readAnswer(view.layout, result.answer!, 'check');
  expect(final.state).toEqual(facts);
  expect(final.values).toEqual({ shade: [null, 0, 1, 0], line: [null, 2, 0, 1] });
  expect(view.result({ status: 'none', facts: {} }).status).toEqual('unsolvable');
  const partial = view.result({ status: 'multiple', facts: { shade: [1, null, 0, 1], line: [null, 0, null, 1] } });
  expect(readAnswer(view.layout, partial.partialAnswer!, 'check').state)
    .toEqual({ shade: [1, null, 0, 1], line: [0, 0, null, 1] });
  for (const wrong of [{ shade: facts.shade }, { line: facts.line }, { ...facts, value: [] },
    { ...facts, line: [1, 2, 0, 1] }, { ...facts, shade: [1, 2, 1, 0] },
    { ...facts, shade: [null, 1, 1, 0] }, { ...facts, line: [0, 2, 0] }])
    expect(() => view.result({ status: 'unique', facts: wrong })).toThrow();
  expect(() => view.result({ status: 'multiple', facts: { ...facts, line: [1, null, null, 1] } })).toThrow();
});

it('does not infer a line color from direction, endpoint order or presentation', () => {
  for (const kind of ['color', 'directed'] as const) {
    const { store, current, project } = open(kind);
    const { view, lines } = current();
    expect(writeAnswers(store, view, new Map([[lines[0], 2]]))).toBe(true);
    const line = Object.values(store.getState().puzzle.answer.lines)[0];
    expect(line.ruleColor).toBe(kind === 'color' ? 'blue' : undefined);
    expect(line.arrowDirection).toBe(kind === 'color' ? undefined : 'backward');
    line.color = '#ba2836';
    expect(project().state).toMatchObject({ line: [2, null, null, null] });
    [line.from, line.to] = [line.to, line.from];
    expect(project().state).toMatchObject({ line: [kind === 'color' ? 2 : 1, null, null, null] });
    line.ruleColor = 'red';
    line.arrowDirection = 'forward';
    expect(project).toThrow();
  }
});

it('accepts line first with a multi-valued cell and rejects ambiguous or unrelated marks', () => {
  const { store, current, project } = open('light');
  const { view, lines, cells } = current();
  expect(view.answer.layers.map(layer => layer.layer)).toEqual(['line', 'shade']);
  expect(writeAnswers(store, view, new Map([[lines[1], 1], [cells[2], 2], [cells[0], 0]]))).toBe(true);
  expect(project().state).toEqual({ shade: [0, null, 2, null], line: [null, 1, null, null] });
  const { answer } = store.getState().puzzle;
  const mark = Object.values(answer.numbers)[0];
  answer.numbers.extra = { ...mark, id: 'extra' };
  expect(project).toThrow();
  delete answer.numbers.extra;
  mark.value = '02';
  expect(project).toThrow();
  mark.value = '2';
  answer.surfaces.extra = { layer: 'answer', id: 'extra', cellId: mark.cellId, displayMode: 'dot', color: '#444444' };
  expect(project).toThrow();
});

it('keeps border strokes attached to the live vertices even when cell, edge and vertex IDs collide', () => {
  const { store, current, project, runtime, session } = open('border', original.replaceAll('"border / 1"', '"a"'));
  const { view, cells, lines } = current();
  expect(view.mapping.problem.vertexClues.items[4].id).toBe('a');
  expect([cells[3].id, lines[0].id]).toEqual(['a', 'a']);
  expect(writeAnswers(store, view, new Map([[cells[3], 0], [lines[0], 2]]))).toBe(false);
  expect(writeAnswers(store, view, new Map([[cells[3], 1], [lines[0], 1], [lines[2], 0]]))).toBe(true);
  const marked = project();
  expect(marked.state).toEqual({ shade: [null, null, null, 1], border: [1, null, 0, null] });
  expect(writeAnswers(store, view, new Map([[lines[2], 1]]))).toBe(false);
  const { session: reopened } = readBoardFile(JSON.parse(writeBoardFile(session, 'play', runtime)), runtime, false);
  expect(programRequest(reopened.program, reopened.store.getState(), 'check')).toEqual(marked);
  const line = Object.values(store.getState().puzzle.answer.lines)[0];
  expect(line).toMatchObject({ fromType: 'vertex', toType: 'vertex', edgeId: 'a' });
  const saved = { ...line };
  for (const bad of [{ fromType: 'cell' }, { to: 'vertex-0-0' }, { edgeId: 'edge-0-0' },
    { edgeId: lines[1].id }, { lineTarget: 'center' }, { ruleColor: 'red' }]) {
    Object.assign(line, saved, bad);
    expect(project).toThrow();
  }
});

it('locates a moved border by its metadata, without accepting line facts or losing fixed and explicit zeros', () => {
  const moved = original.replaceAll('"border / 1"', '"0003"').replaceAll('"border / 2"', '"border / 1"');
  const { store, current, project } = open('border', moved);
  const { view, lines, cells } = current();
  const movedBorder = lines.find(target => target.id === 'border / 1')!;
  expect(writeAnswers(store, view, new Map([[cells[0], 0], [lines[0], 1], [movedBorder, 1]]))).toBe(true);
  const prior = project();
  expect(prior.state).toEqual({ shade: [0, null, null, null], border: [1, null, 1, null] });
  store.getState().setActiveLayer('problem');
  const edit = current().view;
  expect(writeClue(store, edit, 'cells', edit.mapping.problem.cells.items[0], 'unused')).toBe(true);
  const locked = current().view;
  expect(project().state).toEqual({ shade: [1, null, null, null], border: [0, null, 1, null] });
  const facts = { border: [0, 0, 1, 1], shade: [1, 0, 1, 0] };
  const solved = locked.result({ status: 'unique', facts });
  expect(readAnswer(locked.layout, solved.answer!, 'check').values)
    .toEqual({ shade: [null, 0, 1, 0], border: [null, 0, 1, 1] });
  for (const bad of [{ shade: facts.shade, line: facts.border }, { ...facts, line: [] },
    { ...facts, border: [1, 0, 1, 1] }, { ...facts, border: [0, 0, 2, 1] }, { ...facts, shade: [1, 0, null, 1] }])
    expect(() => locked.result({ status: 'unique', facts: bad })).toThrow();
  store.getState().undo();
  expect(project()).toEqual(prior);
  store.getState().setActiveLayer('answer');
  expect(writeAnswers(store, view, new Map([[movedBorder, 0]]))).toBe(false);
  expect(project()).toEqual(prior);
  const topology = store.getState().topology!;
  topology.edges.set('duplicate', { ...topology.edges.get(movedBorder.id)!, id: 'duplicate' });
  expect(current).toThrow();
  topology.edges.delete('duplicate');
  topology.edges.delete(movedBorder.id);
  expect(project).toThrow();
});

it('uses the whole projected diamond but not its exterior, with logical labels and arrow keys', () => {
  const { view, cell, edge, cells, lines } = open('diamond').current();
  const spots = sites(view, undefined, false, cell), walls = sites(view, undefined, true, edge);
  const first = spots[0], [x, y] = first.point;
  expect(first.label).toBe('マス 1行1列');
  expect(sites(view, 'cells', true)[1].label).toBe('cell row 1, column 2');
  expect(hit(spots, [x - 28, y])?.target).toBe(cells[0]);
  expect(hit(spots, [x - 23, y - 23])).toBeUndefined();
  expect(neighbor(spots, first, 'ArrowRight')?.target).toBe(cells[1]);
  expect(neighbor(spots, first, 'ArrowDown')?.target).toBe(cells[2]);
  expect(neighbor(spots, first, 'ArrowLeft')).toBe(first);
  expect(hit(walls, walls[0].point)?.target).toBe(lines[0]);
  const { install } = fixture('diamond');
  expect(install({ genreOptions: () => ({}) }).programs[0].board).toBeUndefined();
});
