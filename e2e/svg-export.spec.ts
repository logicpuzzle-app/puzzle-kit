import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const loop = readFileSync('e2e/fixtures/penpa-loop.url.txt', 'utf8').trim();
const fleet = readFileSync('e2e/fixtures/penpa-battleships.url.txt', 'utf8').trim();

test.use({ locale: 'ja-JP' });

async function loadLoop(page: Page) {
  await page.locator('#sx-url').fill(loop);
  await page.getByRole('button', { name: '読み込む', exact: true }).click();
}

test('starts with an empty 10 by 10 grid and restores it after an import', async ({ page }) => {
  await page.goto('/svg-export');
  async function expectBlankGrid() {
    await expect(page.getByText('10 × 10 マス')).toBeAttached();
    await expect(page.getByText('問題 0件 · 解答 0件')).toBeAttached();
    await expect(page.getByRole('button', { name: '問題のみ' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: '解答入り' })).toBeDisabled();
    await expect(page.locator('#problem-grid path')).toHaveCount(180);
    await expect(page.locator('#problem > :not(#problem-grid, #problem-frame), #solution')).toHaveCount(0);
  }
  await expectBlankGrid();
  await loadLoop(page);
  await expect(page.locator('#solution')).toHaveCount(1);
  await page.getByRole('button', { name: 'サンプルを表示' }).click();
  await expectBlankGrid();
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'PDFを保存' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe('sample-problem.pdf');
  expect(readFileSync(await pdf.path(), 'latin1').match(/\/Type \/OCG\b/g)).toHaveLength(1);
});

