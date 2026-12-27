import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { standardSamples } from './fixtures/native-samples';
import { point } from './canvas-point';

type Position = { x: number; y: number };
type Preset = {
  format: string;
  mode: string;
  board: {
    state: {
      answer: { symbols: Record<string, { cellId: string; pointType: string; symbolType: string }>; numbers: Record<string, { cellId: string; value: string }>; lines: Record<string, { edgeId: string }>; surfaces: Record<string, { cellId: string }> };
      problem: {
        surfaces: Record<string, { cellId: string }>;
        lines: Record<string, { edgeId: string; from?: string; to?: string }>;
        ruleParameters?: { curves?: {h:number; w:number; edges:number[]}[]; shapeBank?: string[]; clusterSize?: number; unlimitedFloors?: boolean };
        symbols: Record<string, { cellId: string; pointType: string; symbolType: string }>;
        numbers: Record<string, { cellId: string; value: string; direction?: number; clueShade?: 'black' | 'white' }>;
      };
    };
    constraintSettings: { currentSchemaId: string; savedInputModes: { play: string; edit: string } };
    topologySettings: { topology: {
      edges: [string, { startVertex: string; endVertex: string; midpoint: Position; adjacentCells: string[] }][];
      vertices: [string, { position: Position; adjacentCells: string[] }][];
      cells: [string, { center: Position }][];
    } };
  };
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const catalog = (page: Page) => expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
async function save(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save with rules').click()]);
  const buffer = await readFile(await file.path());
  const data: Preset = JSON.parse(buffer.toString('utf8'));
  expect(data.format).toBe('puzzle-kit/preset-board');
  return { data, buffer };
}
async function open(page: Page, buffer: Buffer) {
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'rule-board.json', mimeType: 'application/json', buffer,
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
});

