// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { importBoard } from '../svg-export/import';
import { draw, groupItems, paintOrder, pt } from '../svg-export/drawing';
import {
  defaults,
  parseSettings,
  presetChanges,
  suggestedSettings,
  updateSettings,
} from '../svg-export/settings';
import { makePdf } from '../svg-export/pdf';
import sample from '../../e2e/fixtures/penpa-loop.url.txt?raw';
import fleet from '../../e2e/fixtures/penpa-battleships.url.txt?raw';

function url(question: unknown, solution?: unknown, centers = '[14,1,5,1]') {
  const source = [
    'square,2,2,38,0,1,1',
    '[0,0,0,0]',
    '{}',
    JSON.stringify(question),
    solution ? JSON.stringify(solution) : '',
    centers,
  ].join('\n');
  return 'https://swaroopg92.github.io/penpa-edit/#m=edit&p=' + deflateRawSync(source).toString('base64');
}

describe('Penpa+ print geometry', () => {
  it('uses the point tables of a real Penpa+ export for corners and the closed loop', () => {
    const board = importBoard(sample);
    expect(board.problem.issues).toEqual([]);
    expect(board.solution.issues).toEqual([]);
    expect(board.problem.marks).toHaveLength(35);
    expect(board.problem.marks).toContainEqual(
      expect.objectContaining({ kind: 'label', text: 'A', corner: 3, at: [1.5, 1.5] }),
    );
    expect(board.solution.marks).toHaveLength(42);
    const drawing = draw(board, defaults, true);
    expect(drawing.width / pt).toBeCloseTo(84);
    expect(drawing.layers[1].items).toHaveLength(1);
    expect(drawing.layers[1].items[0]).toMatchObject({
      type: 'path',
      role: 'edge',
      closed: true,
      width: 1.5,
      points: expect.arrayContaining([[10 * pt, 10 * pt]]),
    });
    expect(draw(board, { ...defaults, joinLines: false }, true).layers[1].items).toHaveLength(42);
    const grid = drawing.layers[0].items.find((i) => i.role === 'grid');
    if (grid?.type !== 'path') throw Error();
    expect(grid.dash![0] + grid.dash![1]).toBeCloseTo(2 * pt);
    expect(grid.dash![0] + grid.width).toBeCloseTo(defaults.dash);
    expect(grid.dash![2]).toBeCloseTo(grid.dash![0] / 2);
  });

  it('keeps outside clues, cell centers, vertex edges, grey fills and notes distinct', () => {
    const board = importBoard(
      url(
        {
          number: { 8: ['ア', 1, '1'] },
          surface: { 14: 3 },
          lineE: { '43,44': 2 },
          symbol: { 21: [1, 'circle_M', 1] },
        },
        { line: { '14,15': 3 }, surface: { 20: 1 }, number: { 21: ['漢', 2, '1'] } },
      ),
    );
    expect(board.problem.marks).toContainEqual(expect.objectContaining({ at: [0.5, -0.5], text: 'ア' }));
    expect(board.problem.marks).toContainEqual({
      kind: 'edge',
      points: [
        [0, 0],
        [1, 0],
      ],
    });
    expect(board.solution.marks).toContainEqual({
      kind: 'center',
      points: [
        [0.5, 0.5],
        [1.5, 0.5],
      ],
    });
    const drawing = draw(board, { ...defaults, ...presetChanges('words') }, true);
    expect(drawing.height / pt).toBeCloseTo(28);
    expect(drawing.layers[0].items).toContainEqual(
      expect.objectContaining({ type: 'circle', radius: 0.35 * 8 * pt }),
    );
    expect(drawing.layers[0].items).toContainEqual(expect.objectContaining({ type: 'fill', k: 20 }));
    expect(drawing.layers[1].items).toContainEqual(expect.objectContaining({ type: 'fill', k: 60 }));
    expect(drawing.layers[1].items).toContainEqual(
      expect.objectContaining({ type: 'path', k: 100, opacity: 60 }),
    );
    expect(draw(board, defaults, false).layers).toHaveLength(1);
  });

  it('keeps white digits visible on black Penpa+ circles', () => {
    const board = importBoard(url({ symbol: { 14: [2, 'circle_M', 1] }, number: { 14: ['4', 4, '1'] } }));
    const { items } = draw(board, defaults, false).layers[0];
    expect(items).toContainEqual(expect.objectContaining({ type: 'circle', k: 100 }));
    expect(items).toContainEqual(expect.objectContaining({ type: 'text', text: '４', k: 0, outline: 0 }));
  });

  it('traces a cut-out perimeter without drawing grid lines through the missing cell', () => {
    const board = importBoard(url({}, {}, '[14,1,5]'));
    const { items } = draw(board, defaults, false).layers[0];
    expect(items.filter((item) => item.role === 'grid' && item.subgroups?.length === 2)).toHaveLength(2);
    const frame = items.find((item) => item.role === 'frame');
    if (frame?.type !== 'path') throw Error();
    expect(frame.closed).toBe(true);
    expect(frame.points).toHaveLength(8);
    expect(frame.points).not.toContainEqual([18 * pt, 18 * pt]);
  });

  it('treats erased openings like removed cells, leaving enclosed erasures inside', () => {
    const erased = (deletelineE: object) => importBoard(url({ deletelineE }));
    const corner = erased({ '51,57': 1, '57,56': 1 });
    expect(corner.problem.issues).toEqual([]);
    expect(corner.missing).toEqual(new Set([3]));
    expect(draw(corner, defaults, false)).toEqual(
      draw(importBoard(url({}, {}, '[14,1,5]')), defaults, false),
    );
    // A second cell is reachable only through the first one.
    expect(erased({ '50,56': 1, '51,57': 1 }).missing).toEqual(new Set([2, 3]));
    const inner = erased({ '50,44': 1 });
    expect(inner.missing?.size).toBe(0);
    const items = draw(inner, defaults, false).layers[0].items;
    expect(items.filter((i) => i.subgroups?.[0] === 'column')).toHaveLength(1);
    expect(items.filter((i) => i.subgroups?.[0] === 'row')).toHaveLength(2);
    expect(erased({ '43,50': 1 }).problem.issues).toEqual([{ name: 'deletelineE', count: 1 }]);
  });

  it('uses replacement borders as barriers and paints the cut-out rim only once', () => {
    const board = importBoard(
      url(
        {
          deletelineE: { '51,57': 1, '56,57': 1, '50,56': 1 },
          freelineE: { '44,56': 2 },
        },
        { lineE: { '50,56': 3 } },
      ),
    );
    expect(board.missing).toEqual(new Set([3]));
    const layers = draw(board, defaults, true).layers;
    const x = 2 * pt,
      mid = x + 8 * pt,
      far = x + 16 * pt;
    expect(layers[0].items.filter((i) => i.role === 'edge')).toMatchObject([
      {
        points: [
          [mid, x],
          [mid, mid],
        ],
      },
    ]);
    expect(layers[1].items).toMatchObject([
      {
        role: 'edge',
        points: [
          [mid, mid],
          [mid, far],
        ],
      },
    ]);
  });

  it('places the frame outside even with internal borders in both editions', () => {
    const board = importBoard(url({ lineE: { '44,50': 2 } }, { lineE: { '49,50': 3 } }));
    const settings = { ...suggestedSettings(board), dashed: false, frame: 3, grid: 0.6 };
    const outside = draw(board, settings, true);
    expect(outside.layers[0]).toEqual(draw(board, settings, false).layers[0]);
    const items = outside.layers[0].items;
    const groups = groupItems(items).groups;
    const rim = groups.get('frame')!;
    expect(rim.groups.size).toBe(0);
    expect(rim.items).toHaveLength(2);
    expect([...groups.get('grid')!.groups.keys()]).toEqual(['row', 'column']);
    const [perimeter, frame] = rim.items;
    const x = 2 * pt;
    const far = x + 16 * pt;
    expect(frame).toMatchObject({
      closed: true,
      width: 3,
      points: [
        [x - 1.5, x - 1.5],
        [far + 1.5, x - 1.5],
        [far + 1.5, far + 1.5],
        [x - 1.5, far + 1.5],
      ],
    });
    expect(perimeter).toMatchObject({
      role: 'frame',
      width: 0.6,
      points: [
        [x, x],
        [far, x],
        [far, far],
        [x, far],
      ],
    });
    const mid = x + 8 * pt;
    expect(items.find((i) => i.role === 'edge')).toMatchObject({
      points: [
        [mid, x],
        [mid, mid],
      ],
    });
    expect(outside.layers[1].items.find((i) => i.role === 'edge')).toMatchObject({
      points: [
        [x, mid],
        [mid, mid],
      ],
    });
    const thin = draw(board, { ...settings, gridFrame: true }, true).layers[0].items;
    expect(thin.find((i) => i.role === 'frame')).toMatchObject({
      width: 0.6,
      points: [
        [x, x],
        [far, x],
        [far, far],
        [x, far],
      ],
    });
    expect(thin.filter((i) => i.role === 'frame')).toHaveLength(1);
  });

  it('does not clip an outside frame at zero margin, including on cut-outs and holes', () => {
    const settings = { ...defaults, margin: 0, frame: 4 };
    const board = importBoard(url({}, {}, '[14,1,5]'));
    const drawing = draw(board, settings, false);
    const step = 8 * pt;
    expect(drawing.width).toBeCloseTo(2 * step + 8);
    const frame = drawing.layers[0].items.find(
      (i) => i.role === 'frame' && i.type === 'path' && i.width === settings.frame,
    );
    expect(frame).toMatchObject({
      closed: true,
      points: expect.arrayContaining([
        [2, 2],
        [step + 6, step + 6],
        [2 * step + 6, 2],
      ]),
    });
    const hole = draw({ ...board, rows: 3, cols: 3, missing: new Set([4]) }, settings, false);
    const frames = groupItems(hole.layers[0].items).groups.get('frame')!.items;
    expect(frames).toHaveLength(4);
    expect(frames).toContainEqual(
      expect.objectContaining({
        points: expect.arrayContaining([
          [step + 6, step + 6],
          [2 * step + 2, 2 * step + 2],
        ]),
      }),
    );
    const diagonal = draw(importBoard(url({}, {}, '[14,7]')), settings, false);
    const paths = diagonal.layers[0].items.filter((i) => i.type === 'path' && i.role === 'frame');
    expect(paths).toHaveLength(2);
    expect(paths[1]).toMatchObject({
      closed: true,
      points: expect.arrayContaining([
        [step + 6, step + 2],
        [step + 2, step + 6],
      ]),
    });
  });

  it('draws symbols and keeps arrow, compass and Tapa numbers as text', () => {
    const board = importBoard(
      url(
        {
          symbol: { 14: [2, 'compass', 1], 21: [1, 'kakuro', 2], 86: [1, 'circle_S', 1] },
          numberS: { 344: ['3', 1], 229: ['12', 4] },
          number: { 15: ['2_1', 1, '2'], 20: ['112', 1, '4'] },
        },
        { symbol: { 14: [2, 'star', 1] } },
      ),
    );
    expect(board.problem.issues).toEqual([]);
    expect(board.problem.marks).toContainEqual(expect.objectContaining({ kind: 'circle', at: [0.5, 1] }));
    const [problem, solution] = draw(board, defaults, true).layers;
    expect(
      problem.items
        .filter((i) => i.type === 'text')
        .map((i) => i.text)
        .sort(),
    ).toEqual(['１', '１', '１２', '２', '２', '３']);
    expect(problem.items).toContainEqual(expect.objectContaining({ role: 'kakuro', type: 'path', k: 0 }));
    expect(solution.items).toContainEqual(expect.objectContaining({ role: 'star', filled: true }));
  });

  it('sets an editable digit style for each layout and keeps non-numeric text plain', () => {
    const board = importBoard(
      url(
        {
          number: { 14: ['１２', 1, '1'], 15: ['４_１', 1, '2'], 20: ['A', 1, '1'], 21: ['1?', 1, '4'] },
          numberS: { 344: ['３', 1], 229: ['12', 4] },
        },
        { number: { 20: ['7', 1, '1'] }, surface: { 14: 1 } },
      ),
    );
    expect(board.problem.issues).toEqual([]);
    const texts = (s: typeof defaults) =>
      draw(board, s, true)
        .layers.flatMap((l) => l.items)
        .filter((i) => i.type === 'text');
    const auto = texts(defaults);
    const find = (role: string) => auto.find((i) => i.role === role)!;
    expect(find('clue')).toMatchObject({ text: '１２', outline: 0.2 });
    expect(find('clue').spacing).toBeCloseTo(-0.32 * find('clue').size);
    expect(auto.filter((item) => item.text === '１２')).toHaveLength(2);
    expect(find('compass-digits')).toMatchObject({ text: '３', outline: 0 });
    expect(find('corner-digits').outline).toBeCloseTo(find('corner-digits').size * 0.054);
    expect(find('arrow').outline).toBeCloseTo(find('arrow').size * 0.0125);
    expect(find('tapa').outline).toBeCloseTo(find('tapa').size * 0.01);
    expect(find('letters').outline).toBeUndefined();
    expect(auto.find((i) => i.text === '？' || i.text === '?')?.outline).toBeUndefined();
    const manual = texts(updateSettings(defaults, { fullWidthDigits: false, digitOutline: 0.42 }));
    expect(manual.filter((i) => /^\d+$/.test(i.text))).toHaveLength(6);
    for (const run of manual) {
      if (/^\d+$/.test(run.text)) expect(run).toMatchObject({ outline: 0.42, spacing: 0 });
      else expect(run.outline).toBeUndefined();
    }
  });

  it('follows cell size until the outline is set manually and migrates legacy layouts', () => {
    const writing = suggestedSettings(importBoard(url({}, { number: { 14: ['4', 1, '1'] } })));
    expect(writing).toMatchObject({ fullWidthDigits: true, autoDigitOutline: true, digitOutline: 0.25 });
    expect(updateSettings(writing, { cell: 12 }).digitOutline).toBe(0.3);
    expect(updateSettings(defaults, presetChanges('write')).digitOutline).toBe(0.25);
    const off = updateSettings(writing, { digitOutline: 0 });
    expect(updateSettings(off, { cell: 8 })).toMatchObject({ autoDigitOutline: false, digitOutline: 0 });
    expect(updateSettings(off, { autoDigitOutline: true }).digitOutline).toBe(0.25);
    const legacy = {
      ...defaults,
      digitOutline: undefined,
      autoDigitOutline: undefined,
      fullWidthDigits: undefined,
    };
    expect(parseSettings(JSON.stringify({ version: 1, settings: legacy }))).toMatchObject({
      digitOutline: 0,
      autoDigitOutline: false,
      fullWidthDigits: false,
    });
  });

  it('keeps circle clues visible over answer fills and lines', () => {
    const board = importBoard(
      url(
        { symbol: { 14: [2, 'circle_M', 1], 15: [3, 'circle_M', 1] } },
        { surface: { 14: 1 }, line: { '15,21': 3 } },
      ),
    );
    const drawing = draw(board, defaults, true);
    expect(paintOrder(drawing).map((l) => l.name)).toEqual(['solution', 'problem']);
    expect(drawing.layers[1].items.map((i) => i.role)).toEqual(['shade', 'center']);
    expect(drawing.layers[0]).toEqual(draw(board, defaults, false).layers[0]);
  });

  it('accounts for intermediate cells of a long line in either direction', () => {
    for (const key of ['13,15', '15,13']) {
      const board = importBoard(
        url({ numberS: { 345: ['2', 1], 346: ['1', 1], 344: ['3', 1] } }, { freeline: { [key]: 3 } }),
      );
      const [stroke] = draw(board, defaults, true).layers[1].items;
      if (stroke.type !== 'path') throw Error();
      expect(stroke.moves?.size).toBe(2);
      expect(stroke.points).toHaveLength(6);
      const circle = importBoard(url({ symbol: { 14: [1, 'circle_M', 1] } }, { freeline: { [key]: 3 } }));
      expect(draw(circle, defaults, true).problemOnTop).toBe(true);
    }
  });

  it('imports black ships and reports unsupported ship variants and invalid records', () => {
    const board = importBoard(fleet);
    expect(board.problem.issues).toEqual([{ name: 'symbol', count: 16 }]);
    expect(board.problem.marks).toHaveLength(8);
    expect(board.solution.issues).toEqual([]);
    expect(board.solution.marks).toHaveLength(8);
    expect(importBoard(url({}, { lineE: { '14,15': 1 } })).solution.issues).toEqual([
      { name: 'lineE', count: 1 },
    ]);
    expect(() => importBoard(url({}, {}, '[14,0]'))).toThrow('print.error.position');
    expect(() => importBoard(url({}, {}, '[14,2]'))).toThrow('print.error.position');
    expect(() => importBoard(url({}, {}, '[]'))).toThrow();
    expect(() => importBoard('not a URL')).toThrow();
    expect(() => importBoard(sample.slice(0, 100))).toThrow();
  });

  it('keeps labels visible over dark answer cells and can lighten the perimeter under a loop', () => {
    const board = importBoard(
      url({ numberS: { 203: ['ア', 1] } }, { surface: { 14: 1 }, lineE: { '43,44': 2 } }),
    );
    const { layers } = draw(board, { ...defaults, gridFrame: true }, true);
    expect(layers[0].items).toContainEqual(expect.objectContaining({ role: 'frame', k: 60, width: 0.4 }));
    expect(layers[0].items).toContainEqual(expect.objectContaining({ role: 'label', text: 'ア', k: 100 }));
    expect(layers[1].items.map((i) => i.role)).toEqual(['shade', 'edge']);
  });

  it('matches type size to writing space, retaining manual sizes and saved settings', () => {
    const writing = suggestedSettings(importBoard(url({}, { number: { 14: ['3', 1, '1'] } })));
    expect(writing).toMatchObject({ preset: 'write', cell: 10, clueSize: 21 });
    expect(suggestedSettings(importBoard(url({}, { number: { 14: ['山', 1, '1'] } })))).toMatchObject({
      cell: 12,
      clueSize: 25,
    });
    expect(suggestedSettings(importBoard(url({}, { lineE: { '43,44': 3 } })))).toMatchObject({
      preset: 'block',
      cell: 8,
      clueSize: 17,
    });
    expect(suggestedSettings(importBoard(sample)).preset).toBe('loop');
    expect(updateSettings(defaults, presetChanges('write'))).toMatchObject({ cell: 10, clueSize: 21 });
    expect(updateSettings(writing, { cell: 8 }).clueSize).toBe(17);
    expect(updateSettings({ ...writing, clueSize: 15 }, { cell: 8 }).clueSize).toBe(15);
    expect(updateSettings(defaults, { ...writing, clueSize: 13 }).clueSize).toBe(13);
  });

  it('keeps clues and answers centred regardless of corner labels', () => {
    const question = { number: { 14: ['4', 1, '1'], 15: ['ア', 1, '1'] } };
    const solution = { number: { 20: ['4', 1, '1'], 21: ['カ', 1, '1'] } };
    const numberS = { 200: ['A', 1], 207: ['B', 1], 226: ['C', 1], 231: ['D', 1] };
    const plain = importBoard(url(question, solution));
    const labelled = importBoard(url({ ...question, numberS }, solution));
    const settings = suggestedSettings(plain);
    const layers = draw(labelled, settings, true).layers;
    const reference = draw(plain, settings, true).layers;
    expect(layers[0].items.filter((item) => item.role === 'label')).toHaveLength(4);
    for (const [i, layer] of layers.entries()) {
      expect(layer.items.filter((item) => item.role !== 'label')).toEqual(reference[i].items);
    }
  });

  it('distinguishes written answers from givens in playable cells only', () => {
    const answer = { number: { 15: ['2', 1, '1'] } };
    const mixed = importBoard(url({ number: { 14: ['A', 1, '1'] } }, answer));
    expect(suggestedSettings(mixed)).toMatchObject({ clueK: 100, solutionK: 60, solutionSize: 21 });
    expect(suggestedSettings({ ...mixed, missing: new Set([0]) }).solutionK).toBe(100);
    expect(suggestedSettings(importBoard(url({ number: { 13: ['A', 1, '1'] } }, answer))).solutionK).toBe(100);
    expect(suggestedSettings(importBoard(url({ numberS: { 203: ['A', 1] } }, answer))).solutionK).toBe(100);
  });

  it('keeps clue and solution text independent, with white text and corner labels preserved', () => {
    const board = importBoard(url(
      { number: { 14: ['1', 1, '1'] } },
      { number: { 15: ['2', 1, '1'], 20: ['B', 1, '1'], 21: ['3', 4, '1'] }, numberS: { 203: ['A', 1] } },
    ));
    const settings = updateSettings(suggestedSettings(board), {
      clueK: 88, solutionK: 45, solutionFont: 'IPAexMincho', solutionSize: 16,
    });
    const [problem, solution] = draw(board, settings, true).layers;
    expect(problem.items.find((i) => i.type === 'text')).toMatchObject({ k: 88, font: 'IPAexGothic', size: 21 });
    const text = solution.items.filter((i) => i.type === 'text');
    for (const value of ['２', 'B']) {
      expect(text.find((i) => i.text === value)).toMatchObject({ k: 45, font: 'IPAexMincho', size: 16 });
    }
    expect(text.find((i) => i.text === '３')?.k).toBe(0);
    expect(text.find((i) => i.text === 'A')).toMatchObject({ k: 100, size: 9 });
    expect(updateSettings(settings, { cell: 12 })).toMatchObject({ clueSize: 25, solutionSize: 16 });
    expect(updateSettings({ ...settings, clueSize: 14, solutionSize: 21 }, { cell: 8 }))
      .toMatchObject({ clueSize: 14, solutionSize: 17 });
  });

  it('fits circled digits and preserves the dash phase across editable cell edges', () => {
    const board = importBoard(
      url({
        symbol: { 14: [1, 'circle_M', 1], 15: [1, 'circle_M', 1] },
        number: { 14: ['4', 1, '1'], 15: ['12', 1, '1'] },
      }),
    );
    const { items } = draw(board, { ...defaults, align: false }, false).layers[0];
    const [single, pair] = items.filter((i) => i.type === 'text');
    expect(single.size).toBeLessThan(defaults.clueSize);
    expect(pair).toMatchObject({ text: '１２', size: single.size, scaleX: 0.85 });
    const segments = items.filter((i) => i.type === 'path' && i.subgroups?.[1] === 'r0');
    expect(segments).toHaveLength(2);
    expect(segments[1]).toMatchObject({ dash: [2, 3.5, (8 * pt) % 5.5] });
  });

  it('fits longer clues and arrow digits by width without lowering their height', () => {
    const board = importBoard(url({
      number: { 14: ['123', 1, '1'], 15: ['88', 1, '1'], 20: ['3_0', 1, '2'], 21: ['12_0', 1, '2'] },
    }));
    const items = draw(board, defaults, false).layers[0].items;
    const [long, pair, arrow, wideArrow] = items.filter((i) => i.type === 'text');
    expect(long.size).toBe(defaults.clueSize);
    expect(pair.size).toBe(defaults.clueSize);
    expect(long.scaleX).toBeLessThan(pair.scaleX!);
    expect(pair.scaleX).toBeLessThan(1);
    expect(wideArrow.size).toBe(arrow.size);
    expect(wideArrow.scaleX).toBeLessThan(1);
  });

  it('draws round ends on grids, given borders, and both kinds of solution line', () => {
    const board = importBoard(
      url({ lineE: { '44,50': 2 } }, { lineE: { '50,56': 3 }, line: { '14,21': 3 } }),
    );
    const [problem, answer] = draw(board, defaults, true).layers;
    for (const [layer, role] of [[problem, 'grid'], [problem, 'edge'], [answer, 'edge'], [answer, 'center']] as const) {
      expect(layer.items.find((i) => i.role === role)).toMatchObject({ roundCap: true });
    }
    expect(problem.items.filter((i) => i.role === 'frame').at(-1)).toMatchObject({ join: 'miter' });
  });

  it('defaults all arrows to short and respects saved styles without changing direction or text', () => {
    const glyph = importBoard(url({ number: { 14: ['↘', 1, '1'] } }));
    const symbol = importBoard(url({ symbol: { 14: [6, 'arrow_S', 1] } }));
    const style = suggestedSettings(glyph);
    expect(style.arrowStyle).toBe('short');
    const solution = importBoard(url({}, { number: { 14: ['↘', 1, '1'] } }));
    expect(suggestedSettings(solution)).toMatchObject({ preset: 'symbol', arrowStyle: 'short', cell: 8 });
    expect(draw(glyph, style, false)).toEqual(draw(symbol, style, false));
    const mixed = importBoard(url({ number: { 14: ['↘', 1, '1'], 15: ['2_0', 1, '2'] } }));
    expect(suggestedSettings(mixed).arrowStyle).toBe('short');
    for (const arrowStyle of ['long', 'short'] as const) {
      const { items } = draw(mixed, { ...style, arrowStyle }, false).layers[0];
      const arrows = items.filter((i) => i.type === 'path' && i.role === 'arrow');
      expect(arrows).toHaveLength(4);
      const [diagonal, head, up] = arrows;
      expect(diagonal.roundCap).toBe(arrowStyle === 'short');
      expect(head.filled).toBe(true);
      expect(head.subgroups).toEqual(diagonal.subgroups);
      expect(diagonal.points[0][0]).toBeLessThan(diagonal.points[1][0]);
      expect(diagonal.points[0][1]).toBeLessThan(diagonal.points[1][1]);
      expect(up.points[0][1]).toBeGreaterThan(up.points[1][1]);
      expect(items.filter((i) => i.type === 'text').map((i) => i.text)).toEqual(['２']);
    }
  });

  it('validates shared print settings', () => {
    const load = (patch: object) =>
      parseSettings(JSON.stringify({ version: 1, settings: { ...defaults, ...patch } }));
    expect(load({})).toEqual(defaults);
    expect(load({
      clueFont: 'IPAexMincho', clueSize: 19, clueK: 80,
      solutionFont: undefined, solutionSize: undefined, solutionK: undefined,
    })).toMatchObject({ solutionFont: 'IPAexMincho', solutionSize: 19, solutionK: 80 });
    expect(() => load({ solutionFont: 'constructor' })).toThrow();
    expect(() => load({ solutionSize: 0 })).toThrow();
    expect(() => load({ solutionK: 101 })).toThrow();
    expect(load({ pdfGrouping: undefined })).toEqual(defaults);
    expect(load({ arrowStyle: undefined })).toEqual(defaults);
    expect(load({ arrowStyle: 'long' }).arrowStyle).toBe('long');
    expect(() => load({ arrowStyle: 'other' })).toThrow();
    expect(load({ pdfGrouping: 'layers' }).pdfGrouping).toBe('layers');
    expect(() => load({ pdfGrouping: 'other' })).toThrow();
    expect(load({ framePosition: 'center' })).toEqual(defaults);
    expect(load({ framePosition: 'outside' })).toEqual(defaults);
    expect(() => load({ framePosition: 'other' })).toThrow();
    expect(() => load({ digitOutline: -0.1 })).toThrow();
    expect(() => load({ digitOutline: 2.1 })).toThrow();
    expect(() => load({ autoDigitOutline: 1 })).toThrow();
    expect(() => load({ fullWidthDigits: 'true' })).toThrow();
    expect(() => load({ cell: 0 })).toThrow();
    expect(() => load({ labelFont: 'constructor' })).toThrow();
    expect(() => load({ frameK: 101 })).toThrow();
    expect(presetChanges('block')).toMatchObject({ dashed: true, edge: 2 });
  });
});

