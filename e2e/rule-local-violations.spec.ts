import type { Page, TestInfo } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import tours from './fixtures/room-tours.json' with { type: 'json' };
import divisions from './fixtures/answer-divisions.json' with { type: 'json' };
import directions from './fixtures/direction-letters.json' with { type: 'json' };
import geometry from './fixtures/diagonal-vertices.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

async function open(page: Page, info: TestInfo, id: string, en: string[], ja?: string[], lang: 'ja' | 'en' = 'en') {
  const source = [tours, divisions, directions, geometry].map(group =>
    group.records.find(row => row.id === id)).find(Boolean)!;
  const record = {
    ...source, en, ja: ja ?? source.ja,
    constraintRefs: {
      ja: (ja ?? source.ja).map(() => source.constraintRefs.ja[0]),
      en: en.map(() => source.constraintRefs.en[0]),
    },
  };
  const sample = { ...geometry, examples: 1, records: [record] };
  const board = await openBoardExample(page, info, sample, record.editor.tools[0], lang);
  const tool = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
  const status = page.locator('.rule-board-tools [role=status]');
  const marked = page.locator('.manual-review li mark');
  const guide = page.locator('.manual-review summary');
  const cells = page.locator('#puzzle-canvas [fill="#dc2626"]');
  const vertices = page.locator('#puzzle-canvas [data-violation-vertex]');
  const segments = page.locator('#puzzle-canvas [data-violation-segment]');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const show = async (sentence: string) => {
    await status.getByRole('button').press('Enter');
    await expect(guide).toBeFocused();
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveText(sentence);
    await expect(marked).toBeInViewport();
  };
  const showAndClose = async (sentence: string) => {
    const original = await grid.boundingBox();
    await show(sentence);
    await guide.click();
    // The canvas refits through ResizeObserver. Do not compute the next
    // input coordinate partway through restoring its previous dimensions.
    await expect.poll(() => grid.boundingBox()).toEqual(original);
  };
  const clear = async () => {
    await expect(marked).toHaveCount(0);
    await expect(cells).toHaveCount(0);
    await expect(vertices).toHaveCount(0);
    await expect(segments).toHaveCount(0);
    await expect(status.getByRole('button')).toHaveCount(0);
  };
  return { ...board, tool, status, marked, guide, cells, vertices, segments, grid, show, showAndClose, clear };
}

test('a three-way junction marks only its own cell and three lines, and can be dismissed', async ({ page }, info) => {
  const sentence = 'Draw a single loop through cell centres.';
  const { stroke, grid, button, verify, show, status, cells, segments, clear } =
    await open(page, info, 'country-road', ['Follow the room clues.', sentence]);
  const original = await grid.boundingBox();
  await stroke(.5, .5, .5, 2.5);
  await stroke(.5, 1.5, 1.5, 1.5);
  await verify('conflict');
  await expect(status).toHaveText('At least three lines meet in this cell.');
  await expect(cells).toHaveCount(1);
  await expect(segments).toHaveCount(3);
  await expect(segments.first()).toHaveAttribute('data-violation-segment', 'cell');
  expect(await grid.boundingBox()).toEqual(original);
  await show(sentence);
  await button('Dismiss explanation and highlights').click();
  await clear();
  await expect(status).toHaveAttribute('data-result', 'conflict');
  await expect(button('Check progress')).toBeFocused();
  await button('Undo').click();
  await verify('possible');
  await clear();
});

test('a prohibited photo border highlights both circles and their shared side', async ({ page }, info) => {
  const sentence = 'Keep two circles that share a side together.';
  const { verify, show, guide, stroke, status, segments, cells, button, clear } =
    await open(page, info, 'family-photo', [sentence, 'Count circles in each rectangle.']);
  await stroke(1, 0, 1, 1);
  await verify('conflict');
  await expect(status).toHaveText('A border separates adjacent circles.');
  await expect(segments).toHaveCount(1);
  await expect(segments).toHaveAttribute('data-violation-segment', 'vertex');
  await expect(cells).toHaveCount(2);
  await show(sentence);
  await guide.press('Escape');
  await clear();
  await button('Undo').click();
  await stroke(0, 1, 2, 1);
  await verify('correct');
  await clear();
});

test('Makaro links a duplicate to the room rule and clears it on editing', async ({ page }, info) => {
  const sentence = 'Place the digits in a room using each once.';
  const { verify, cell, tool, status, cells, showAndClose, clear, mode } =
    await open(page, info, 'makaro', [sentence, 'Check the arrows.']);
  await cell(1, 0);
  await tool('2').click();
  await verify('conflict');
  await expect(status).toHaveText('A number repeats in this room.');
  await expect(cells).toHaveCount(2);
  await showAndClose(sentence);
  await cell(1, 0);
  await tool('1').click();
  await clear();
  await verify('possible');
  await verify('incorrect');
  await expect(status).toHaveText('Some white cells need numbers.');
  await expect(cells).toHaveCount(1);
  await mode('Editor');
  await mode('Player');
  await clear();
});