test('a preset board keeps player progress, SDK input, tools and rule feedback after a reload', async ({ page, context, isMobile }) => {
  const packRequests: string[] = [];
  context.on('request', r => {
    const path = new URL(r.url()).pathname;
    if (/^\/rule-(catalog\.json|engine\/|tapa\/)/.test(path)) packRequests.push(path);
  });
  await page.goto('/rules/?source=presets&rule=rule-0030');
  await catalog(page);
  await expect(page.locator('[data-source=kit]')).toContainText('solver-kit');
  await button(page, 'Play example').click();
  await button(page, 'Editor').click();
  await button(page, 'Solve').click();
  const marks = page.locator('#puzzle-canvas .solver-layer polygon');
  await expect(marks.first()).toBeAttached();
  const cells = await marks.evaluateAll(nodes => nodes.map(node => {
    const box = (node as SVGGraphicsElement).getBBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }));
  expect(cells.length).toBeGreaterThan(1);
  await expect(button(page, 'Save with rules')).toBeDisabled();
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  const paint = async ({ x, y }: Position) => {
    const p = await point(page, x, y);
    if (isMobile) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  };
  await paint(cells[0]);
  await button(page, 'Undo').click();
  await button(page, 'Redo').click();
  const { data, buffer } = await save(page);
  expect(data.mode).toBe('play');
  expect(data.board.constraintSettings).toMatchObject({
    currentSchemaId: 'creek', savedInputModes: { edit: 'intersection-0', play: 'shade' },
  });
  expect(Object.values(data.board.state.answer.surfaces)).toHaveLength(1);
  await button(page, 'Back to rules').click();
  await page.reload();
  await catalog(page);
  const invalid = structuredClone(data);
  Object.values(invalid.board.state.answer.surfaces)[0].cellId = 'stale-cell';
  await open(page, Buffer.from(JSON.stringify(invalid)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(page, buffer);
  await expect(button(page, 'Player')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Undo')).toBeDisabled();
  const next = (await save(page)).data;
  expect(next.board.state).toEqual(data.board.state);
  expect(next.board.topologySettings).toEqual(data.board.topologySettings);
  expect(next.board.constraintSettings).toEqual(data.board.constraintSettings);
  await button(page, 'Check Answer').click();
  await expect(page.getByText('Incorrect', { exact: true })).toBeVisible();
  await button(page, 'Close').click();
  for (const cell of cells.slice(1)) await paint(cell);
  await button(page, 'Check Answer').click();
  await expect(page.getByText('Correct!', { exact: true }).first()).toBeVisible();
  await button(page, 'Close').click();
  const solved = (await save(page)).data;
  expect(Object.values(solved.board.state.answer.surfaces)).toHaveLength(cells.length);
  expect(solved.board.state.problem).toEqual(data.board.state.problem);
  expect(packRequests).toEqual([]);
});

test('change a Creek intersection without changing the adjacent answer, then undo', async ({ page }) => {
  await page.goto('/rules/?source=presets&rule=rule-0030');
  await catalog(page);
  await button(page, 'Play example').click();
  const start = (await save(page)).data;
  const hints = start.board.state.problem.symbols;
  const [id, first] = Object.entries(hints).find(([, s]) => s.symbolType !== 'vertex-count-0')!;
  const { vertices, cells } = start.board.topologySettings.topology;
  const [, vertex] = vertices.find(([key]) => key === first.cellId)!;
  const [key, { center }] = cells.find(([name]) => vertex.adjacentCells.includes(name))!;
  const cell = await point(page, center.x, center.y);
  await page.mouse.click(cell.x, cell.y);
  await button(page, 'Editor').click();
  const { data } = await save(page);
  expect(Object.values(data.board.state.answer.surfaces).map(s => s.cellId)).toEqual([key]);
  await page.getByRole('button', { name: /Vertex number .* 0$/ }).click();
  const p = await point(page, vertex.position.x, vertex.position.y);
  await page.mouse.click(p.x, p.y);
  const updated = (await save(page)).data.board.state;
  expect(updated.problem.symbols).toEqual({ ...hints, [id]: { ...first, symbolType: 'vertex-count-0' } });
  expect(updated.answer).toEqual(data.board.state.answer);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

test('switches between the catalog and local solver-kit presets without sharing a provider', async ({ page }) => {
  await page.goto('/rules/');
  await catalog(page);
  const enter = button(page, 'Standard puzzles');
  test.skip(!await enter.count() && !process.env.RULE_KIT_FULL_QA, 'Already running without a catalog or packs');
  const count = await page.locator('.rule-catalog li button').count();
  await enter.click();
  await catalog(page);
  await expect(page).toHaveURL(/source=presets/);
  await expect(page.locator('.rule-db-status')).toContainText(String(standardSamples.length));
  await expect(page.locator('[data-source=kit]')).toContainText('solver-kit');
  await page.reload();
  await catalog(page);
  await expect(page.locator('.rule-db-status')).toContainText(String(standardSamples.length));
  await button(page, 'Back to catalog').click();
  await catalog(page);
  await expect(page).not.toHaveURL(/source=presets/);
  await expect(page.locator('.rule-catalog li button')).toHaveCount(count);
});

test('a Yin-Yang given stays fixed in the player and changes in one editor action', async ({ page, isMobile }) => {
  await page.goto('/rules/?source=presets&rule=rule-0072');
  await catalog(page);
  await button(page, 'Play example').click();
  const { data } = await save(page);
  const before = data.board.state;
  const white = Object.values(before.problem.symbols).find(s => s.symbolType === 'circle')!;
  const [, { center }] = data.board.topologySettings.topology.cells.find(([key]) => key === white.cellId)!;
  const tap = async () => {
    const p = await point(page, center.x, center.y);
    if (isMobile) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  };
  await button(page, 'Shade').click();
  await tap();
  expect((await save(page)).data.board.state).toEqual(before);
  await button(page, 'Editor').click();
  await button(page, 'Black ●').click();
  await tap();
  const updated = (await save(page)).data.board.state;
  const sameCell = Object.values(updated.problem.symbols).filter(s => s.cellId === white.cellId);
  expect(sameCell.map(mark => mark.symbolType)).toEqual(['circle-filled']);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(before);
});

const presetEditor = async (page: Page, id: string) => {
  await page.goto('/rules/?source=presets&rule=' + id);
  await catalog(page);
  await button(page, 'Play example').click();
  await button(page, 'Editor').click();
  await expect(button(page, 'Solve')).toBeVisible();
};

async function tap(page: Page, mobile: boolean, at: Position) {
  const p = await point(page, at.x, at.y);
  // A popover over the board can swallow the next digit on small screens.
  await expect.poll(() => page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('svg')?.id, p))
    .toBe('puzzle-canvas');
  if (mobile) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

test('Kouchoku edits the same mark, connects distant vertices and restores a saved segment', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0079');
  const { board } = (await save(page)).data;
  const letters = Object.entries(board.state.problem.symbols).filter(([, m]) => m.symbolType === 'joint-A');
  const [symbol] = letters[0];
  const [a, b] = letters.map(([, mark]) => board.topologySettings.topology.vertices
    .find(([v]) => v === mark.cellId)![1].position);
  await page.getByRole('combobox', { name: 'Letter' }).selectOption('joint-Z');
  await tap(page, isMobile, a);
  const edit = (await save(page)).data.board.state;
  expect(edit.problem.symbols[symbol]).toEqual({ ...board.state.problem.symbols[symbol], symbolType: 'joint-Z' });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page, 'Player').click();
  const targets = page.locator('[data-marked-vertices] [role="button"]');
  await expect(targets).toHaveCount(6);
  await tap(page, isMobile, a);
  await tap(page, isMobile, b);
  const saved = await save(page);
  const lines = Object.values(saved.data.board.state.answer.lines);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ from: letters[0][1].cellId, to: letters[1][1].cellId,
    fromType: 'vertex', toType: 'vertex', lineTarget: 'edge' });
  expect(lines[0].edgeId).toBeUndefined();
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(targets).toHaveCount(6);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
  await tap(page, isMobile, b);
  await tap(page, isMobile, a);
  expect((await save(page)).data.board.state.answer.lines).toEqual({});
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Slalom turns a gate, erases its number first and keeps its position on reload', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0006');
  const { board } = (await save(page)).data;
  const original = board.state.problem.numbers;
  const [id, clue] = Object.entries(original).find(([, n]) => n.value === 'horizontal/3')!;
  const [, { center }] = board.topologySettings.topology.cells.find(([c]) => c === clue.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  await button(page, 'Vertical gate').click();
  await expect(page.locator('[data-slalom="vertical/3"]')).toHaveCount(1);
  if (isMobile) await button(page, 'Backspace').click();
  else await page.keyboard.press('Backspace');
  await expect(page.locator('[data-slalom="vertical"]')).toHaveCount(1);
  if (isMobile) await button(page, '8').click();
  else await page.keyboard.press('8');
  const saved = await save(page);
  expect(saved.data.board.state.problem.numbers).toEqual({ ...original, [id]: { ...clue, value: 'vertical/8' } });
  await button(page, 'Black square').click();
  await expect(page.locator('[data-slalom="wall"]')).toHaveCount(4);
  await expect(button(page, '8')).toBeDisabled();
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(page.locator('[data-slalom="vertical/8"]')).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Reflect Link turns a mirror without losing the length and erases the digits first', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0089');
  const { board } = (await save(page)).data;
  const original = board.state.problem.numbers;
  const [id, clue] = Object.entries(original).find(([, n]) => n.value === 'bend-rd/3')!;
  const [, { center }] = board.topologySettings.topology.cells.find(([c]) => c === clue.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  await button(page, 'Bottom left triangle').click();
  await expect(page.locator('[data-mirror="bend-ur/3"]')).toHaveCount(1);
  if (isMobile) await button(page, 'Backspace').click();
  else await page.keyboard.press('Backspace');
  await expect(page.locator('[data-mirror="bend-ur"]')).toHaveCount(1);
  if (isMobile) await button(page, '8').click();
  else await page.keyboard.press('8');
  const saved = await save(page);
  expect(saved.data.board.state.problem.numbers).toEqual({ ...original, [id]: { ...clue, value: 'bend-ur/8' } });
  await button(page, 'Crossing').click();
  await expect(page.locator('[data-mirror="junction"]')).toHaveCount(2);
  await expect(button(page, '8')).toBeDisabled();
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(page.locator('[data-mirror="bend-ur/8"]')).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Reflect Link keeps a cross on the correct edge after saving and reopening', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0089');
  const { board } = (await save(page)).data;
  const { edges } = board.topologySettings.topology;
  const printed = Object.values(board.state.problem.numbers).find(n => n.value === 'bend-dl/6')!;
  const [id, edge] = edges.find(([, e]) => e.adjacentCells.length === 2 && e.adjacentCells.includes(printed.cellId))!;
  await button(page, 'Player').click();
  await button(page, 'X Mark').click();
  await tap(page, isMobile, edge.midpoint);
  const saved = await save(page);
  expect(Object.values(saved.data.board.state.answer.symbols)).toEqual([
    expect.objectContaining({ cellId: id, pointType: 'edge', symbolType: 'cross' }),
  ]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await open(page, saved.buffer);
  await expect(button(page, 'X Mark')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('a Light and Shadow clue can change color and area independently', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0150');
  const original = (await save(page)).data.board;
  const [id, clue] = Object.entries(original.state.problem.numbers)
    .find(([, n]) => n.clueShade === 'white' && n.value === '1')!;
  const [, { center }] = original.topologySettings.topology.cells.find(([cell]) => cell === clue.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  await button(page, 'Black clue').click();
  const updated = (await save(page)).data.board.state.problem.numbers;
  expect(updated).toEqual({ ...original.state.problem.numbers, [id]: { ...clue, clueShade: 'black' } });
  await page.locator('footer').getByRole('button', { name: '2', exact: true }).click();
  const saved = await save(page);
  expect(saved.data.board.state.problem.numbers[id]).toMatchObject({ cellId: clue.cellId, value: '12', clueShade: 'black' });
  await expect(page.locator('[data-clue-shade=black][data-clue-value="12"]')).toHaveCount(1);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state.problem.numbers).toEqual(updated);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(original.state);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(page.locator('[data-clue-shade=black][data-clue-value="12"]')).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Dominion keeps the letter on the selected cell through keyboard and pad edits', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0412');
  const original = (await save(page)).data.board;
  const [id, clue] = Object.entries(original.state.problem.numbers).find(([, n]) => n.value === 'A')!;
  const [, { center }] = original.topologySettings.topology.cells.find(([cell]) => cell === clue.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  if (isMobile) await page.locator('footer').getByRole('button', { name: 'Z', exact: true }).tap();
  else await page.keyboard.press('z');
  const updated = (await save(page)).data.board.state.problem.numbers;
  expect(updated).toEqual({ ...original.state.problem.numbers, [id]: { ...clue, value: 'Z' } });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(original.state);
});

test('a Kropki dot belongs to the selected internal edge and retains its identity on recolor', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0070');
  const { data } = await save(page);
  const old = data.board.state.problem.symbols;
  const [id, dot] = Object.entries(old).find(([, s]) => s.symbolType === 'circle')!;
  const edge = data.board.topologySettings.topology.edges.find(([key]) => key === dot.cellId)![1];
  expect(edge.adjacentCells).toHaveLength(2);
  await button(page, 'Black dot').click();
  await tap(page, isMobile, edge.midpoint);
  const updated = (await save(page)).data.board.state.problem.symbols;
  expect(updated).toEqual({ ...old, [id]: expect.objectContaining({ cellId: dot.cellId,
    pointType: 'edge', symbolType: 'circle-filled' }) });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

for (const [name, rule, first, next, expected] of [
  ['Slant', 'rule-0113', 'Downward diagonal', 'Upward diagonal', 'diagonal-backslash'],
  ['Shakashaka', 'rule-0013', 'Upper left', 'Lower right', 'triangle-nw'],
  ['Slash Pack', 'rule-0517', 'White cell', 'Downward diagonal', 'triangle-white'],
] as const) {
  test(name + ' replaces a tile as one edit, preserving the printed clues and the saved target', async ({ page, isMobile }) => {
    await presetEditor(page, rule);
    const { data: { board } } = await save(page);
    const { numbers, symbols } = board.state.problem;
    const { cells, vertices } = board.topologySettings.topology;
    if (name === 'Slant') {
      const [id, clue] = Object.entries(symbols).find(([, s]) => s.symbolType !== 'vertex-count-0')!;
      const [, vertex] = vertices.find(([key]) => key === clue.cellId)!;
      await button(page, 'Vertex number (0–4) 0').click();
      await tap(page, isMobile, vertex.position);
      const updated = (await save(page)).data.board.state.problem.symbols;
      expect(updated).toEqual({ ...symbols, [id]: { ...clue, symbolType: 'vertex-count-0' } });
      await page.getByTitle('Undo', { exact: true }).first().click();
    }
    const [key, cell] = cells.find(([id]) => !Object.values(numbers).some(n => n.cellId === id))!;
    await button(page, 'Player').click();
    await button(page, first).click();
    const printed = Object.values(numbers)[0];
    if (printed) await tap(page, isMobile, cells.find(([id]) => id === printed.cellId)![1].center);
    await tap(page, isMobile, cell.center);
    const placed = (await save(page)).data.board.state;
    expect(placed.problem).toEqual(board.state.problem);
    expect(Object.values(placed.answer.symbols)).toEqual([
      expect.objectContaining({ cellId: key, pointType: 'cell', symbolType: expected }),
    ]);
    await button(page, next).click();
    await tap(page, isMobile, cell.center);
    const replaced = (await save(page)).data.board.state.answer.symbols;
    expect(Object.keys(replaced)).toEqual(Object.keys(placed.answer.symbols));
    expect(Object.values(replaced)[0].symbolType).not.toBe(expected);
    await button(page, 'Undo').click();
    const restored = await save(page);
    expect(restored.data.board.state).toEqual(placed);
    await button(page, 'Back to rules').click();
    await catalog(page);
    await open(page, restored.buffer);
    await expect(button(page, 'Player')).toHaveAttribute('aria-pressed', 'true');
    expect((await save(page)).data.board.state).toEqual(placed);
  });
}

for (const [name, rule] of [['Shakashaka', 'rule-0013'], ['Slash Pack', 'rule-0517']] as const) {
  test(name + ' edits the unknown clue without leaving a tile underneath', async ({ page, isMobile }) => {
    await presetEditor(page, rule);
    const { data: { board } } = await save(page);
    const [cellId, cell] = board.topologySettings.topology.cells.find(([id]) =>
      !Object.values(board.state.problem.numbers).some(n => n.cellId === id))!;
    await button(page, 'Player').click();
    await button(page, 'White cell').click();
    await tap(page, isMobile, cell.center);
    const before = (await save(page)).data.board.state;
    expect(Object.values(before.answer.symbols)).toHaveLength(1);
    await button(page, 'Editor').click();
    await button(page, 'Number').click();
    await tap(page, isMobile, cell.center);
    await button(page, '?').click();
    const { data, buffer } = await save(page);
    expect(data.board.state.answer.symbols).toEqual({});
    expect(Object.values(data.board.state.problem.numbers)).toContainEqual(expect.objectContaining({ cellId, value: '?' }));
    if (name === 'Shakashaka') {
      const walls = Object.values(data.board.state.problem.numbers).filter(n => n.value === '?');
      const rendered = page.locator('[data-black-clue="?"]');
      await expect(rendered).toHaveCount(walls.length);
      await expect(rendered.locator('text')).toHaveCount(0);
    }
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state).toEqual(before);
    await open(page, buffer);
    expect((await save(page)).data.board.state).toEqual(data.board.state);
  });
}

test('Doppelblock uses two sides, accepts zero and restores a block when a number is undone', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0167');
  const first = await save(page);
  const side = page.getByRole('combobox', { name: 'Side of grid' });
  const sum = page.getByRole('combobox', { name: 'Sum between blocks' });
  await expect(side.locator('option')).toHaveCount(2);
  await expect(sum).toHaveValue('4');
  await sum.selectOption('0');
  await side.selectOption('left');
  await expect(sum).toHaveValue('3');
  await side.selectOption('top');
  await expect(sum).toHaveValue('0');
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(first.data.board.state);
  await button(page, 'Solve').click();
  const blocks = page.locator('.solver-layer polygon');
  await expect(blocks).toHaveCount(10);
  const target = await blocks.first().evaluate(el => {
    const r = (el as SVGGraphicsElement).getBBox();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, target);
  const entered = (await save(page)).data.board.state;
  expect(Object.values(entered.answer.surfaces)).toHaveLength(1);
  await button(page, 'Number').click();
  await tap(page, isMobile, target);
  const keypad = page.locator('footer');
  await expect(keypad.getByRole('button', { name: '4', exact: true })).toHaveCount(0);
  const rewritten = (await save(page)).data.board.state;
  expect(Object.keys(rewritten.answer.surfaces)).toHaveLength(0);
  expect(Object.values(rewritten.answer.numbers).map(n => n.value)).toEqual(['1']);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(entered);
});

test('Japanese Sums reads top and left lists, constrains the digits and preserves both types of player entry', async ({ page, isMobile }) => {
  await presetEditor(page, 'japanese-sums');
  const range = page.getByRole('combobox', { name: 'Digit range' });
  const side = page.getByRole('combobox', { name: 'Side of grid' });
  const sum = page.getByRole('textbox', { name: 'Run sums' });
  const first = await save(page);
  await expect(range).toHaveValue('3');
  await expect(range.locator('option[value="2"]')).toHaveJSProperty('disabled', true);
  await expect(side.locator('option')).toHaveCount(2);
  await expect(sum).toHaveValue('?,3');
  await side.selectOption('left');
  await expect(sum).toHaveValue('6');
  const apply = button(page, 'Apply to board');
  for (const value of ['0', '1,*,2', '1,,2', '1,?,1,2']) {
    await sum.fill(value);
    await expect(apply).toBeDisabled();
  }
  await sum.fill('１、？、３');
  await apply.click();
  const left = page.locator('[data-clue-side="left"][data-clue-index="0"]');
  await expect(left).toHaveAttribute('aria-label', '1,?,3');
  await expect(page.locator('[data-clue-side="top"][data-clue-index="0"] text')).toHaveText(['?', '3']);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(left).toHaveAttribute('aria-label', '6');
  await range.selectOption('4');
  await button(page, 'Player').click();
  const given = Object.values(first.data.board.state.problem.numbers);
  const [[id, digit], [, block]] = first.data.board.topologySettings.topology.cells.filter(([key]) => !given.some(n => n.cellId === key));
  await button(page, 'Number').click();
  await tap(page, isMobile, digit.center);
  if (isMobile) await page.locator('footer').getByRole('button', { name: '4', exact: true }).tap();
  else await page.keyboard.press('4');
  await button(page, 'Shade').click();
  await tap(page, isMobile, block.center);
  const progress = await save(page);
  const answer = progress.data.board.state.answer;
  expect(Object.values(answer.numbers)).toMatchObject([{ cellId: id, value: '4' }]);
  expect(Object.values(answer.surfaces)).toHaveLength(1);
  await button(page, 'Editor').click();
  await expect(range.locator('option[value="3"]')).toHaveJSProperty('disabled', true);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, progress.buffer);
  await expect(page.locator('footer').getByText('Digit range 1–4')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(progress.data.board.state);
});

test('Easy as ABC changes the alphabet without hiding a given or a player letter', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0090');
  const first = await save(page);
  const set = page.getByRole('combobox', { name: 'Letters', exact: true });
  const letter = page.getByRole('combobox', { name: 'First letter', exact: true });
  await expect(set).toHaveValue('3');
  await expect(set.locator('option[value="2"]')).toHaveJSProperty('disabled', true);
  await set.selectOption('4');
  await letter.selectOption('D');
  await expect(set.locator('option[value="3"]')).toHaveJSProperty('disabled', true);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(letter).toHaveValue('A');
  await button(page, 'Player').click();
  await button(page, 'Letter').click();
  const given = Object.values(first.data.board.state.problem.numbers);
  const [id, cell] = first.data.board.topologySettings.topology.cells.find(([key]) => !given.some(n => n.cellId === key))!;
  await tap(page, isMobile, cell.center);
  if (isMobile) await page.locator('footer').getByRole('button', { name: 'D', exact: true }).tap();
  else await page.keyboard.press('d');
  const progress = await save(page);
  expect(Object.values(progress.data.board.state.answer.numbers)).toMatchObject([{ cellId: id, value: 'D' }]);
  await button(page, 'Editor').click();
  await expect(set.locator('option[value="3"]')).toHaveJSProperty('disabled', true);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, progress.buffer);
  await expect(page.locator('footer').getByText('Letters ABCD')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(progress.data.board.state);
});

test('the Skyscrapers editor changes one side without moving the opposite clue', async ({ page }) => {
  await presetEditor(page, 'rule-0059');
  const before = (await save(page)).data.board.state;
  const side = page.getByRole('combobox', { name: 'Side of grid' });
  const count = page.getByRole('combobox', { name: 'Visible buildings' });
  await expect(count).toHaveValue('2');
  await side.selectOption('bottom');
  await expect(count).toHaveValue('3');
  await count.selectOption('1');
  await expect(count).toHaveValue('1');
  await side.selectOption('top');
  await expect(count).toHaveValue('2');
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(before);
});

for (const [id, tool, selector, symbol] of [
  ['rule-0043', 'Required', 'text', 'text-clue:?'],
  ['rule-0187', 'Cross', '[data-solver-dot]', 'cross'],
] as const) {
  test(tool + ' preserves the corresponding solver-kit answer and survives undo', async ({ page, isMobile }) => {
    await presetEditor(page, id);
    const before = (await save(page)).data.board.state;
    const targets = page.locator('.solver-layer ' + selector);
    const solve = async () => {
      await button(page, 'Solve').click();
      await expect(targets.first()).toBeAttached();
      const result = await targets.evaluateAll(nodes => nodes.map(n => {
        const box = (n as SVGGraphicsElement).getBBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2, value: n.textContent };
      }));
      await button(page, 'Exit').click();
      return result;
    };
    const answers = await solve();
    await button(page, tool).click();
    await tap(page, isMobile, answers[0]);
    const after = (await save(page)).data.board.state;
    expect(Object.values(after.problem.symbols).some(s => s.symbolType === symbol)).toBe(true);
    // A cross is now printed in the problem.
    expect(await solve()).toHaveLength(answers.length - Number(tool === 'Cross'));
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state).toEqual(before);
  });
}