it('writes a named Form XObject per visible layer and embeds only the relevant text', async () => {
  const board = importBoard(
    url(
      {
        number: { 14: ['カ', 1, '1'], 15: ['12', 4, '1'], 20: ['2_0', 1, '2'], 21: ['1_2', 1, '2'] },
        surface: { 20: 3 },
        symbol: { 15: [1, 'circle_M', 1] },
      },
      { numberS: { 207: ['ア', 1] }, surface: { 14: 1 }, line: { '14,15': 3 } },
    ),
  );
  for (const answer of [true, false]) {
    const bytes = await makePdf(
      draw(board, { ...defaults, ...presetChanges('words') }, answer),
      async (path) => readFileSync('public' + path),
    );
    const doc = await PDFDocument.load(bytes);
    const dict = doc.getPage(0).node.Resources()!;
    function lookup(resources: PDFDict, name: string) {
      return resources.lookup(PDFName.of('XObject'), PDFDict).lookup(PDFName.of(name), PDFRawStream);
    }
    function child(form: PDFRawStream, name: string) {
      const nested = lookup(form.dict.lookup(PDFName.of('Resources'), PDFDict), name);
      expect(nested.dict.has(PDFName.of('OC'))).toBe(false);
      return nested;
    }
    const stream = (form: PDFRawStream) => new TextDecoder().decode(decodePDFRawStream(form).decode());
    const problem = lookup(dict, 'problem');
    expect(problem.dict.has(PDFName.of('OC'))).toBe(true);
    expect(dict.lookup(PDFName.of('XObject'), PDFDict).has(PDFName.of('solution'))).toBe(answer);
    expect(stream(problem)).toContain('0 0 0 0.2 k');
    expect(stream(problem)).toContain('BT /IPAexGothic');
    expect(stream(problem)).not.toContain('2 Tr');
    const digits = stream(problem);
    expect(digits).toMatch(/-[0-9.]+ Tc/);
    expect(digits).toContain('85 Tz');
    expect(digits).not.toContain('2 Tr'); // circled
    expect(stream(child(child(problem, 'arrow'), 'digits'))).toMatch(
      /0 0 0 1 K [0-9.]+ w 1 j BT .* 2 Tr 0 0 0 1 k .* Tj ET Q/,
    );
    const grid = child(problem, 'grid');
    // A 2x2 grid has just one internal row and one column. There is no
    // reason to wrap the two paths in both row and r0 (or column and c0).
    for (const axis of ['row', 'column']) {
      const group = child(grid, axis);
      expect(stream(group).match(/ l S Q/g)).toHaveLength(2);
      expect(stream(group).match(/1 J/g)).toHaveLength(2);
      expect(stream(group)).not.toContain(' Do ');
    }
    const frame = child(problem, 'frame');
    expect(stream(problem).match(/\/frame Do/g)).toHaveLength(1);
    expect(stream(frame).match(/h S Q/g)).toHaveLength(2);
    expect(stream(frame)).not.toContain(' Do ');
    expect(stream(grid)).not.toMatch(/perimeter|frame|h S Q/);
    expect(stream(problem)).not.toContain('h S Q');
    const arrow = child(problem, 'arrow');
    expect(stream(child(arrow, 'digits')).match(/BT /g)).toHaveLength(2);
    const arrows = child(arrow, 'arrows');
    for (const key of ['arrow0', 'arrow1']) {
      const strokes = stream(child(arrows, key));
      expect(strokes).toContain('1 J');
      expect(strokes.match(/ S Q/g)).toHaveLength(1);
      expect(strokes.match(/h f Q/g)).toHaveLength(1);
      expect(strokes).not.toContain('BT ');
    }
    if (answer) {
      const solution = lookup(dict, 'solution');
      expect(solution.dict.has(PDFName.of('OC'))).toBe(true);
      expect(stream(solution)).toContain('0 0 0 0.6 k');
      expect(stream(solution)).toContain('/Opacity gs');
    }
    expect(Buffer.from(bytes).includes(Buffer.from('IPAexMincho'))).toBe(answer);
  }
});

