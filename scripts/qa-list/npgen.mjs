import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import lz from 'lz-string';
import { initSync, parse_npgen_xml } from '../../src/wasm/npgen/npgen.js';
import { suite } from './registry.mjs';

const fixture = name => readFileSync(new URL('../../e2e/fixtures/xml-' + name + '.xml', import.meta.url));
const six = fixture('six');
const digits = Array.from({ length: 36 }, (_, i) => 1 + 2 * Math.floor(i / 12) + Math.floor((i % 6) / 3));
function explicit(labels) {
  return Buffer.from(six.toString().replace('default-block="on"', 'default-block="off"')
    .replace('</constraint>', '<group block="on">' + labels.join(' ') + '</group></constraint>'));
}

function readXml(bytes) {
  initSync({ module: readFileSync(new URL('../../src/wasm/npgen/npgen_bg.wasm', import.meta.url)) });
  const data = parse_npgen_xml(bytes.toString());
  try {
    return {
      count: data.group_count, groups: [...data.group_labels()], vertical: data.vertical, horizontal: data.horizontal,
      problem: [...data.problem()], solution: [...data.solution()], pattern: [...data.pattern()],
      hidden: [...data.hidden()], seed: [...data.seed()],
    };
  } finally { data.free(); }
}

function testXml(key, run) {
  suite(key, '/master', async ctx => {
    const { page, title, button } = ctx;
    await title('新規作成 (Ctrl+N)').click();
    await button('NPGenerator…').click();
    await page.getByRole('heading', { name: 'NPGenerator 2007' }).waitFor();
    const load = async buffer => {
      const file = page.locator('input[type="file"][accept*="xml"]');
      await file.setInputFiles({ name: 'test.xml', mimeType: 'application/xml', buffer });
      await page.locator('input[type="file"][accept*="xml"]:enabled').waitFor({ state: 'attached' });
      await button('問題をpuzzle-kitへ反映').waitFor();
    };
    await run({ ...ctx, load });
  }, { clipboard: 'ok' });
}

testXml('npblocks', async ({ load, page, button, master, record, save }) => {
  await load(six);
  const cells = page.getByRole('grid', { name: '生成された問題' }).getByRole('gridcell');
  const borders = await cells.evaluateAll(nodes => nodes.map(node =>
    [node.style.borderRightWidth, node.style.borderBottomWidth]));
  assert.equal(borders.length, 36);
  const ok = borders.every(([r, b], i) =>
    r === (i % 3 === 2 ? '2px' : '1px') && b === (i % 12 >= 6 ? '2px' : '1px'));
  await button('問題と解答を反映').click();
  await page.getByRole('heading', { name: 'NPGenerator 2007' }).waitFor({ state: 'hidden' });
  const board = await master();
  const { grid, state } = JSON.parse(board);
  assert.equal(Object.keys(state.problem.numbers).length, 30);
  assert.equal(Object.keys(state.answer.numbers).length, 6);
  const labels = Object.values(state.problem.roomMap);
  const nonIntegers = labels.filter(n => !Number.isInteger(n)).length;
  assert.equal(labels.length, 36);
  const good = ok && grid.blockCols === 3 && grid.blockRows === 2 &&
    digits.every(n => labels.filter(label => label === n).length === 6);
  if (!good) assert(nonIntegers > 0);
  await record('NP-07', '6×6の既定領域付きXML', '6×6のXMLを読み込み、罫線を確認して「問題と解答を反映」から保存する。',
    '幅3・高さ2の領域が6個あり、問題30マスと解答6マスを保存する。',
    good ? '36マスの罫線が一致。保存した6領域に各6マス、問題30マスと解答6マス。'
      : '保存した36マスのうち' + nonIntegers + 'マスの領域番号が小数になった。',
    [save('six.xml', six), save('six.json', board)], good ? '合格' : '要修正');
});

testXml('npexplicit', async ({ load, page, button, record, save }) => {
  const source = explicit(digits);
  await load(source);
  const copy = button('SudokuPad URL をコピー');
  const good = await copy.isEnabled();
  const files = [save('rectangle.xml', source)];
  if (good) {
    await copy.click();
    await page.waitForFunction(() => Boolean(window.qaCopied));
    const url = await page.evaluate(() => window.qaCopied);
    const prefix = 'https://sudokupad.app/fpuzzles';
    assert(url.startsWith(prefix));
    const bytes = lz.decompressFromBase64(decodeURIComponent(url.slice(prefix.length)));
    const data = JSON.parse(bytes);
    assert.equal(data.size, 6);
    assert.deepEqual(data.grid.flat().map(c => c.region), digits.map(n => n - 1));
    assert.deepEqual(data.grid.flat().map(c => c.value ?? 0), readXml(source).problem);
    files.push(save('rectangle-fpuzzles.json', Buffer.from(JSON.stringify(data, null, 2))));
  } else {
    await page.getByTitle(/追加の制約グループは SudokuPad/).first().waitFor();
  }
  await record('NP-08', '6×6の領域をSudokuPad用に出力', '基本領域だけを明示したXMLを開き、SudokuPad URLの中身をローカルで展開する。',
    'コピーが有効になり、全マスの数字と0始まりの領域番号が一致する。',
    good ? '36マスの数字と領域番号0～5が一致。外部サイトへの送信はなし。'
      : '基本領域を追加制約とみなし、コピーが無効になった。', files, good ? '合格' : '要修正');
});