test('Key West enters a zero and the other island counts without covering the next target', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0341');
  const { board } = (await save(page)).data;
  await expect(page.locator('.bridge-islands circle')).toHaveCount(25);
  await button(page, 'Solve').click();
  const digits = page.locator('.solver-layer text');
  await expect(digits).toHaveCount(13);
  const answer = await digits.evaluateAll(nodes => nodes.map(n => {
    const box = (n as SVGGraphicsElement).getBBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, value: n.textContent! };
  }));
  expect(answer.some(n => n.value === '0')).toBe(true);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Number').click();
  for (const n of answer) {
    await tap(page, isMobile, n);
    if (isMobile) await page.locator('footer').getByRole('button', { name: n.value, exact: true }).tap();
    else await page.keyboard.press(n.value);
  }
  const { state } = (await save(page)).data.board;
  expect(state.problem).toEqual(board.state.problem);
  expect(Object.values(state.answer.numbers).map(n => n.value).sort()).toEqual(answer.map(n => n.value).sort());
  await button(page, 'Undo').click();
  expect(Object.values((await save(page)).data.board.state.answer.numbers)).toHaveLength(answer.length - 1);
  await button(page, 'Redo').click();
  expect((await save(page)).data.board.state).toEqual(state);
});

test('Nurikabe Loop lets the editor keep a question in an off-loop region', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0355');
  const { board } = (await save(page)).data;
  const label = Object.values(board.state.problem.numbers)[0];
  const [, { center }] = board.topologySettings.topology.cells.find(([id]) => id === label.cellId)!;
  await tap(page, isMobile, center);
  await page.locator('footer').getByRole('button', { name: '?', exact: true }).click();
  const after = (await save(page)).data.board.state;
  expect(Object.values(after.problem.numbers)).toContainEqual(expect.objectContaining({ cellId: label.cellId, value: '?' }));
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(board.state);
});

test('Bosanowa lets the player enter the SDK digits without covering any target', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0254');
  await button(page, 'Solve').click();
  const digits = page.locator('.solver-layer text');
  await expect(digits.first()).toBeAttached();
  const answer = await digits.evaluateAll(nodes => nodes.map(n => {
    const box = (n as SVGGraphicsElement).getBBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, value: n.textContent! };
  }));
  expect(answer.some(n => n.value.length > 1)).toBe(true);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Number').click();
  for (const n of answer) {
    await tap(page, isMobile, n);
    for (const digit of n.value) {
      if (isMobile) await page.locator('footer').getByRole('button', { name: digit, exact: true }).tap();
      else await page.keyboard.press(digit);
    }
  }
  await button(page, 'Check Answer').click();
  await expect(page.getByText('Correct!', { exact: true }).first()).toBeVisible();
});

for (const [id, title, initial] of [
  ['rule-0067', 'Stars per line and room', '1'], ['isowatari', 'Cells per island', '3'],
]) {
  test(title + ' updates the printed quota, reopens and can be undone', async ({ page }) => {
    await presetEditor(page, id);
    const quota = page.getByRole('combobox', { name: title });
    await expect(quota).toHaveValue(initial);
    await quota.selectOption('2');
    await expect(quota).toHaveValue('2');
    const edited = await save(page);
    expect(edited.data.board.state.problem.ruleParameters?.clusterSize).toBe(2);
    await page.getByTitle('Undo', { exact: true }).first().click();
    await expect(quota).toHaveValue(initial);
    await button(page, 'Back to rules').click();
    await catalog(page);
    await open(page, edited.buffer);
    await expect(quota).toHaveValue('2');
    await button(page, 'Player').click();
    await expect(page.locator('footer')).toContainText(title + ' 2');
  });
}

test('Cross the Streams keeps ordered wildcards legible and restores the same side after reopening', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0479');
  const field = page.getByRole('textbox', { name: 'Run lengths' });
  const apply = button(page, 'Apply to board');
  const clue = page.locator('[data-clue-side="top"][data-clue-index="0"]');
  await expect(field).toHaveValue('1');
  for (const value of ['0', '1,,2', '7,?', '4,*,4']) {
    await field.fill(value);
    await expect(apply).toBeDisabled();
  }
  await field.fill('１、＊、？');
  await apply.click();
  await expect(clue).toHaveAttribute('aria-label', '1,*,?');
  await expect(clue.locator('text')).toHaveText(['1', '*', '?']);
  const measure = async () => page.locator('.outside-clue-layer text').evaluateAll(nodes => {
    const canvas = document.getElementById('puzzle-canvas')!.getBoundingClientRect();
    return nodes.every(node => {
      const r = node.getBoundingClientRect();
      return r.left >= canvas.left && r.right <= canvas.right && r.top >= canvas.top &&
        r.bottom <= canvas.bottom && Number(node.getAttribute('font-size')) >= 12;
    });
  });
  await expect.poll(measure).toBe(true);
  const saved = await save(page);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(clue).toHaveAttribute('aria-label', '1');
  await open(page, saved.buffer);
  await expect(clue).toHaveAttribute('aria-label', '1,*,?');
  await expect.poll(measure).toBe(true);
  await page.getByRole('combobox', { name: 'Side of grid' }).selectOption('left');
  await expect(field).toHaveValue('*,1');
  await field.fill('');
  await apply.click();
  await expect(page.locator('[data-clue-side="left"][data-clue-index="0"]')).toHaveCount(0);
  await expect(clue).toHaveAttribute('aria-label', '1,*,?');
  const [cellId, { center }] = saved.data.board.topologySettings.topology.cells[0];
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, center);
  const answer = (await save(page)).data.board.state.answer;
  expect(Object.values(answer.surfaces).map(s => s.cellId)).toEqual([cellId]);
});

test('Coral applies all run lengths to one line, rejects an overfilled line and restores the empty clue', async ({ page }) => {
  await presetEditor(page, 'coral');
  const field = page.getByRole('textbox', { name: 'Run lengths' });
  const apply = button(page, 'Apply to board');
  await field.fill('3,3');
  await expect(apply).toBeDisabled();
  await field.fill('1,2');
  await apply.click();
  await expect(field).toHaveValue('1,2');
  const hint = page.locator('[data-clue-side="top"][data-clue-index="0"]');
  await expect(hint).toBeVisible();
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(field).toHaveValue('');
  await expect(hint).toHaveCount(0);
});

test('add a tree, save the clue, undo and check the tent overlay', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0168');
  const before = (await save(page)).data.board;
  const [cell, { center }] = before.topologySettings.topology.cells.find(([key]) =>
    !Object.values(before.state.problem.symbols).some(s => s.cellId === key))!;
  await button(page, 'Tree').click();
  await tap(page, isMobile, center);
  const changed = (await save(page)).data.board.state.problem.symbols;
  expect(Object.values(changed)).toContainEqual(expect.objectContaining({ cellId: cell, symbolType: 'treePine' }));
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state.problem.symbols).toEqual(before.state.problem.symbols);
  await button(page, 'Solve').click();
  await expect(page.locator('.solver-layer [data-placement="camps"]')).toHaveCount(5);
});

test('Curve Data accepts only existing diagram numbers and preserves the unused square', async ({ page, isMobile }) => {
  await presetEditor(page,'rule-0133');
  const { board } = (await save(page)).data;
  const [cell,{center}] = board.topologySettings.topology.cells.find(([id]) =>
    !Object.values(board.state.problem.numbers).some(n => n.cellId === id))!;
  await button(page,'Number').click();
  await tap(page,isMobile,center);
  await button(page,'Unused cells').click();
  const read = async () => Object.values((await save(page)).data.board.state.problem.numbers).find(n => n.cellId === cell)?.value;
  expect(await read()).toBe('#');
  await button(page,'?').click();
  expect(await read()).toBe('?');
  if (isMobile) await button(page,'2').click();
  else await page.keyboard.press('2');
  expect(await read()).toBe('2');
  if (isMobile) await expect(button(page,'6')).toBeDisabled();
  else await page.keyboard.press('6');
  expect(await read()).toBe('2');
});

test('Curve Data preserves the diagram number when a player returns to edit the drawing', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0133');
  const list = page.getByRole('group', { name: 'Diagrams', exact:true });
  const dlg = page.getByRole('dialog');
  const before = (await save(page)).data.board.state.problem;
  await expect(list.locator('svg')).toHaveCount(5);
  await button(page,'Edit diagram 1').click();
  await expect(button(page,'Delete')).toBeDisabled();
  await button(page,'Clear drawing').click();
  await expect(button(page,'Save changes')).toBeDisabled();
  await button(page,'Cancel').click();
  await button(page,'Add diagram').click();
  const draw = async (name:string) => {
    const edge = button(page,name);
    if (isMobile) await edge.tap(); else await edge.click();
  };
  const add = dlg.getByRole('button',{ name:'Add diagram',exact:true });
  await draw('Right from row 1, column 1');
  await draw('Down from row 1, column 3');
  await expect(add).toBeDisabled();
  await expect(dlg.getByRole('status')).toContainText('Connect all');
  await draw('Right from row 1, column 2');
  await button(page,'Expand grid').click();
  await expect(dlg.locator('button[aria-pressed=true]')).toHaveCount(3);
  await add.click();
  const { data, buffer } = await save(page);
  expect(data.board.state.problem.ruleParameters!.curves).toEqual([
    ...before.ruleParameters!.curves!,{ h:2,w:3,edges:[0,1,6] },
  ]);
  await open(page,buffer);
  await button(page,'Edit diagram 6').click();
  await button(page,'Delete').click();
  expect((await save(page)).data.board.state.problem).toEqual(before);
  await page.getByTitle('Undo',{ exact:true }).first().click();
  await expect(list.locator('svg')).toHaveCount(6);
  await button(page,'Player').click();
  await button(page,'Diagram 6').click();
  await expect(dlg.locator('svg line')).toHaveCount(3);
  await expect(dlg.getByRole('button')).toHaveCount(1);
  await button(page,'Close').click();
  await button(page,'Editor').click();
  await button(page,'Solve').click();
  await expect(page.locator('.solver-layer line')).toHaveCount(20);
});

test('Battleship edits a ship part and a column total without changing the fleet', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0165');
  const { board } = (await save(page)).data;
  const problem = board.state.problem;
  expect(problem.ruleParameters!.shapeBank).toEqual(['##/##','...#/####','#/#']);
  const water = Object.values(problem.symbols).find(s => s.symbolType === 'water')!;
  const [, { center }] = board.topologySettings.topology.cells.find(([key]) => key === water.cellId)!;
  const part = page.getByRole('combobox', { name: 'Ship part' });
  await part.selectOption({ label: 'Top left corner' });
  await tap(page, isMobile, center);
  await expect(page.locator('[data-fleet-given="ship-nw"]')).toHaveCount(1);
  const changed = (await save(page)).data.board.state.problem;
  expect(Object.values(changed.symbols)).toContainEqual(expect.objectContaining({ cellId: water.cellId, symbolType:'ship_tl' }));
  const undo = page.getByTitle('Undo', { exact:true }).first();
  await undo.click();
  await expect(page.locator('[data-fleet-given="ship-water"]')).toHaveCount(7);
  const total = page.getByRole('combobox', { name:'Ship cells' });
  await expect(total).toHaveValue('0');
  await total.selectOption('2');
  await expect(page.locator('[data-clue-side="top"][data-clue-index="0"]')).toContainText('2');
  await undo.click();
  const { data, buffer } = await save(page);
  expect(data.board.state).toEqual(board.state);
  await open(page, buffer);
  await expect(page.locator('[data-piece-list] svg')).toHaveCount(3);
  await button(page, 'Solve').click();
  await expect(page.locator('.solver-layer > polygon')).toHaveCount(6);
});

