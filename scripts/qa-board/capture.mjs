import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const [topic, before, after] = process.argv.slice(2)
assert.match(topic, /^[a-z0-9-]+$/)
for (const commit of [before, after]) assert.match(commit, /^[a-f0-9]{40}$/)
const scenario = await import(`./${topic}.mjs`)
const directory = `docs/qa/board-refs-20261215/${topic}`
await mkdir(directory, { recursive: true })
const viewport = scenario.viewport || { width: 1120, height: 720 }
const browser = await chromium.launch({ channel: process.env.QA_CHANNEL || 'chrome' })
const log = { browser: browser.version(), viewport, scenario: topic }
try {
  for (const [label, commit, port] of [['before', before, 5042], ['after', after, 5043]]) {
    const origin = `http://127.0.0.1:${port}`
    const page = await browser.newPage({ viewport, locale: 'ja-JP', reducedMotion: 'reduce' })
    page.setDefaultTimeout(10000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort())
    await page.goto(origin + '/master', { waitUntil: 'domcontentloaded' })
    await page.locator('#puzzle-canvas').first().waitFor()
    await page.evaluate(async () => {
      // Vite may have versioned the store URL in response to a checkout.
      const url = performance.getEntriesByType('resource').find(entry =>
        new URL(entry.name).pathname === '/src/store/puzzleStore.ts')?.name
      if (!url) throw Error('Puzzle Kit store was not loaded')
      window.qaStore = (await import(url)).usePuzzleStore
    })
    const observed = await scenario.run(page)
    await page.evaluate(async () => {
      await document.fonts.ready
      for (const img of document.images) if (img.currentSrc) await img.decode()
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    })
    const bytes = await page.screenshot({ path: `${directory}/${label}.png`, animations: 'disabled' })
    console.log(label, JSON.stringify(observed))
    assert.deepEqual(errors, [])
    log[label] = { commit, observed, sha256: createHash('sha256').update(bytes).digest('hex') }
    if (scenario.detail) {
      const detail = await scenario.detail(page).screenshot({ path: `${directory}/${label}-detail.png` })
      log[label].detailSha256 = createHash('sha256').update(detail).digest('hex')
    }
    await page.close()
  }
  assert.notEqual(log.before.sha256, log.after.sha256)
  assert.deepEqual(log.before.observed, scenario.before)
  assert.deepEqual(log.after.observed, scenario.after)
  await writeFile(`${directory}/evidence.json`, JSON.stringify(log, null, 2) + '\n')
} finally {
  await browser.close()
}