test('print export separates the answer, keeps text, and keeps nested PDF groups by default', async ({
  page,
}) => {
  await page.goto('/svg-export/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await loadLoop(page);
  await expect(page.getByLabel('ファイル名')).toHaveValue('puzzle');
  await expect(page.locator('#solution-edge path')).toHaveCount(1);
  // WebKit can miss the glyph when Playwright targets SVG text directly.
  // Click the group that owns the handler and check the same label moved.
  await page.locator('#problem-label g[data-edit]').filter({ hasText: /^A$/ }).click();
  await expect(page.locator('#problem-letters text')).toHaveText('A');
  await expect(page.locator('#problem-label text')).toHaveCount(3);
  await page.getByLabel('マスの一辺').fill('10');
  await button('線・塗り').click();
  await page.getByLabel('外枠の太さ').fill('1.5');
  await expect(page.locator('#problem-frame path').last()).toHaveAttribute('stroke-width', '1.5');
  await page.getByLabel('連続する線を1本のパスにまとめる').uncheck();
  await expect(page.locator('#solution-edge path')).toHaveCount(42);
  const [pdf] = await Promise.all([page.waitForEvent('download'), button('PDFを保存').click()]);
  expect(pdf.suggestedFilename()).toBe('puzzle-solution.pdf');
  const pdfData = readFileSync(await pdf.path()).toString('latin1');
  expect(pdfData.match(/\/Type \/OCG\b/g)).toHaveLength(2);
  expect(pdfData).toContain('/Name /r0');
  expect(pdfData).toContain('/Name /c0');
  expect(pdfData.match(/\/Name \/frame\b/g)).toHaveLength(1);
  expect(pdfData).not.toContain('/Name /perimeter');
  expect(pdfData).not.toContain('/Name /edge');
  expect(pdfData).toContain('/OCProperties');
  await button('問題のみ').click();
  await expect(page.locator('#solution')).toHaveCount(0);
  const [svg] = await Promise.all([page.waitForEvent('download'), button('SVG').click()]);
  const xml = readFileSync(await svg.path(), 'utf8');
  expect(xml).toContain('width="104mm"');
  expect(xml).toContain('<text');
  expect(xml).toContain('id="problem-grid-row-r0"');
  expect(xml).toContain('id="problem-grid-column-c8"');
  expect(xml.match(/<path /g)).toHaveLength(182);
  expect(xml).not.toMatch(/solution|data-edit|penpa-edit/);
});

test('failed or incomplete imports cannot accidentally export a different board', async ({ page }) => {
  await page.goto('/svg-export');
  const input = page.locator('#sx-url');
  const download = page.getByRole('button', { name: 'PDFを保存' });
  for (const url of ['invalid', fleet]) {
    await input.fill(url);
    await expect(download).toBeDisabled();
    await input.press('Enter');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(download).toBeDisabled();
  }
  await expect(page.getByRole('alert')).toContainText('symbol 16件');
  await page.getByRole('button', { name: 'サンプルを表示' }).click();
  await expect(download).toBeEnabled();
});

test('groups the complete rim under one frame independently of the interior grid', async ({ page }) => {
  await page.goto('/svg-export');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('線・塗り').click();
  const rim = page.locator('#problem-frame > path');
  await expect(rim).toHaveCount(2);
  await expect(page.locator('#problem-grid-perimeter, #solution-frame')).toHaveCount(0);
  const frame = rim.last();
  const perimeter = rim.first();
  const original = await frame.getAttribute('d');
  const grid = await perimeter.getAttribute('d');
  expect(original).not.toBe(grid);
  await page.getByLabel('外枠の太さ').fill('3');
  await expect(frame).not.toHaveAttribute('d', original!);
  await expect(perimeter).toHaveAttribute('d', grid!);
  await page.getByLabel('外枠を内罫と同じにする').check();
  await expect(frame).toHaveAttribute('d', grid!);
  await expect(rim).toHaveCount(1);
  await button('初期化').click();
  await expect(frame).toHaveAttribute('d', original!);
  await expect(perimeter).toHaveAttribute('d', grid!);
});

test('digit width and outline can be overridden, saved, and reset', async ({ page }) => {
  await page.goto('/svg-export');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await loadLoop(page);
  await button('文字').click();
  const digit = page.locator('#problem-clue text').first();
  await expect(digit).toHaveText(/^[０-９]+$/);
  await expect(digit).toHaveAttribute('stroke-width', '0.2');
  const auto = page.getByLabel('縁取り幅を自動調整');
  await auto.uncheck();
  await page.getByLabel('数字を全角にする').uncheck();
  const width = page.getByLabel('数字の縁取り幅');
  await width.fill('0');
  await expect(digit).not.toHaveAttribute('stroke-width');
  await expect(digit).toHaveText(/^[0-9]+$/);
  await width.fill('0.35');
  const [layout] = await Promise.all([page.waitForEvent('download'), button('設定を保存').click()]);
  await button('初期化').click();
  await expect(auto).toBeChecked();
  await expect(digit).toHaveText(/^[０-９]+$/);
  await page.getByLabel('設定JSON').setInputFiles(await layout.path());
  await expect(width).toHaveValue('0.35');
  await expect(digit).toHaveAttribute('stroke-width', '0.35');
  await expect(digit).toHaveText(/^[0-9]+$/);
  const [svg] = await Promise.all([page.waitForEvent('download'), button('SVG').click()]);
  expect(readFileSync(await svg.path(), 'utf8')).toMatch(
    /<text [^>]*stroke-width="0.35"[^>]*>[0-9]+<\/text>/,
  );
});

test('given and solution text have separate settings in the preview and exports', async ({ page }) => {
  const source = [
    'square,2,2,38,0,1,1', '[0,0,0,0]', '{}',
    JSON.stringify({ number: { 14: ['1', 1, '1'] } }),
    JSON.stringify({ number: { 15: ['2', 1, '1'] } }), '[14,1,5,1]',
  ].join('\n');
  await page.goto('/svg-export');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.locator('#sx-url').fill('https://swaroopg92.github.io/penpa-edit/#m=edit&p=' + deflateRawSync(source).toString('base64'));
  await button('読み込む').click();
  await button('文字').click();
  const clue = page.locator('#problem-clue text');
  const answer = page.locator('#solution-clue text');
  await expect(clue).toHaveAttribute('fill', '#000000');
  await expect(answer).toHaveAttribute('fill', '#666666');
  await page.getByLabel('解答のK濃度', { exact: true }).fill('40');
  await page.getByLabel('解答のサイズ').fill('15');
  await page.getByLabel('解答の書体').selectOption('IPAexMincho');
  await expect(answer).toHaveAttribute('fill', '#999999');
  await expect(answer).toHaveAttribute('stroke', '#999999');
  await expect(answer).toHaveAttribute('font-size', '15');
  await expect(answer).toHaveAttribute('font-family', 'IPAexMincho');
  await expect(clue).toHaveAttribute('font-size', '21');
  await expect(clue).toHaveAttribute('font-family', 'IPAexGothic');
  const [layout] = await Promise.all([page.waitForEvent('download'), button('設定を保存').click()]);
  await button('初期化').click();
  await expect(answer).toHaveAttribute('fill', '#666666');
  await page.getByLabel('設定JSON').setInputFiles(await layout.path());
  await expect(answer).toHaveAttribute('fill', '#999999');
  const [svg] = await Promise.all([page.waitForEvent('download'), button('SVG').click()]);
  expect(readFileSync(await svg.path(), 'utf8')).toContain('fill="#999999"');
  const [pdf] = await Promise.all([page.waitForEvent('download'), button('PDFを保存').click()]);
  const doc = await PDFDocument.load(readFileSync(await pdf.path()));
  const forms = doc.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  const stream = (name: string) => {
    const form = forms.lookup(PDFName.of(name));
    if (!(form instanceof PDFRawStream)) throw new Error(`Missing PDF layer: ${name}`);
    return new TextDecoder().decode(decodePDFRawStream(form).decode());
  };
  expect(stream('solution')).toContain('BT /IPAexMincho 15 Tf 2 Tr 0 0 0 0.4 k');
  expect(stream('problem')).toContain('BT /IPAexGothic 21 Tf 2 Tr 0 0 0 1 k');
});

test('standalone arrows default to short and restore older saved styles', async ({ page }) => {
  const source = [
    'square,2,2,38,0,1,1', '[0,0,0,0]', '{}',
    JSON.stringify({ number: { 14: ['↘', 1, '1'] } }), '', '[14,1,5,1]',
  ].join('\n');
  await page.goto('/svg-export');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const input = page.locator('#sx-url');
  await input.fill('https://swaroopg92.github.io/penpa-edit/#m=edit&p=' + deflateRawSync(source).toString('base64'));
  await button('読み込む').click();
  await button('線・塗り').click();
  const shaft = page.locator('#problem-arrow-arrows-arrow0 path').first();
  const initial = await shaft.getAttribute('d');
  await expect(page.locator('#problem-grid path').first()).toHaveAttribute('stroke-linecap', 'round');
  await expect(page.getByRole('button', { name: /矢印に切り替え/ })).toHaveCount(0);
  await expect(shaft).toHaveAttribute('stroke-linecap', 'round');
  const [svg] = await Promise.all([page.waitForEvent('download'), button('SVG').click()]);
  expect(readFileSync(await svg.path(), 'utf8')).toContain(await shaft.getAttribute('d'));
  const [layout] = await Promise.all([page.waitForEvent('download'), button('設定を保存').click()]);
  const saved = JSON.parse(readFileSync(await layout.path(), 'utf8'));
  expect(saved.settings.arrowStyle).toBe('short');
  saved.settings.arrowStyle = 'long';
  await page.getByLabel('設定JSON').setInputFiles({
    name: 'previous.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await expect(shaft).not.toHaveAttribute('d', initial!);
  await button('初期化').click();
  await expect(shaft).toHaveAttribute('d', initial!);
});

test('PDF grouping modes can be selected explicitly', async ({ page }) => {
  await page.goto('/svg-export/');
  await loadLoop(page);
  const grouping = page.getByLabel('PDFのグループ化');
  await expect(grouping).toHaveValue('nested');
  for (const mode of ['layers', 'none']) {
    await grouping.selectOption(mode);
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'PDFを保存' }).click(),
    ]);
    const data = readFileSync(await pdf.path()).toString('latin1');
    if (mode === 'layers') expect(data.match(/\/Subtype \/Form\b/g)).toHaveLength(2);
    else expect(data).not.toContain('/Subtype /Form');
  }
});