test('Statue Park keeps each copy and cancels an invalid edit without changing the givens', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0121');
  const list = page.getByRole('group', { name: 'Pieces', exact: true });
  const dlg = page.getByRole('dialog');
  const { board } = (await save(page)).data;
  const first = board.state.problem.ruleParameters!.shapeBank!;
  expect(first).toEqual(['###/.#.','#./##/.#','##/##','#']);
  await expect(list.locator('svg')).toHaveCount(4);
  await expect(page.locator('[data-statue-given="black"]')).toHaveCount(4);
  await button(page,'Edit piece 1').click();
  await button(page,'Duplicate').click();
  const second = (await save(page)).data.board.state.problem;
  expect(second.ruleParameters!.shapeBank).toEqual([first[0],...first]);
  expect(second.symbols).toEqual(board.state.problem.symbols);
  await page.getByTitle('Undo', { exact:true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page,'Add piece').click();
  await expect(dlg).toBeVisible();
  const draw = async (row: number, col: number) => {
    const cell = button(page, 'Row ' + row + ', column ' + col);
    if (isMobile) await cell.tap(); else await cell.click();
  };
  const add = dlg.getByRole('button', { name: 'Add piece', exact:true });
  await expect(add).toBeDisabled();
  await draw(2,2);
  await draw(2,4);
  await expect(add).toBeDisabled();
  await expect(dlg.getByRole('status')).toContainText('Join the cells');
  await draw(2,3);
  await button(page,'Expand grid').click();
  await expect(dlg.locator('button[aria-pressed=true]')).toHaveCount(3);
  await add.click();
  const { data, buffer } = await save(page);
  expect(data.board.state.problem.ruleParameters!.shapeBank).toEqual([...first,'###']);
  await open(page, buffer);
  await button(page,'Edit piece 5').click();
  await button(page,'Clear drawing').click();
  await draw(1,1);
  await button(page,'Save changes').click();
  await button(page,'Edit piece 5').click();
  await button(page,'Cancel').click();
  expect((await save(page)).data.board.state.problem.ruleParameters!.shapeBank).toEqual([...first,'#']);
  await button(page,'Edit piece 5').click();
  await button(page,'Delete').click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page,'Player').click();
  await expect(list.locator('svg')).toHaveCount(4);
  await expect(list.getByRole('button')).toHaveCount(0);
  const black = Object.values(board.state.problem.symbols).find(s => s.symbolType === 'circle-filled')!;
  await button(page, 'Shade').click();
  await tap(page, isMobile, board.topologySettings.topology.cells.find(([id]) => id === black.cellId)![1].center);
  expect((await save(page)).data.board.state).toEqual(board.state);
});

test('Evolmino keeps each segment of a bend through blocking, redrawing and reloading', async ({ page, isMobile }) => {
  await presetEditor(page, 'evolmino');
  const initial = (await save(page)).data.board;
  const { lines } = initial.state.problem;
  const centers = new Map(initial.topologySettings.topology.cells.map(([id,c]) => [id,c.center]));
  const arrows = Object.values(lines);
  const incoming = arrows.find(l => arrows.some(next => {
    if (next.from !== l.to) return false;
    const a = centers.get(l.from!)!, b = centers.get(next.to!)!;
    return a.x !== b.x && a.y !== b.y;
  }))!;
  const turn = incoming.to!;
  const end = arrows.find(l => l.from === turn)!.to!;
  expect(arrows).toHaveLength(6);
  await button(page, 'Block cell').click();
  await tap(page, isMobile, centers.get(turn)!);
  const blocked = (await save(page)).data.board.state.problem;
  expect(Object.values(blocked.lines)).toHaveLength(4);
  expect(Object.values(blocked.symbols)).toContainEqual(expect.objectContaining({ cellId: turn, symbolType: 'cross' }));
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(initial.state);
  await page.getByTitle('Redo', { exact: true }).first().click();
  await tap(page, isMobile, centers.get(turn)!);
  await button(page, 'Arrow').click();
  const positions = await Promise.all([incoming.from!,turn,end].map(id => {
    const c = centers.get(id)!;
    return point(page, c.x, c.y);
  }));
  await page.mouse.move(positions[0].x, positions[0].y);
  await page.mouse.down();
  for (const c of positions.slice(1)) await page.mouse.move(c.x, c.y, { steps: 5 });
  await page.mouse.up();
  const { data, buffer } = await save(page);
  const restored = data.board.state.problem;
  expect(Object.values(restored.lines)).toHaveLength(6);
  for (const { from, to } of arrows) {
    expect(Object.values(restored.lines)).toContainEqual(expect.objectContaining({
      from, to, fromType:'cell', toType:'cell', directed:'midpoint', arrowDirection:'forward' }));
  }
  expect(restored.symbols).toEqual(initial.state.problem.symbols);
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
  await button(page, 'Solve').click();
  await expect(page.locator('.solver-layer [data-placement="growth"]')).toHaveCount(8);
});

test('Kurarin edits a dot without moving other marks and preserves the loop through a shade edit', async ({ page, isMobile }) => {
  await presetEditor(page, 'kurarin');
  const original = (await save(page)).data.board;
  const { cells, vertices } = original.topologySettings.topology;
  const dots = original.state.problem.symbols;
  const [id, gray] = Object.entries(dots).find(([, mark]) => mark.symbolType === 'circle-gray')!;
  const at = vertices.find(([key]) => key === gray.cellId)![1].position;
  await button(page, 'White').click();
  await tap(page, isMobile, at);
  const after = (await save(page)).data.board.state.problem.symbols;
  expect(after).toEqual({ ...dots, [id]: { ...dots[id], symbolType: 'circle', objectKey: 'circle' } });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(original.state);
  const corner = Object.values(dots).find(s => s.pointType === 'cell')!.cellId;
  const start = cells.find(([key]) => key === corner)![1].center;
  await button(page, 'Player').click();
  await button(page, 'Line').click();
  for (const [, e] of original.topologySettings.topology.edges) {
    if (e.adjacentCells.length !== 2 || !e.adjacentCells.includes(corner)) continue;
    const neighbor = e.adjacentCells.find(c => c !== corner)!;
    const end = cells.find(([key]) => key === neighbor)![1].center;
    const a = await point(page, start.x, start.y), b = await point(page, end.x, end.y);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
  }
  const saved = (await save(page)).data.board.state;
  expect(Object.keys(saved.answer.lines)).toHaveLength(2);
  await button(page, 'Shade').click();
  await tap(page, isMobile, start);
  const shaded = (await save(page)).data.board.state;
  expect(shaded.answer.lines).toEqual({});
  expect(Object.values(shaded.answer.surfaces)).toContainEqual(expect.objectContaining({ cellId: corner }));
  await button(page, 'Undo').click();
  const { data, buffer } = await save(page);
  expect(data.board.state).toEqual(saved);
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(saved);
});

test('Sansa Road keeps a triangle white and accepts shading there after erasing the triangle', async ({ page, isMobile }) => {
  await presetEditor(page, 'sansa-road');
  const before = (await save(page)).data.board;
  const [id, mark] = Object.entries(before.state.problem.symbols).find(([, s]) => s.symbolType === 'triangle')!;
  const center = before.topologySettings.topology.cells.find(([key]) => key === mark.cellId)![1].center;
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, center);
  expect((await save(page)).data.board.state).toEqual(before.state);
  await button(page, 'Editor').click();
  await button(page, 'Clear').click();
  await tap(page, isMobile, center);
  const changed = (await save(page)).data.board.state;
  expect(changed.problem.symbols[id]).toBeUndefined();
  expect(Object.keys(changed.problem.symbols)).toHaveLength(Object.keys(before.state.problem.symbols).length - 1);
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, center);
  expect(Object.values((await save(page)).data.board.state.answer.surfaces)).toContainEqual(
    expect.objectContaining({ cellId: mark.cellId }));
  await button(page, 'Editor').click();
  await button(page, 'Triangle').click();
  await tap(page, isMobile, center);
  const { data, buffer } = await save(page);
  expect(data.board.state.answer.surfaces).toEqual({});
  expect(Object.values(data.board.state.problem.symbols)).toContainEqual(
    expect.objectContaining({ pointType: 'cell', cellId: mark.cellId, symbolType: 'triangle' }));
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

test('No Three circles use the touched cell, edge or intersection and survive a reload', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0176');
  const before = (await save(page)).data.board;
  const { cells, edges, vertices } = before.topologySettings.topology;
  const vacant = (kind: string, id: string) => !Object.values(before.state.problem.symbols)
    .some(mark => mark.pointType === kind && mark.cellId === id);
  const [cell, { center }] = cells.find(([id]) => vacant('cell', id))!;
  const [edge, { midpoint }] = edges.find(([id, e]) => e.adjacentCells.length === 2 && vacant('edge', id))!;
  const [vertex, { position }] = vertices.find(([id, v]) => v.adjacentCells.length === 4 && vacant('vertex', id))!;
  await button(page, 'Circle').click();
  for (const site of [center, midpoint, position]) await tap(page, isMobile, site);
  const { data, buffer } = await save(page);
  const after = Object.values(data.board.state.problem.symbols);
  expect(after).toHaveLength(Object.keys(before.state.problem.symbols).length + 3);
  for (const [pointType, cellId] of [['cell', cell], ['edge', edge], ['vertex', vertex]]) {
    expect(after).toContainEqual(expect.objectContaining({ pointType, cellId, symbolType: 'circle' }));
  }
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

test('Tetrochain K recolors an edge in place without changing the adjacent cells', async ({ page, isMobile }) => {
  await presetEditor(page, 'tetro-chain-k');
  const before = (await save(page)).data.board;
  const symbols = before.state.problem.symbols;
  const [id, clue] = Object.entries(symbols).find(([, s]) => s.pointType === 'edge' && s.symbolType === 'circle-gray')!;
  const [, edge] = before.topologySettings.topology.edges.find(([key]) => key === clue.cellId)!;
  await button(page, 'Black').click();
  await tap(page, isMobile, edge.midpoint);
  const changed = (await save(page)).data.board.state.problem.symbols;
  expect(changed).toEqual({ ...symbols, [id]: changed[id] });
  expect(changed[id]).toMatchObject({ pointType: 'edge', cellId: clue.cellId, symbolType: 'circle-filled' });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(before.state);
});

test('Nurimaze moves a shared start and goal in one edit and resumes solver-kit after undo', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0016');
  const before = (await save(page)).data.board;
  const initial = before.state.problem.symbols;
  const cells = new Map(before.topologySettings.topology.cells);
  const start = Object.values(initial).find(s => s.symbolType === 'text-clue:S')!;
  const circle = Object.values(initial).find(s => s.symbolType === 'circle')!;
  const at = cells.get(circle.cellId)!.center;
  await expect(page.locator('#puzzle-canvas [data-maze-clue]')).toHaveCount(7);
  await button(page, 'Shared').click();
  await tap(page, isMobile, at);
  const shared = await save(page);
  const symbols = shared.data.board.state.problem.symbols;
  const [combined, mark] = Object.entries(symbols).find(([, s]) => s.symbolType === 'text-clue:SG')!;
  expect(mark.cellId).toBe(circle.cellId);
  expect(Object.keys(symbols)).toHaveLength(5);
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'one S and one G in separate cells' })).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
  await button(page, 'Start').click();
  await tap(page, isMobile, cells.get(start.cellId)!.center);
  const split = (await save(page)).data.board.state.problem.symbols;
  expect(split[combined]).toMatchObject({ cellId: circle.cellId, symbolType: 'text-clue:G' });
  expect(Object.values(split)).toContainEqual(expect.objectContaining({ cellId: start.cellId, symbolType: 'text-clue:S' }));
  for (const expected of [symbols, initial]) {
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state.problem.symbols).toEqual(expected);
  }
  await button(page, 'Solve').click();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toBeVisible();
  await button(page, 'Exit').click();
  await button(page, 'Back to rules').click();
  await open(page, shared.buffer);
  expect((await save(page)).data.board.state.problem.symbols).toEqual(symbols);
});

test('Guide Arrow moves its star onto an arrow, edits that arrow, then restores both', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0526');
  const before = (await save(page)).data.board;
  const symbols = before.state.problem.symbols;
  const [goal] = Object.entries(symbols).find(([, s]) => s.symbolType === 'text-clue:★')!;
  const [id, clue] = Object.entries(symbols).find(([, s]) => s.symbolType === 'text-clue:↓')!;
  const [, cell] = before.topologySettings.topology.cells.find(([key]) => key === clue.cellId)!;
  await button(page, 'Star').click();
  await tap(page, isMobile, cell.center);
  const moved = (await save(page)).data.board.state.problem.symbols;
  expect(moved[goal]).toMatchObject({ symbolType: 'text-clue:★', cellId: clue.cellId });
  expect(moved[id]).toEqual(clue);
  await button(page, 'Left').click();
  await tap(page, isMobile, cell.center);
  const updated = (await save(page)).data.board.state.problem.symbols;
  expect(updated[id]).toMatchObject({ symbolType: 'text-clue:←', cellId: clue.cellId });
  expect(updated[goal]).toEqual(moved[goal]);
  for (const expected of [moved, symbols]) {
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state.problem.symbols).toEqual(expected);
  }
});