for (const lang of ['ja', 'en'] as const) {
  test('Slant points to the correct sentence across translations in ' + lang, async ({ page }, info) => {
    const ja = ['すべてのマスに斜線を入れます。', '数字はその点に来る斜線の本数です。'];
    const en = ['Count the lines meeting at a numbered vertex.', 'Draw a diagonal in every square.'];
    const { verify, cell, tool, status, cells, vertices, showAndClose, clear, marked } =
      await open(page, info, 'slant', en, ja, lang);
    const japanese = lang === 'ja';
    await verify('possible');
    await clear();
    await verify('incorrect');
    await expect(cells).toHaveCount(4);
    await expect(marked).toHaveText(japanese ? ja[0] : en[1]);
    await tool(japanese ? '右上がり' : 'Upward diagonal').click();
    await cell(0, 0);
    await clear();
    await verify('conflict');
    await expect(status).toHaveText(japanese ? '集まる斜線の本数が数字と合いません。' :
      'The diagonal count conflicts with this number.');
    await expect(cells).toHaveCount(1);
    await expect(vertices).toHaveCount(1);
    await showAndClose(japanese ? ja[1] : en[0]);
    await tool(japanese ? '右下がり' : 'Downward diagonal').click();
    await cell(0, 0);
    await clear();
    await verify('possible');
  });
}

test('a segment skipping a mark can be undone after viewing its rule', async ({ page }, info) => {
  const sentence = 'Draw a loop visiting each mark once.';
  const { verify, tap, status, segments, vertices, showAndClose, clear, button } =
    await open(page, info, 'angle-loop', ['Check the angle markers.', sentence]);
  await tap(0, 0);
  await tap(0, 4);
  await verify('conflict');
  await expect(status).toHaveText('A segment skips a mark.');
  await expect(vertices).toHaveCount(1);
  await expect(segments).toHaveCount(1);
  await showAndClose(sentence);
  await button('Undo').click();
  await clear();
  await verify('possible');
  await button('Redo').click();
  await verify('incorrect');
  await expect(segments).toHaveCount(1);
});

test('a global Shakashaka conflict without enough local evidence keeps just the verdict', async ({ page }, info) => {
  const sentence = 'A number counts adjacent cells containing a triangle.';
  const { verify, cell, tool, clear, show, status } = await open(page, info, 'shakashaka', [sentence]);
  await tool('White cell').click();
  await cell(0, 0);
  await verify('conflict');
  await clear();
  await cell(1, 1);
  await verify('conflict');
  await expect(status).toHaveText('The adjacent triangle count conflicts with this number.');
  await expect(page.locator('[data-violation-cell]')).toHaveCount(2);
  await show(sentence);
});

test('a triangle trapping a 45-degree white corner marks the exact frame vertex', async ({ page }, info) => {
  const sentence = 'Each white area must be a rectangle.';
  const { verify, tool, status, cell, vertices, showAndClose, clear } =
    await open(page, info, 'shakashaka', [sentence, 'A number counts adjacent cells containing a triangle.']);
  await tool('Upper right').click();
  await cell(0, 0);
  await verify('conflict');
  await expect(status).toHaveText('The white area cannot form a rectangle at this corner.');
  await expect(vertices).toHaveCount(1);
  await showAndClose(sentence);
  await tool('Upper left').click();
  await cell(0, 0);
  await verify('possible');
  await clear();
});

test('four meeting mat edges share a highlighted vertex and stay editable', async ({ page }, info) => {
  const sentence = 'Four mats cannot meet at a point.';
  const { verify, status, stroke, vertices, segments, showAndClose, clear, button } =
    await open(page, info, 'uso-tatami', ['Cover the board with mats.', sentence]);
  await stroke(0, 1, 2, 1);
  await stroke(1, 0, 1, 2);
  await verify('conflict');
  await expect(status).toHaveText('Four mat borders meet at one point.');
  await expect(vertices).toHaveCount(1);
  await expect(segments).toHaveCount(4);
  await showAndClose(sentence);
  await button('Undo').click();
  await clear();
});

test('NIKOJI checks shapes of rooms with A and a only when their boundaries are fixed', async ({ page }, info) => {
  const sentence = 'Sliding equal letters together aligns their rooms cell for cell. Other letters need different shapes.';
  const { verify, status, stroke, cells, showAndClose, clear, button } =
    await open(page, info, 'nikoji', ['Put one letter in each room.', sentence]);
  await stroke(0, 1, 1, 1);
  await stroke(1, 0, 1, 1);
  await verify('possible');
  await clear();
  await stroke(0, 2, 1, 2);
  await verify('conflict');
  await expect(status).toHaveText('Different letters have rooms of the same shape.');
  await expect(cells).toHaveCount(2);
  await showAndClose(sentence);
  await button('Undo').click();
  await clear();
  await verify('possible');
});