it('keeps compass digits and frame out of the answer, including in the PDF layer streams', async () => {
  const board = importBoard(
    url(
      { symbol: { 14: [2, 'compass', 1] }, numberS: { 345: ['3', 1] } },
      { line: { '14,15': 3, '15,21': 3, '20,21': 3, '14,20': 3 } },
    ),
  );
  const drawing = draw(board, { ...defaults, pdfGrouping: 'none' }, true);
  const solution = drawing.layers[1];
  expect(solution.items).toHaveLength(1);
  expect(solution.items[0]).toMatchObject({ role: 'center', type: 'path', closed: false });
  expect(drawing.layers[0]).toEqual(draw(board, defaults, false).layers[0]);
  const bytes = await makePdf(drawing, async (path) => readFileSync('public' + path));
  const page = (await PDFDocument.load(bytes)).getPage(0).node;
  const resources = page.Resources()!;
  expect(resources.has(PDFName.of('XObject'))).toBe(false);
  expect(
    resources
      .lookup(PDFName.of('Properties'), PDFDict)
      .keys()
      .map((k) => k.toString()),
  ).toEqual(['/problem', '/solution']);
  const data = new TextDecoder().decode(
    decodePDFRawStream(page.lookup(PDFName.of('Contents'), PDFRawStream)).decode(),
  );
  const [problem, answer] = data.split('/OC /solution BDC');
  expect(problem.match(/ BT /g)).toHaveLength(1);
  expect(answer).not.toMatch(/ BT | h S | re | W | Do /);
  expect(answer.match(/ S Q/g)).toHaveLength(1);
  expect(answer.match(/ l /g)?.length).toBeGreaterThan(1);
  expect(data.match(/EMC/g)).toHaveLength(2);
});