test('Tetrochain Y lets a flick change only the direction and a keypad edit only the value', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0504');
  const before = (await save(page)).data.board;
  const numbers = before.state.problem.numbers;
  const [id, clue] = Object.entries(numbers).find(([, n]) => n.direction === 4 && n.value === '1')!;
  const [, { center }] = before.topologySettings.topology.cells.find(([key]) => key === clue.cellId)!;
  if (isMobile) {
    await tap(page, true, center);
    await button(page, 'Down').click();
  } else {
    const p = await point(page, center.x, center.y);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x, p.y + 32, { steps: 5 });
    await page.mouse.up();
  }
  const down = { ...numbers, [id]: { ...clue, direction: 2 } };
  expect((await save(page)).data.board.state.problem.numbers).toEqual(down);
  if (isMobile) await button(page, '6').click();
  else await page.keyboard.press('6');
  expect((await save(page)).data.board.state.problem.numbers).toEqual({ ...down, [id]: { ...down[id], value: '16' } });
  for (const expected of [down, numbers]) {
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state.problem.numbers).toEqual(expected);
  }
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, center);
  expect((await save(page)).data.board.state).toEqual(before.state);
});

test('Yajisan Kazusan lets the player shade a printed number without losing it', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0035');
  const before = (await save(page)).data.board;
  const clue = Object.values(before.state.problem.numbers)[0];
  const [, cell] = before.topologySettings.topology.cells.find(([id]) => id === clue.cellId)!;
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, cell.center);
  const changed = (await save(page)).data.board.state;
  expect(Object.values(changed.answer.surfaces)).toEqual([expect.objectContaining({ cellId: clue.cellId })]);
  expect(changed.problem).toEqual(before.state.problem);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(before.state);
});


for (const [name, key, value, edited] of [
  ['Tetrominous', 'tetrominous', 'S', 'O'],
  ['Pentominous', 'pentominous', 'F', 'Z'],
  ['Lohkous', 'rule-0384', '12', '12?'],
  ['Five Cells', 'rule-0051', '3', '#'],
  ['Compass', 'rule-0152', '0,2,0,0', '0,?,0,0'],
  ['NIKOJI', 'rule-0135', 'A', 'a'],
  ['Sashigane', 'rule-0040', '↓', '→'],
] as const) {
  test(name + ' edits one partition clue and restores the original with undo', async ({ page, isMobile }) => {
    await presetEditor(page, key);
    const { board } = (await save(page)).data;
    const initial = board.state.problem.numbers;
    const [id, clue] = Object.entries(initial).find(([, n]) => n.value === value)!;
    const [, cell] = board.topologySettings.topology.cells.find(([key]) => key === clue.cellId)!;
    if (name === 'Five Cells') await button(page, 'Hole').click();
    await tap(page, isMobile, cell.center);
    if (name === 'Compass') {
      const right = page.getByRole('textbox', { name: 'Right', exact: true });
      await expect(right).toHaveValue('2');
      await right.fill('');
    }
    if (name === 'NIKOJI') {
      if (isMobile) await page.getByRole('combobox', { name: 'Letter', exact: true }).selectOption('a');
      else await page.keyboard.press('a');
    }
    if (name === 'Tetrominous' || name === 'Pentominous') {
      if (isMobile) await button(page, edited).click();
      else await page.keyboard.press(edited.toLowerCase());
    }
    if (name === 'Lohkous') {
      if (isMobile) await button(page, '?').click();
      else await page.keyboard.press('?');
      await expect(page.locator('#puzzle-canvas [data-lengths="12?"]')).toHaveCount(1);
    }
    if (name === 'Sashigane') await button(page, 'Right').click();
    expect((await save(page)).data.board.state.problem.numbers).toEqual({ ...initial, [id]: { ...clue, value: edited } });
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state).toEqual(board.state);
  });
}

for (const [name, pid] of [['a partition wall', 'rule-0095'], ['a Litherslink line', 'rule-0413']]) {
  test(name + ' can begin on the outer half of the frame stroke', async ({ page }) => {
    await presetEditor(page, pid);
    const { board } = (await save(page)).data;
    await button(page, 'Player').click();
    const { edges, vertices } = board.topologySettings.topology;
    const top = Math.min(...vertices.map(([, v]) => v.position.y));
    const byId = new Map(vertices);
    const [edgeId, edge] = edges.find(([, e]) => e.adjacentCells.length === 2 &&
      [e.startVertex, e.endVertex].some(id => byId.get(id)?.position.y === top))!;
    const ends = [edge.startVertex, edge.endVertex].map(id => byId.get(id)!.position);
    const start = ends.find(p => p.y === top)!, end = ends.find(p => p.y !== top)!;
    const first = await point(page, start.x, start.y - 1);
    const last = await point(page, end.x, end.y);
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    await page.mouse.move(last.x, last.y, { steps: 5 });
    await page.mouse.up();
    const { state } = (await save(page)).data.board;
    expect(Object.values(state.answer.lines).map(line => line.edgeId)).toEqual([edgeId]);
    await button(page, 'Undo').click();
    expect((await save(page)).data.board.state).toEqual(board.state);
  });
}