test.describe('English board export', () => {
  test.use({ locale: 'en-US' });

  test('uses the browser locale and keeps the selected language and board settings', async ({ page }) => {
    await page.goto('/svg-export');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(page).toHaveTitle('Export board | Puzzle Kit');
    await expect(button('With solution')).toBeDisabled();
    const url = page.getByLabel('Penpa+ URL');
    await url.fill('invalid');
    await button('Load').click();
    await expect(page.getByRole('alert')).toContainText('Paste a Penpa+ edit URL');
    await button('日本語').click();
    await expect(page.getByRole('alert')).toContainText('編集用URL');
    await page.reload();
    await expect(page).toHaveTitle('盤面の書き出し | Puzzle Kit');
    await loadLoop(page);
    await page.getByLabel('マスの一辺').fill('10');
    await button('English').click();
    await expect(page.getByLabel('Cell width')).toHaveValue('10');
    await expect(button('With solution')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('PDF grouping')).toHaveValue('nested');
    await button('Lines & fills').click();
    await expect(page.getByLabel('Frame width')).toBeVisible();
    await button('Text').click();
    await expect(page.getByLabel('Use full-width digits')).toBeChecked();
    const [pdf] = await Promise.all([page.waitForEvent('download'), button('Save PDF').click()]);
    const data = readFileSync(await pdf.path(), 'latin1');
    for (const layer of ['Puzzle', 'Solution']) {
      const hex = Buffer.from(layer, 'utf16le').swap16().toString('hex').toUpperCase();
      expect(data).toContain('/Name <FEFF' + hex + '>');
    }
    await url.fill(fleet);
    await button('Load').click();
    await expect(page.getByRole('alert')).toContainText('Puzzle (symbol × 16)');
    await expect(button('Save PDF')).toBeDisabled();
  });
});