testXml('npinvalid', async ({ load, page, record, save }) => {
  const broken = explicit(Array(36).fill(1));
  await load(six);
  await load(broken);
  const message = page.getByText(/ブロックの配置を確認/);
  const good = await message.isVisible();
  if (good) {
    await message.scrollIntoViewIfNeeded();
    assert.equal(await page.getByRole('combobox', { name: 'ブロック', exact: true }).inputValue(), 'rectangle');
    assert.equal(await page.getByRole('spinbutton', { name: 'ブロック高さ' }).inputValue(), '2');
  } else {
    const matrix = page.getByRole('textbox', { name: 'ブロック番号盤面' });
    assert.deepEqual((await matrix.inputValue()).trim().split(/\s+/), Array(36).fill('1'));
  }
  await record('NP-09', '不正な領域の読み込みと復帰', '正常な6×6に続き、全36マスを同じ領域にしたXMLを選択する。',
    'エラーを表示し、直前の長方形の設定を残す。',
    good ? '配置エラーを表示。直前の長方形と高さ2の設定を維持した。'
      : 'エラーが出ず、36マスすべてが領域1の設定に置き換わった。',
    [save('first.xml', six), save('invalid.xml', broken)], good ? '合格' : '要修正');
});

testXml('npgroups', async ({ load, page, button, record, save, download }) => {
  const source = fixture('multiple-groups');
  const original = readXml(source);
  assert.equal(original.count, 3);
  await load(source);
  const groups = page.getByRole('textbox', { name: /^制約グループ / });
  assert.equal(await groups.count(), 2);
  assert(await button('SudokuPad URL をコピー').isDisabled());
  const report = page.getByText(/^判定[：:]/);
  await report.scrollIntoViewIfNeeded();
  const before = await report.innerText();
  const pending = /未判定/.test(before);
  if (!pending) assert.match(before, /一意解/);
  const input = save('groups.xml', source);
  await record('NP-10', 'XML読込直後の判定', '3組の領域制約を持つ9×9を読み込み、評価前の判定を見る。',
    '基本1組と追加2組を読み込み、評価前は未判定と表示する。',
    pending ? '追加制約の欄が2つあり、読込直後は未判定。' : '追加制約を2組表示したが、評価前に一意解と表示した。',
    [input], pending ? '合格' : '要修正');

  const bytes = await download(button('結果をXML出力'));
  const output = readXml(bytes);
  assert.deepEqual(output.problem, original.problem);
  assert.equal(output.vertical, original.vertical);
  assert.equal(output.horizontal, original.horizontal);
  const good = output.count === 3;
  await load(bytes);
  assert.equal(await groups.count(), output.count - 1);
  if (good) {
    assert.deepEqual(output.groups, original.groups);
    await button('解答・評価を実行').click();
    await page.getByText(/^判定[：:]\s*一意解/).waitFor({ timeout: 60_000 });
    await groups.last().scrollIntoViewIfNeeded();
  } else {
    assert.equal(output.count, 1);
    assert.deepEqual(output.groups, original.groups.slice(0, 81));
  }
  await record('NP-11', 'XML再保存で制約を維持', '基本1組と追加2組のXMLを保存し直し、読み直して評価する。',
    '3組243マスの領域が元のXMLと一致し、読み直した問題を一意解と判定する。',
    good ? '3組243マスと縦横の設定が一致。再読込後に追加2組を表示し、評価で一意解。'
      : '3組243マスが1組81マスになり、再読込後に追加2組が消えた。評価は中止した。',
    [input, save('groups-saved.xml', bytes)], good ? '合格' : '要修正');
});

testXml('npseed', async ({ load, page, button, download, record, save }) => {
  const source = Buffer.from(fixture('seed').toString().replace('<hidden>0 ', '<hidden>2 '));
  const original = readXml(source);
  assert.equal(original.seed.length, 81);
  assert.equal(original.hidden[0], 2);
  await load(source);
  const bytes = await download(button('結果をXML出力'));
  const output = readXml(bytes);
  assert.deepEqual(output.pattern, original.pattern);
  const good = output.seed.length === 81;
  if (good) {
    assert.deepEqual(output.seed, original.seed);
    assert.deepEqual(output.hidden, original.hidden);
  } else {
    assert.equal(output.seed.length, 0);
    assert(output.hidden.every(n => n === 0));
  }
  await load(bytes);
  await button('パターン生成').click();
  await button('初期解シード（任意）').click();
  const cells = page.getByRole('grid', { name: '初期解シード（任意）' }).getByRole('gridcell');
  await cells.first().scrollIntoViewIfNeeded();
  const values = (await cells.allTextContents()).map(text => Number(text.trim()));
  assert.deepEqual(values, good ? original.seed : Array(81).fill(0));
  await record('NP-12', '初期解シードと隠し数字の再保存', '初期解シード81マスと左上に隠し数字2を設定したXMLを保存し直し、再読込する。',
    'ヒントの配置、初期解シード81マス、隠し数字を保持する。',
    good ? '配置と隠し数字が一致。再読込した初期解シードの81マスも元の数字と一致。'
      : '初期解シードが81マスから0マスになり、左上の隠し数字2も消えた。',
    [save('seed.xml', source), save('seed-saved.xml', bytes)], good ? '合格' : '要修正');
});