test('a printed piece edge survives reopening and remains outside the player layer', async ({ page }) => {
  await presetEditor(page, 'pentominous');
  const { board } = (await save(page)).data;
  const skipped = new Set(Object.values(board.state.problem.numbers).filter(n => n.value === '#').map(n => n.cellId));
  const { edges, vertices } = board.topologySettings.topology;
  const [id, edge] = edges.find(([, e]) => e.adjacentCells.length === 2 && e.adjacentCells.every(c => !skipped.has(c)))!;
  const byId = new Map(vertices);
  const draw = async () => {
    const start = byId.get(edge.startVertex)!.position;
    const end = byId.get(edge.endVertex)!.position;
    const first = await point(page, start.x, start.y), last = await point(page, end.x, end.y);
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    await page.mouse.move(last.x, last.y, { steps: 5 });
    await page.mouse.up();
  };
  await button(page, 'Border').click();
  await draw();
  const { buffer, data } = await save(page);
  expect(Object.values(data.board.state.problem.lines).map(line => line.edgeId)).toEqual([id]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await open(page, buffer);
  await expect(button(page, 'Player')).toBeVisible();
  await button(page, 'Player').click();
  await draw();
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

test('Double Choco keeps a gray cell independent of its number through undo and a board file', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0065');
  const { board } = (await save(page)).data;
  const { numbers, surfaces } = board.state.problem;
  const [sid, mark] = Object.entries(surfaces).find(([, s]) => Object.values(numbers).some(n => n.cellId === s.cellId))!;
  const center = new Map(board.topologySettings.topology.cells).get(mark.cellId)!.center;
  await button(page, 'Gray').click();
  await tap(page, isMobile, center);
  const changed = await save(page);
  const rest = { ...surfaces };
  delete rest[sid];
  expect(changed.data.board.state.problem.surfaces).toEqual(rest);
  expect(changed.data.board.state.problem.numbers).toEqual(numbers);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  await button(page, '?').click();
  const edited = await save(page);
  expect(edited.data.board.state.problem.surfaces).toEqual(surfaces);
  expect(Object.values(edited.data.board.state.problem.numbers).find(n => n.cellId === mark.cellId)?.value).toBe('?');
  await open(page, edited.buffer);
  await expect(button(page, 'Gray')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(edited.data.board.state);
});

test('Sendai-Miyagi keeps province borders separate from drawn city borders', async ({ page }) => {
  await presetEditor(page, 'rule-0476');
  const { board } = (await save(page)).data;
  const { edges, vertices } = board.topologySettings.topology;
  const fixed = new Set(Object.values(board.state.problem.lines).map(l => l.edgeId));
  const positions = new Map(vertices);
  const drag = async (printed: boolean) => {
    const [id, edge] = edges.find(([key, e]) => e.adjacentCells.length === 2 && fixed.has(key) === printed)!;
    const [a, b] = [edge.startVertex, edge.endVertex].map(key => positions.get(key)!.position);
    const from = await point(page, a.x, a.y), to = await point(page, b.x, b.y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    return id;
  };
  await button(page, 'Player').click();
  await drag(true);
  expect((await save(page)).data.board.state).toEqual(board.state);
  const city = await drag(false);
  const saved = await save(page);
  expect(Object.values(saved.data.board.state.answer.lines).map(l => l.edgeId)).toEqual([city]);
  expect(saved.data.board.state.problem).toEqual(board.state.problem);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await open(page, saved.buffer);
  await expect(button(page, 'Border')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('La Paz protects both kinds of clues and keeps a shaded cell through save, reopen and undo', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0484');
  const { board } = (await save(page)).data;
  const numbers = board.state.problem.numbers;
  const cells = board.topologySettings.topology.cells;
  const [key, empty] = cells.find(([key]) => !Object.values(numbers).some(n => n.cellId === key))!;
  const zero = Object.values(numbers).find(n => n.value === '0')!;
  const [, given] = cells.find(([id]) => id === zero.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, given.center);
  await button(page, '?').click();
  const updated = (await save(page)).data.board.state.problem;
  expect(Object.values(updated.numbers)).toContainEqual(expect.objectContaining({ cellId: zero.cellId, value: '?' }));
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  const other = Object.values(numbers).find(n => n.value === '1')!;
  const [, printed] = cells.find(([id]) => id === other.cellId)!;
  await tap(page, isMobile, printed.center);
  await tap(page, isMobile, given.center);
  await tap(page, isMobile, empty.center);
  const { data, buffer } = await save(page);
  expect(data.board.state.problem).toEqual(updated);
  expect(Object.values(data.board.state.answer.surfaces)).toMatchObject([{ cellId: key }]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state.answer.surfaces).toEqual({});
  await button(page, 'Redo').click();
  expect((await save(page)).data.board.state).toEqual(data.board.state);
  await open(page, buffer);
  await expect(button(page, 'Border')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

test('Roma fills a question while leaving goals and fixed arrows locked', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0100');
  const { board } = (await save(page)).data;
  const initial = board.state.problem.numbers;
  const cells = board.topologySettings.topology.cells;
  const center = (value: string) => {
    const printed = Object.values(initial).find(n => n.value === value)!;
    return new Map(cells).get(printed.cellId)!.center;
  };
  const [key, empty] = cells.find(([key]) => !Object.values(initial).some(n => n.cellId === key))!;
  await button(page, 'Arrow').click();
  await tap(page, isMobile, empty.center);
  await button(page, 'Question mark').click();
  const printed = (await save(page)).data.board.state.problem;
  expect(Object.values(printed.numbers)).toContainEqual(expect.objectContaining({ cellId: key, value: '?' }));
  await button(page, 'Solve').click();
  await expect(page.locator('#puzzle-canvas .solver-layer [data-room-sign]')).toHaveCount(11);
  await expect(page.locator('#puzzle-canvas [data-room-sign="?"]')).toHaveCount(1);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Arrow').click();
  await expect(button(page, 'Goal')).toHaveCount(0);
  await expect(button(page, 'Question mark')).toHaveCount(0);
  for (const value of ['●', '↓']) {
    await tap(page, isMobile, center(value));
    await expect(button(page, 'Up')).toBeDisabled();
  }
  await tap(page, isMobile, empty.center);
  await button(page, 'Right').click();
  const s = (await save(page)).data.board.state;
  expect(s.problem).toEqual(printed);
  expect(Object.values(s.answer.numbers)).toMatchObject([{ cellId: key, value: '→' }]);
  if (isMobile) await button(page, 'Left').click();
  else await page.keyboard.press('3');
  const { data, buffer } = await save(page);
  const next = data.board.state;
  expect(Object.keys(next.answer.numbers)).toEqual(Object.keys(s.answer.numbers));
  expect(Object.values(next.answer.numbers)).toMatchObject([{ cellId: key, value: '←' }]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(s);
  await open(page, buffer);
  await expect(page.locator('#puzzle-canvas [data-room-sign="?"]')).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(next);
});

test('Tontonbeya locks printed signs and keeps the answer palette and undo history separate', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0502');
  const { board } = (await save(page)).data;
  const initial = board.state.problem.numbers;
  const [id, original] = Object.entries(initial).find(([, n]) => n.value === '△')!;
  const cells = board.topologySettings.topology.cells;
  const [, given] = cells.find(([key]) => key === original.cellId)!;
  const [key, empty] = cells.find(([key]) => !Object.values(initial).some(n => n.cellId === key))!;
  await button(page, 'Sign').click();
  await tap(page, isMobile, given.center);
  await button(page, 'Question mark (manual play)').click();
  expect((await save(page)).data.board.state.problem.numbers).toEqual({ ...initial, [id]: { ...original, value: '?' } });
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'Solve boards with question marks by hand.' })).toBeVisible();
  await expect(page.getByText('Failed to solve', { exact: true })).toHaveCount(0);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await button(page, 'Solve').click();
  await expect(page.locator('#puzzle-canvas .solver-layer [data-room-sign]')).toHaveCount(14);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Sign').click();
  await expect(button(page, 'Diamond')).toHaveCount(0);
  await expect(button(page, 'Question mark (manual play)')).toHaveCount(0);
  await tap(page, isMobile, given.center);
  await expect(button(page, 'Square')).toBeDisabled();
  await tap(page, isMobile, empty.center);
  await button(page, 'Circle').click();
  const s = (await save(page)).data.board.state;
  expect(s.problem).toEqual(board.state.problem);
  expect(Object.values(s.answer.numbers)).toMatchObject([{ cellId: key, value: '○' }]);
  if (isMobile) await button(page, 'Square').click();
  else await page.keyboard.press('3');
  const next = (await save(page)).data.board.state;
  expect(Object.keys(next.answer.numbers)).toEqual(Object.keys(s.answer.numbers));
  expect(Object.values(next.answer.numbers)).toMatchObject([{ cellId: key, value: '□' }]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(s);
  await button(page, 'Redo').click();
  expect((await save(page)).data.board.state).toEqual(next);
});

test('Narrowfence keeps a question mark for manual checking and resumes automatic solving after undo', async ({ page, isMobile }) => {
  await presetEditor(page, 'narrowfence');
  const { board } = (await save(page)).data;
  const initial = board.state.problem.numbers;
  const [id, clue] = Object.entries(initial).find(([, n]) => n.value === '△')!;
  const [, cell] = board.topologySettings.topology.cells.find(([key]) => key === clue.cellId)!;
  await button(page, 'Sign').click();
  await tap(page, isMobile, cell.center);
  await expect(button(page, 'Triangle')).toHaveAttribute('aria-pressed', 'true');
  for (const [label, value, key] of [
    ['Circle', '○', '1'], ['Square', '□', '3'], ['Diamond', '◇', '4'], ['Question mark (manual play)', '?', '?'],
  ]) {
    if (isMobile || key === '?') await button(page, label).click();
    else await page.keyboard.press(key);
    await expect(button(page, label)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#puzzle-canvas [data-room-sign="' + value + '"]').first()).toBeVisible();
    expect((await save(page)).data.board.state.problem.numbers).toEqual({ ...initial, [id]: { ...clue, value } });
  }
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'Solve boards with question marks by hand.' })).toBeVisible();
  await expect(page.getByText('Failed to solve', { exact: true })).toHaveCount(0);
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page, 'Solve').click();
  await expect(page.locator('#puzzle-canvas .solver-layer line')).toHaveCount(4);
});

test('Disconnection edits the printed border without adding a room number', async ({ page }) => {
  await presetEditor(page, 'rule-0821');
  const { board } = (await save(page)).data;
  const { lines, numbers } = board.state.problem;
  expect(numbers).toEqual({});
  const { edges, vertices } = board.topologySettings.topology;
  const owners = new Map(Object.entries(lines).map(([id, line]) => [line.edgeId, id]));
  const [edgeId, edge] = edges.find(([id, e]) => owners.has(id) && e.adjacentCells.length === 2)!;
  const byId = new Map(vertices);
  const [a, b] = [edge.startVertex, edge.endVertex].map(id => byId.get(id)!.position);
  const from = await point(page, a.x, a.y);
  const to = await point(page, b.x, b.y);
  await button(page, 'Border').click();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  const saved = await save(page);
  const remaining = { ...lines };
  delete remaining[owners.get(edgeId)!];
  expect(saved.data.board.state.problem.lines).toEqual(remaining);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await open(page, saved.buffer);
  await expect(button(page, 'Border')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Country Road preserves a zero clue and its borders when editing and undoing', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0052');
  const initial = (await save(page)).data.board;
  const given = Object.values(initial.state.problem.numbers)[0];
  const cell = new Map(initial.topologySettings.topology.cells).get(given.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, cell.center);
  if (isMobile) await button(page, '0').click();
  else await page.keyboard.press('0');
  const { data, buffer } = await save(page);
  const changed = data.board.state;
  expect(Object.values(changed.problem.numbers).filter(n => n.cellId === given.cellId).map(n => n.value)).toEqual(['0']);
  expect(changed.problem.lines).toEqual(initial.state.problem.lines);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(initial.state);
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(changed);
});

test('Rail Pool restores borders and a list of track lengths after a hole edit', async ({ page, isMobile }) => {
  await presetEditor(page,'rail-pool');
  const { board } = (await save(page)).data;
  const [id, clue] = Object.entries(board.state.problem.numbers).find(([, n]) => n.value === '13')!;
  const center = new Map(board.topologySettings.topology.cells).get(clue.cellId)!.center;
  const list = page.locator('#puzzle-canvas [data-track-lengths="13?"]');
  await button(page,'Number').click();
  await tap(page,isMobile,center);
  await button(page,'?').click();
  await expect(list).toHaveCount(1);
  const edited = await save(page);
  expect(edited.data.board.state.problem.numbers[id]).toEqual({ ...clue, value:'13?' });
  await button(page,'Hole').click();
  await tap(page,isMobile,center);
  expect((await save(page)).data.board.state.problem.numbers[id]).toEqual({ ...clue, value:'#' });
  await expect(list).toHaveCount(0);
  await button(page,'Number').click();
  await tap(page,isMobile,center);
  if (isMobile) await button(page,'2').click();
  else await page.keyboard.press('2');
  expect((await save(page)).data.board.state.problem.numbers[id]).toEqual({ ...clue, value:'2' });
  for (let i=0; i<2; i++) await page.getByTitle('Undo', {exact:true}).first().click();
  await expect(list).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(edited.data.board.state);
  await button(page,'Back to rules').click();
  await open(page,edited.buffer);
  await expect(list).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(edited.data.board.state);
});

test('Nanameguri replaces just the diagonal and restores the borders with the puzzle', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0507');
  const before = (await save(page)).data.board;
  const [id, mark] = Object.entries(before.state.problem.symbols).find(([, s]) => s.symbolType === 'diagonal-slash')!;
  const cell = new Map(before.topologySettings.topology.cells).get(mark.cellId)!;
  await button(page, 'Downward diagonal').click();
  await tap(page, isMobile, cell.center);
  const changed = await save(page);
  const { symbols, lines } = changed.data.board.state.problem;
  expect(symbols[id]).toMatchObject({ cellId: mark.cellId, symbolType: 'diagonal-backslash' });
  expect(Object.values(symbols).filter(s => s.cellId === mark.cellId)).toHaveLength(1);
  expect(lines).toEqual(before.state.problem.lines);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(before.state);
  await page.getByTitle('Redo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(changed.data.board.state);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, changed.buffer);
  expect((await save(page)).data.board.state).toEqual(changed.data.board.state);
  await button(page, 'Upward diagonal').click();
  await tap(page, isMobile, cell.center);
  await button(page, 'Solve').click();
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer line')).toHaveCount(18);
  await expect(page.locator('#puzzle-canvas .solver-layer [data-diagonal-bend]')).toHaveCount(7);
});

test('Moon or Sun replaces a white circle on the same cell with a black circle', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0044');
  const before = (await save(page)).data.board;
  const white = Object.values(before.state.problem.symbols).find(s => s.symbolType === 'circle')!;
  const cell = new Map(before.topologySettings.topology.cells).get(white.cellId)!;
  await button(page, 'Black ●').click();
  await tap(page, isMobile, cell.center);
  const { symbols, lines } = (await save(page)).data.board.state.problem;
  expect(Object.values(symbols).filter(s => s.cellId === white.cellId).map(s => s.symbolType)).toEqual(['circle-filled']);
  expect(lines).toEqual(before.state.problem.lines);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(before.state);
});

test('Double Back keeps blocked cells in the problem layer when the player adds a line', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0181');
  const initial = (await save(page)).data.board;
  const { cells } = initial.topologySettings.topology;
  const empty = Object.values(initial.state.problem.surfaces)[0];
  await button(page, 'Unused cells').click();
  await tap(page, isMobile, new Map(cells).get(empty.cellId)!.center);
  const changed = (await save(page)).data.board.state;
  expect(Object.values(changed.problem.surfaces).some(s => s.cellId === empty.cellId)).toBe(false);
  expect(changed.problem.lines).toEqual(initial.state.problem.lines);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(initial.state);
  await button(page, 'Player').click();
  const blocked = new Set(Object.values(initial.state.problem.surfaces).map(s => s.cellId));
  const [, edge] = initial.topologySettings.topology.edges.find(([, e]) =>
    e.adjacentCells.length === 2 && e.adjacentCells.every(c => !blocked.has(c)))!;
  const [a, b] = edge.adjacentCells.map(id => new Map(cells).get(id)!.center);
  const first = await point(page, a.x, a.y), last = await point(page, b.x, b.y);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(last.x, last.y, { steps: 4 });
  await page.mouse.up();
  const { board } = (await save(page)).data;
  expect(board.state.problem).toEqual(initial.state.problem);
  expect(Object.values(board.state.answer.lines)).toHaveLength(1);
});

test('Yajilin (Regions) permits shading a clue without removing it', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0064');
  const initial = (await save(page)).data.board;
  const clue = Object.values(initial.state.problem.numbers).find(n => n.value === '1')!;
  const cell = new Map(initial.topologySettings.topology.cells).get(clue.cellId)!;
  await button(page, 'Player').click();
  await button(page, 'Shade').click();
  await tap(page, isMobile, cell.center);
  const { data, buffer } = await save(page);
  expect(data.board.state.problem).toEqual(initial.state.problem);
  expect(Object.values(data.board.state.answer.surfaces).map(s => s.cellId)).toEqual([clue.cellId]);
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

for (const [id, tool] of [
  ['rule-0122', 'Ice'], ['rule-0173', 'Ice'], ['energy-walk', 'Energy'],
  ['fire-walk', 'Fire'], ['forest-walk', 'Forest'], ['morning-walk', 'Tint'], ['water-walk', 'Water'],
]) {
  test(tool + ' can be erased and restored independently of other givens on ' + id, async ({ page, isMobile }) => {
    await presetEditor(page, id);
    const before = (await save(page)).data.board;
    const [record, mark] = Object.entries(before.state.problem.surfaces)[0];
    const cell = new Map(before.topologySettings.topology.cells).get(mark.cellId)!;
    await button(page, tool).click();
    await tap(page, isMobile, cell.center);
    const { data, buffer } = await save(page);
    const expected = structuredClone(before.state);
    delete expected.problem.surfaces[record];
    expect(data.board.state).toEqual(expected);
    await page.getByTitle('Undo', { exact: true }).first().click();
    expect((await save(page)).data.board.state).toEqual(before.state);
    await page.getByTitle('Redo', { exact: true }).first().click();
    expect((await save(page)).data.board.state).toEqual(expected);
    await open(page, buffer);
    expect((await save(page)).data.board.state).toEqual(expected);
  });
}

test('Koburin distinguishes a slash from a printed zero after reopening', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0488');
  const before = (await save(page)).data.board;
  const clue = Object.values(before.state.problem.numbers).find(n => n.value !== '0')!;
  const cell = new Map(before.topologySettings.topology.cells).get(clue.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, cell.center);
  await button(page, '?').click();
  const { data, buffer } = await save(page);
  const value = (board: Preset['board']) => Object.values(board.state.problem.numbers).find(n => n.cellId === clue.cellId)?.value;
  expect(value(data.board)).toBe('?');
  await expect(page.locator('#puzzle-canvas [data-clue-slash]')).toHaveCount(1);
  await open(page, buffer);
  await expect(page.locator('#puzzle-canvas [data-clue-slash]')).toHaveCount(1);
  await button(page, 'Number').click();
  await tap(page, isMobile, cell.center);
  if (isMobile) await button(page, '0').click();
  else await page.keyboard.press('0');
  expect(value((await save(page)).data.board)).toBe('0');
  await expect(page.locator('#puzzle-canvas [data-clue-slash]')).toHaveCount(0);
});

test('Pencils restores a printed tip and saves a hand-drawn tip on the same cell', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0049');
  const before = (await save(page)).data.board;
  const [id, mark] = Object.entries(before.state.problem.symbols).find(([, s]) => s.symbolType === 'triangle-right-filled')!;
  const cell = new Map(before.topologySettings.topology.cells).get(mark.cellId)!;
  await button(page, 'Tip up').click();
  await tap(page, isMobile, cell.center);
  const changed = (await save(page)).data.board.state;
  expect(changed.problem.symbols[id]).toMatchObject({ cellId: mark.cellId, symbolType: 'triangle-filled' });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(before.state);
  await button(page, 'Tip right').click();
  await tap(page, isMobile, cell.center);
  expect((await save(page)).data.board.state.problem.symbols[id]).toBeUndefined();
  await button(page, 'Solve').click();
  const sdk = page.locator('#puzzle-canvas .solver-layer');
  await expect(sdk.locator('[data-pencil-tip="right"]')).toHaveCount(1);
  await expect(sdk.locator('line')).toHaveCount(26);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Tip right').click();
  await tap(page, isMobile, cell.center);
  const { data, buffer } = await save(page);
  expect(Object.values(data.board.state.answer.symbols)).toEqual([
    expect.objectContaining({ cellId: mark.cellId, pointType: 'cell', symbolType: mark.symbolType }),
  ]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state.answer.symbols).toEqual({});
  await button(page, 'Redo').click();
  expect((await save(page)).data.board.state).toEqual(data.board.state);
  await open(page, buffer);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
});