it('only wraps the two layers when grouping by layer', async () => {
  const board = importBoard(url({ number: { 14: ['1', 1, '1'] } }, { lineE: { '44,50': 2 } }));
  const drawing = draw(board, { ...defaults, pdfGrouping: 'layers' }, true);
  const bytes = await makePdf(drawing, async (path) => readFileSync('public' + path));
  const resources = (await PDFDocument.load(bytes)).getPage(0).node.Resources()!;
  const forms = resources.lookup(PDFName.of('XObject'), PDFDict);
  expect(forms.keys().map((k) => k.toString())).toEqual(['/problem', '/solution']);
  for (const key of forms.keys()) {
    const form = forms.lookup(key, PDFRawStream);
    expect(form.dict.lookup(PDFName.of('Resources'), PDFDict).has(PDFName.of('XObject'))).toBe(false);
    if (key.toString() === '/solution') {
      const contents = new TextDecoder().decode(decodePDFRawStream(form).decode());
      expect(contents).not.toMatch(/ BT | h S | re /);
      expect(contents.match(/ S Q/g)).toHaveLength(1);
    }
  }
});

it('preserves the two top-level clips but omits a second clip for answer lines alone', async () => {
  const board = importBoard(url({}, { lineE: { '44,50': 2, '49,50': 2, '50,51': 2 } }));
  const drawing = draw(board, defaults, true);
  expect(drawing.pdfGrouping).toBe('nested');
  const bytes = await makePdf(drawing, async (path) => readFileSync('public' + path));
  const page = (await PDFDocument.load(bytes)).getPage(0).node;
  const forms = page.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  expect(forms.keys().map((key) => key.toString())).toEqual(['/problem', '/solution']);
  const solution = forms.lookup(PDFName.of('solution'), PDFRawStream);
  expect(solution.dict.has(PDFName.of('OC'))).toBe(true);
  expect(solution.dict.lookup(PDFName.of('Resources'), PDFDict).has(PDFName.of('XObject'))).toBe(false);
  const data = new TextDecoder().decode(decodePDFRawStream(solution).decode());
  expect(data.match(/ l S Q/g)).toHaveLength(3);
});
