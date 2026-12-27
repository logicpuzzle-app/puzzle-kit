import assert from 'node:assert/strict';

export async function verifyRecheck(page, rows, capture = async () => {}) {
  const at = selector => page.locator('#' + selector);
  const kinds = ['standard', 'feature'];
  if (rows.packs) kinds.push('pack');
  if (rows.packs?.workbenches) kinds.push('dedicated');
  const expected = rows.presets.length + rows.features.length +
    (rows.packs?.samples.length ?? 0) + (rows.packs?.workbenches?.length ?? 0);
  const memo = '判定の確認\n<strong>文字のまま</strong>';
  const tab = kind => page.locator('[data-tab="' + kind + '"]').click();
  const fit = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('#manual[open],#reviewPanel:not([hidden])')].every(el => el.scrollWidth <= el.clientWidth + 1)));
  };
  const labels = ['合格', '要修正', '保留', '合格'];
  for (const [i, kind] of kinds.entries()) {
    await tab(kind);
    if (i === 0) await at('reviewButton').click();
    await at('reviewResult').selectOption(labels[i]);
    if (!i) {
      await at('reviewMemo').fill(memo);
      await page.locator('[data-view=ja]').click();
      assert.equal(await at('reviewMemo').inputValue(),memo);
      await capture('editor');
      await at('reviewNext').click();
      assert.equal(await at('reviewResult').inputValue(),'未実施');
      assert.equal(await at('reviewMemo').inputValue(),'');
    }
    await fit();
  }
  if (rows.packs) {
    await tab('catalog');
    assert.equal(await at('reviewButton').count(),0);
  }
  const done = kinds.length - Number(kinds.includes('pack'));
  assert.equal(await at('reviews').innerText(), '再確認 ' + done + ' / ' + expected + '（未保存）');
  await at('reviews').click();
  await fit();
  assert.equal(await at('reviewItems a').count(),expected - kinds.length);
  assert.deepEqual(await at('reviewSummary span').allTextContents(), [
    '未実施 ' + (expected-kinds.length) + '件', '合格 ' + (done-1) + '件', '要修正 1件', '保留 ' + Number(kinds.includes('pack')) + '件',
  ]);
  await at('manualFilter').selectOption('notes');
  assert.equal(await at('reviewItems p').innerText(),memo);
  assert.equal(await at('reviewItems p strong').count(),0);
  await capture('summary');
  const pending = page.waitForEvent('download');
  await at('saveReview').click();
  const download = await pending;
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  await download.delete();
  const saved = JSON.parse(buffer);
  assert.equal(saved.records.length,kinds.length);
  assert.equal(saved.records[0].note,memo);
  const upload = async (content,match) => {
    const chooser = page.waitForEvent('filechooser');
    await at('loadReview').click();
    await (await chooser).setFiles({ name:'review.json', mimeType:'application/json', buffer:content });
    await at('reviewMessage').filter({hasText:match}).waitFor();
    await fit();
  };
  await page.reload();
  await at('reviews').click();
  assert.equal(await at('reviewItems a').count(),expected);
  await upload(buffer,/件の記録を読み込みました/);
  await upload(Buffer.from(JSON.stringify({ ...saved, report:'other' })),/検証版が異なります/);
  await upload(Buffer.from('{'),/再確認JSONを選んで/);
  await at('manualFilter').selectOption('notes');
  await at('reviewItems a').click();
  assert.equal(await at('reviewMemo').inputValue(), memo);
  await at('reviewMemo').fill('新しい確認');
  await at('reviewList').click();
  await upload(buffer,/現在の再確認と内容が異なる/);
  assert.equal(await at('reviewItems p').innerText(),'新しい確認');
  assert.equal(await at('reviewItems a').count(),1);
  await capture('conflict');
}