test('Balloon Box preserves a string and its outline on the same side and remembers folds', async ({ page, isMobile }) => {
  await presetEditor(page, 'balloon-box');
  const option = page.getByRole('checkbox', { name: 'Keep folds apart' });
  await expect(option).not.toBeChecked();
  await option.check();
  const original = (await save(page)).data.board;
  const { topology } = original.topologySettings;
  const clue = Object.values(original.state.problem.numbers)[0];
  const center = topology.cells.find(([id]) => id === clue.cellId)![1].center;
  await button(page, 'Gray cell').click();
  await tap(page, isMobile, center);
  const problem = (await save(page)).data.board.state.problem;
  expect(Object.values(problem.numbers).some(n => n.cellId === clue.cellId)).toBe(false);
  expect(Object.values(problem.surfaces).some(s => s.cellId === clue.cellId)).toBe(true);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(original.state);
  const [edgeId, edge] = topology.edges.find(([, e]) => e.adjacentCells.length === 2 &&
    e.adjacentCells.filter(c => Object.values(original.state.problem.surfaces).some(s => s.cellId === c)).length === 1)!;
  const cells = new Map(topology.cells), vertices = new Map(topology.vertices);
  const drag = async (tool: string, start: Position, end: Position) => {
    await button(page, tool).click();
    const a = await point(page, start.x, start.y), b = await point(page, end.x, end.y);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
  };
  await button(page, 'Player').click();
  const [a,b] = edge.adjacentCells.map(id => cells.get(id)!.center);
  await drag('Line', a, b);
  const path = (await save(page)).data.board.state;
  expect(Object.values(path.answer.lines)).toEqual([expect.objectContaining({ edgeId, lineTarget: 'cell' })]);
  await drag('Border', vertices.get(edge.startVertex)!.position, vertices.get(edge.endVertex)!.position);
  const outline = (await save(page)).data.board.state;
  expect(Object.values(outline.answer.lines)).toHaveLength(2);
  expect(Object.values(outline.answer.lines)).toEqual(expect.arrayContaining([
    expect.objectContaining({ edgeId, lineTarget: 'edge' }),
    expect.objectContaining({ edgeId, lineTarget: 'cell' }),
  ]));
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(path);
  await button(page, 'Redo').click();
  const saved = await save(page);
  expect(saved.data.board.state).toEqual(outline);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(page.locator('footer').getByText('Keep folds apart')).toBeVisible();
  expect((await save(page)).data.board.state).toEqual(outline);
  await drag('Line', b, a);
  expect(Object.values((await save(page)).data.board.state.answer.lines))
    .toEqual([expect.objectContaining({ edgeId, lineTarget: 'edge' })]);
});

test('Pencils distinguishes a center line and a body border across the same side', async ({ page }) => {
  await presetEditor(page, 'rule-0049');
  const { topology } = (await save(page)).data.board.topologySettings;
  const [edgeId, edge] = topology.edges.find(([, e]) => e.adjacentCells.length === 2)!;
  const cells = new Map(topology.cells), vertices = new Map(topology.vertices);
  const drag = async (tool: string, start: Position, end: Position) => {
    await button(page, tool).click();
    const a = await point(page, start.x, start.y), b = await point(page, end.x, end.y);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
  };
  await button(page, 'Player').click();
  const [a,b] = edge.adjacentCells.map(id => cells.get(id)!.center);
  await drag('Line', a, b);
  const path = (await save(page)).data.board.state;
  expect(Object.values(path.answer.lines)).toEqual([expect.objectContaining({ edgeId, lineTarget: 'cell' })]);
  await drag('Border', vertices.get(edge.startVertex)!.position, vertices.get(edge.endVertex)!.position);
  const outline = (await save(page)).data.board.state;
  expect(Object.values(outline.answer.lines)).toEqual([expect.objectContaining({ edgeId, lineTarget: 'edge' })]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state).toEqual(path);
  await button(page, 'Redo').click();
  expect((await save(page)).data.board.state).toEqual(outline);
});

test('School Trip keeps the pillow end through a passage edit, undo and reload', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0058');
  await button(page, 'Solve').click();
  const sdk = page.locator('#puzzle-canvas .solver-layer');
  await expect(sdk.locator('[data-futon]')).toHaveCount(3);
  const beds = await sdk.locator('[data-futon] line').evaluateAll(lines => lines.map(line => {
    const read = (name: string) => Number(line.getAttribute(name));
    return [read('x1'), read('y1'), read('x2'), read('y2')];
  }));
  const passage = await sdk.locator(':scope > polygon').evaluateAll(nodes => nodes.map(node => {
    const r = (node as SVGGraphicsElement).getBBox();
    return { x: r.x + r.width/2, y: r.y + r.height/2 };
  }));
  expect(passage).toHaveLength(6);
  expect(beds.filter(([,y,,v]) => y > v)).toHaveLength(2);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  await button(page, 'Futon').click();
  const placed = page.locator('#puzzle-canvas .line-layer-answer [data-futon]');
  for (const [x,y,u,v] of beds) {
    const a = await point(page, x, y), b = await point(page, u, v);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
  }
  await expect(placed).toHaveCount(3);
  await button(page, 'Passage').click();
  for (const at of passage) await tap(page, isMobile, at);
  const { buffer, data } = await save(page);
  expect(Object.values(data.board.state.answer.lines)).toHaveLength(3);
  expect(Object.values(data.board.state.answer.surfaces)).toHaveLength(6);
  const [x,y] = beds[0];
  await tap(page, isMobile, { x,y });
  await expect(placed).toHaveCount(2);
  await button(page, 'Undo').click();
  await expect(placed).toHaveCount(3);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
  await button(page, 'Redo').click();
  await expect(placed).toHaveCount(2);
  await open(page, buffer);
  await expect(placed).toHaveCount(3);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
  await button(page, 'Check Answer').click();
  await expect(page.getByText('Correct!', { exact: true }).first()).toBeVisible();
});

test('School Trip switches between an unnumbered pillar and a printed zero', async ({ page,isMobile }) => {
  await presetEditor(page, 'rule-0058');
  const { board } = (await save(page)).data;
  const [id,clue] = Object.entries(board.state.problem.numbers).find(([,n]) => n.value === '?')!;
  const cell = new Map(board.topologySettings.topology.cells).get(clue.cellId)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, cell.center);
  if (isMobile) await button(page,'0').click();
  else await page.keyboard.press('0');
  expect((await save(page)).data.board.state.problem.numbers[id]).toMatchObject({ cellId:clue.cellId, value:'0' });
  await button(page,'○').click();
  expect((await save(page)).data.board.state).toEqual(board.state);
});

test('Firewalk renders the same double turn after drawing, undo, redo and reload', async ({ page }) => {
  await presetEditor(page, 'fire-walk');
  await button(page, 'Solve').click();
  const sdk = page.locator('#puzzle-canvas .solver-layer');
  await expect(sdk.locator('[data-fire-bend="urDl"]')).toHaveCount(1);
  const edges = await sdk.locator('line').evaluateAll(lines => lines.map(line => {
    const read = (name: string) => Number(line.getAttribute(name));
    return [read('x1'), read('y1'), read('x2'), read('y2')];
  }));
  expect(edges).toHaveLength(24);
  await button(page, 'Exit').click();
  await button(page, 'Player').click();
  const bends = page.locator('#puzzle-canvas .line-layer-answer [data-fire-bend="urDl"]');
  for (const [x, y, u, v] of edges) {
    const a = await point(page, x, y), b = await point(page, u, v);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
  }
  await expect(bends).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(bends).toHaveCount(0);
  await button(page, 'Redo').click();
  await expect(bends).toHaveCount(1);
  const { buffer, data } = await save(page);
  await open(page, buffer);
  await expect(bends).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(data.board.state);
  await button(page, 'Check Answer').click();
  await expect(page.getByText('Correct!', { exact: true }).first()).toBeVisible();
});

test('Coffee Milk replaces one circle in place and preserves its color on reload', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0401');
  const { board } = (await save(page)).data;
  const { symbols } = board.state.problem;
  const [id, white] = Object.entries(symbols).find(([, m]) => m.symbolType === 'circle')!;
  const center = new Map(board.topologySettings.topology.cells).get(white.cellId)!.center;
  await expect(page.locator('[data-coffee-circle=gray]')).toHaveCount(4);
  await button(page, 'Gray').click();
  await tap(page, isMobile, center);
  await expect(page.locator('[data-coffee-circle=gray]')).toHaveCount(5);
  const edit = await save(page);
  const marks = edit.data.board.state.problem.symbols;
  expect(Object.keys(marks)).toHaveLength(Object.keys(symbols).length);
  expect(marks[id]).toMatchObject({ cellId: white.cellId, symbolType: 'circle-gray' });
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page, 'Back to rules').click();
  await open(page, edit.buffer);
  await expect(page.locator('[data-coffee-circle=gray]')).toHaveCount(5);
  expect((await save(page)).data.board.state.problem.symbols).toEqual(marks);
});

test('Mintonette can replace a printed zero with an open circle', async ({ page, isMobile }) => {
  await presetEditor(page, 'mintonette');
  const { board } = (await save(page)).data;
  const [id, zero] = Object.entries(board.state.problem.numbers).find(([, n]) => n.value === '0')!;
  const center = new Map(board.topologySettings.topology.cells).get(zero.cellId)!.center;
  await expect(page.locator('[data-clue-circle="0"]')).toHaveCount(4);
  await tap(page, isMobile, center);
  await button(page, '?').click();
  const edit = await save(page);
  expect(edit.data.board.state.problem.numbers[id]).toMatchObject({ cellId: zero.cellId, value: '?' });
  await expect(page.locator('[data-clue-circle="?"]')).toHaveCount(3);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page, 'Back to rules').click();
  await open(page, edit.buffer);
  await expect(page.locator('[data-clue-circle="0"]')).toHaveCount(3);
});

test('Army Ants projects paths and lets the player assign a stationary ant a rank', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0163');
  const { board } = (await save(page)).data;
  const cells = new Map(board.topologySettings.topology.cells);
  const top = Math.min(...Array.from(cells.values(), c => c.center.y));
  const fixed = Object.entries(board.state.problem.numbers).find(([, n]) =>
    n.value === '3' && cells.get(n.cellId)!.center.y === top)!;
  const center = cells.get(fixed[1].cellId)!.center;
  await button(page, 'Solve').click();
  await expect(page.locator('#puzzle-canvas .solver-layer line')).toHaveCount(12);
  await expect(page.locator('#puzzle-canvas .solver-layer [data-ant="end"]')).toHaveCount(8);
  await button(page, 'Exit').click();
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  await button(page, '?').click();
  const manual = await save(page);
  expect(manual.data.board.state.problem.numbers[fixed[0]].value).toBe('?');
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'The solver left a stationary ant unnumbered.' })).toBeVisible();
  await expect(page.locator('.solver-layer')).toHaveCount(0);
  await button(page, 'Player').click();
  await button(page, 'Number').click();
  await tap(page, isMobile, center);
  if (isMobile) await button(page, '3').click();
  else await page.keyboard.press('3');
  const ready = await save(page);
  expect(ready.data.board.state.problem).toEqual(manual.data.board.state.problem);
  expect(Object.values(ready.data.board.state.answer.numbers)).toMatchObject([{ cellId: fixed[1].cellId, value: '3' }]);
  await button(page, 'Undo').click();
  expect((await save(page)).data.board.state.answer.numbers).toEqual({});
  await open(page, ready.buffer);
  await expect(page.locator('#puzzle-canvas .number-layer-answer [data-ant="end"]')).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(ready.data.board.state);
});

test('Time Bomb keeps unknown moves playable and accepts the SDK again on undo', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0281');
  const { board } = (await save(page)).data;
  const initial = board.state.problem.numbers;
  const [id, clue] = Object.entries(initial).find(([, n]) => n.value === '2')!;
  const center = new Map(board.topologySettings.topology.cells).get(clue.cellId)!.center;
  const rocks = page.locator('#puzzle-canvas [data-bomb-rock]');
  await expect(rocks).toHaveCount(10);
  await tap(page, isMobile, center);
  await button(page, '?').click();
  const manual = await save(page);
  expect(manual.data.board.state.problem.numbers[id]).toMatchObject({ cellId: clue.cellId, value: '?' });
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'Automatic solving requires numbered bombs' })).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
  await expect(page.getByText('Failed to solve', { exact: true })).toHaveCount(0);
  await page.getByTitle('Undo', { exact: true }).first().click();
  expect((await save(page)).data.board.state).toEqual(board.state);
  await button(page, 'Solve').click();
  await expect(page.locator('#puzzle-canvas .solver-layer line')).toHaveCount(8);
  await button(page, 'Exit').click();
  await button(page, 'Back to rules').click();
  await open(page, manual.buffer);
  await expect(page.locator('[data-clue-circle="?"]')).toHaveCount(1);
  await tap(page, isMobile, center);
  await page.getByTitle('Rock (0)', { exact: true }).first().click();
  await expect(rocks).toHaveCount(11);
  expect((await save(page)).data.board.state.problem.numbers[id]).toMatchObject({ cellId: clue.cellId, value: '0' });
});

for (const [pid, rule, label, remove, manual] of [
  ['firefly', 'rule-0081', 'Firefly', 'No dot', 'Automatic solving needs a dot on every firefly'],
  ['hebiichigo', 'rule-0025', 'Hebi-Ichigo', 'No arrow', 'Automatic solving needs at least one numbered black cell'],
] as const) {
  test(label + ' edits directions and numbers independently and retains the clue ID', async ({ page, isMobile }) => {
    await presetEditor(page, rule);
    const { board } = (await save(page)).data;
    const cells = new Map(board.topologySettings.topology.cells);
    const printed = Object.entries(board.state.problem.numbers).filter(([, n]) => n.value !== '?');
    const [id, clue] = printed[0];
    const sites = page.locator('#puzzle-canvas [data-arrow-site="' + pid + '"]');
    await expect(sites).toHaveCount(Object.keys(board.state.problem.numbers).length);
    await button(page, 'Number').click();
    await tap(page, isMobile, cells.get(clue.cellId)!.center);
    await button(page, remove).click();
    await expect(button(page, remove)).toHaveAttribute('aria-pressed', 'true');
    expect((await save(page)).data.board.state.problem.numbers[id]).toMatchObject({
      cellId: clue.cellId, value: clue.value, direction: 0,
    });
    await button(page, '?').click();
    await button(page, 'Left').click();
    await expect(button(page, 'Left')).toHaveAttribute('aria-pressed', 'true');
    expect((await save(page)).data.board.state.problem.numbers[id]).toMatchObject({
      cellId: clue.cellId, value: '?', direction: 3,
    });
    if (isMobile) await button(page, '2').click();
    else await page.keyboard.press('2');
    await expect(sites.and(page.locator('[data-direction="3"][data-clue="2"]'))).toHaveCount(1);
    await page.getByTitle('Undo', { exact: true }).first().click();
    await page.getByTitle('Redo', { exact: true }).first().click();
    expect((await save(page)).data.board.state.problem.numbers[id]).toMatchObject({
      cellId: clue.cellId, value: '2', direction: 3,
    });

    if (pid === 'firefly') await button(page, remove).click();
    else {
      await button(page, '?').click();
      for (const [, n] of printed.slice(1)) {
        await tap(page, isMobile, cells.get(n.cellId)!.center);
        await button(page, '?').click();
      }
    }
    const changed = await save(page);
    await button(page, 'Solve').click();
    await expect(page.getByRole('status').filter({ hasText: manual })).toBeVisible();
    await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
    await button(page, 'Back to rules').click();
    await open(page, changed.buffer);
    expect((await save(page)).data.board.state).toEqual(changed.data.board.state);
  });
}

test('Yajisan-Sokoban keeps the arrow, cover, box and forbidden mark on one cell across reloads', async ({ page,isMobile }) => {
  await presetEditor(page,'rule-0490');
  const { board } = (await save(page)).data;
  const [id, box] = Object.entries(board.state.problem.numbers).find(([,n]) => n.value === 'box')!;
  const center = new Map(board.topologySettings.topology.cells).get(box.cellId)!.center;
  const boxes = page.locator('#puzzle-canvas [data-box="start"]');
  await expect(boxes).toHaveCount(6);
  await button(page,'Number').click();
  await tap(page,isMobile,center);
  await button(page,'Left').click();
  await button(page,'Must cover').click();
  const clue = async () => (await save(page)).data.board.state.problem.numbers[id];
  expect(await clue()).toMatchObject({ cellId:box.cellId, value:'∞', direction:3 });
  if (isMobile) await button(page,'2').click();
  else await page.keyboard.press('2');
  expect(await clue()).toMatchObject({ value:'2', direction:3 });
  await button(page,'Box').click();
  expect(await clue()).toMatchObject({ value:'box', direction:0 });
  await expect(boxes).toHaveCount(6);
  await button(page,'Forbidden square').click();
  await page.getByTitle('Undo', { exact:true }).first().click();
  await expect(boxes).toHaveCount(6);
  await page.getByTitle('Redo', { exact:true }).first().click();
  await expect(boxes).toHaveCount(5);
  const changed = await save(page);
  expect(changed.data.board.state.problem.numbers[id]).toMatchObject({ cellId:box.cellId, value:'wall', direction:0 });
  await button(page,'Solve').click();
  await expect(page.getByRole('status').filter({hasText:'For boards with forbidden squares'})).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
  await button(page,'Back to rules').click();
  await open(page,changed.buffer);
  expect((await save(page)).data.board.state).toEqual(changed.data.board.state);
});

test('Building Walk edits floors at S and G and restores the floor limit', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0385');
  const { board } = (await save(page)).data;
  const [id, clue] = Object.entries(board.state.problem.numbers).find(([, n]) => n.value === 'start/3')!;
  await tap(page, isMobile, new Map(board.topologySettings.topology.cells).get(clue.cellId)!.center);
  await expect(button(page, 'Start S')).toHaveAttribute('aria-pressed', 'true');
  if (isMobile) await button(page, 'Backspace').click();
  else await page.keyboard.press('Backspace');
  await expect(page.locator('[data-floor-clue="start"]')).toHaveCount(1);
  await button(page, 'Goal G').click();
  await button(page, '4').click();
  await expect(page.locator('[data-floor-clue="finish/4"]')).toHaveCount(1);
  await button(page, 'Lift down').click();
  await expect(page.locator('[data-floor-clue="lift-down"]')).toHaveCount(1);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await button(page, 'Start S').click();
  const limit = page.getByRole('checkbox', { name: 'Allow floors above the largest number' });
  await limit.check();
  const saved = await save(page);
  expect(saved.data.board.state.problem.numbers[id]).toMatchObject({ cellId: clue.cellId, value: 'start/4' });
  expect(saved.data.board.state.problem.ruleParameters?.unlimitedFloors).toBe(true);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(limit).not.toBeChecked();
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(limit).toBeChecked();
  await expect(page.locator('[data-floor-clue="start/4"]')).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'Automatic solving needs a printed number' })).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
});

test('Herugolf can replace water with a hole or a ball and keep unnumbered balls for manual play', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0015');
  const { board } = (await save(page)).data;
  const cells = new Map(board.topologySettings.topology.cells);
  const clues = Object.entries(board.state.problem.numbers);
  const [, water] = clues.find(([, n]) => n.value === 'water')!;
  const [bid, ball] = clues.find(([, n]) => n.value === '4')!;
  await tap(page, isMobile, cells.get(water.cellId)!.center);
  await expect(button(page, 'Water')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Hole').click();
  await expect(page.locator('[data-golf-clue="hole"]')).toHaveCount(6);
  await button(page, 'Water').click();
  await expect(page.locator('[data-golf-clue="hole"]')).toHaveCount(5);
  await tap(page, isMobile, cells.get(ball.cellId)!.center);
  await button(page, '○').click();
  await expect(page.locator('[data-clue-circle="?"]')).toHaveCount(1);
  const saved = await save(page);
  expect(saved.data.board.state.problem.numbers[bid]).toMatchObject({ cellId: ball.cellId, value: '?' });
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'For unnumbered balls' })).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
});

test('Castle Wall edits the side, direction and count on the same wall across a reload', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0119');
  const { board } = (await save(page)).data;
  const [id, clue] = Object.entries(board.state.problem.numbers)
    .find(([, n]) => n.value === '2' && n.direction === 4)!;
  await button(page, 'Number').click();
  await tap(page, isMobile, new Map(board.topologySettings.topology.cells).get(clue.cellId)!.center);
  await button(page, 'Gray wall').click();
  await expect(button(page, 'Gray wall')).toHaveAttribute('aria-pressed', 'true');
  expect((await save(page)).data.board.state.problem.numbers[id]).not.toHaveProperty('clueShade');
  await button(page, 'White wall').click();
  await button(page, 'Left').click();
  await button(page, '?').click();
  if (isMobile) await button(page, '0').click();
  else await page.keyboard.press('0');
  const white = page.locator('[data-arrow-site="castle"][data-clue="0"][data-direction="3"] [data-castle-wall="white"]');
  await expect(white).toHaveCount(1);
  await button(page, 'Black wall').click();
  await expect(white).toHaveCount(0);
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(white).toHaveCount(1);
  const saved = await save(page);
  expect(saved.data.board.state.problem.numbers[id]).toMatchObject({
    cellId: clue.cellId, clueShade: 'white', direction: 3, value: '0',
  });
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(white).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Loop Special can replace a pipe with a blank or numbered circle and restore it', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0091');
  const { board } = (await save(page)).data;
  const [id, clue] = Object.entries(board.state.problem.numbers).find(([, n]) => n.value === 'pipe-rd')!;
  await tap(page, isMobile, new Map(board.topologySettings.topology.cells).get(clue.cellId)!.center);
  await button(page, 'Cross pipe').click();
  const cross = page.locator('[data-loop-pipe="pipe-cross"]');
  await expect(cross).toHaveCount(1);
  await button(page, '○').click();
  await expect(cross).toHaveCount(0);
  await expect(page.locator('[data-clue-circle="?"]')).toHaveCount(1);
  await button(page, '0').click();
  await expect(page.locator('[data-clue-circle="0"]')).toHaveCount(1);
  expect((await save(page)).data.board.state.problem.numbers[id]).toMatchObject({ cellId: clue.cellId, value: '0' });
  await page.getByTitle('Undo', { exact: true }).first().click();
  await page.getByTitle('Undo', { exact: true }).first().click();
  await expect(cross).toHaveCount(1);
  const saved = await save(page);
  await button(page, 'Back to rules').click();
  await catalog(page);
  await open(page, saved.buffer);
  await expect(cross).toHaveCount(1);
  expect((await save(page)).data.board.state).toEqual(saved.data.board.state);
});

test('Loop Special solves the same printed class with zero and leaves its label intact', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0091');
  const { board } = (await save(page)).data;
  const cells = new Map(board.topologySettings.topology.cells);
  const circles = Object.values(board.state.problem.numbers).filter(n => n.value === '1');
  expect(circles).toHaveLength(3);
  for (const circle of circles) {
    await tap(page, isMobile, cells.get(circle.cellId)!.center);
    await button(page, '○').click();
    await button(page, '0').click();
  }
  await button(page, 'Solve').click();
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer line')).toHaveCount(26);
  await button(page, 'Exit').click();
  await expect(page.locator('[data-clue-circle="0"]')).toHaveCount(3);
  const saved = await save(page);
  expect(Object.values(saved.data.board.state.problem.numbers).filter(n => n.value === '0')).toHaveLength(3);
});

test('Castle Wall explains why a board that permits an empty SDK result needs manual play', async ({ page, isMobile }) => {
  await presetEditor(page, 'rule-0119');
  const { board } = (await save(page)).data;
  const cells = new Map(board.topologySettings.topology.cells);
  await button(page, 'Number').click();
  for (const wall of Object.values(board.state.problem.numbers)) {
    if (wall.clueShade !== 'white' && !(Number(wall.value) > 0)) continue;
    await tap(page, isMobile, cells.get(wall.cellId)!.center);
    await button(page, 'Gray wall').click();
    await button(page, '?').click();
  }
  await button(page, 'Solve').click();
  await expect(page.getByRole('status').filter({ hasText: 'Automatic solving needs a white wall' })).toBeVisible();
  await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
});
