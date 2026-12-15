// Use the same ESLint installation and config on both revisions. Read Git blobs,
// not editor buffers. Do not check out or execute application code from the inputs.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { ESLint } from 'eslint'

const [from, to, issue, output] = process.argv.slice(2)
if (![from, to].every(s => /^[0-9a-f]{40}$/.test(s)) || !/^\d+$/.test(issue) || !output) {
  throw Error('Usage: node scripts/qa-eslint.mjs <before-sha> <after-sha> <issue-number> <output-directory>')
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })
const files = git('diff', '--name-only', '--no-renames', '-z', from, to, '--').split('\0')
for (const path of ['eslint.config.js', 'package.json', 'package-lock.json']) {
  assert.equal(git('show', from + ':' + path), git('show', to + ':' + path), 'Different settings in ' + path)
  assert.equal(git('diff', from, '--', path), '', 'Different local settings in ' + path)
}
const targets = files.filter(file => /\.[cm]?[jt]sx?$/.test(file))
assert.ok(targets.length)
const eslint = new ESLint()
const report = { issue: Number(issue), eslint: ESLint.version, targets }

async function inspect(commit) {
  const paths = new Set(git('ls-tree', '-rz', '--name-only', commit, '--', ...targets).split('\0'))
  const entries = []
  for (const file of targets) {
    if (!paths.has(file)) continue
    const [result] = await eslint.lintText(git('show', commit + ':' + file), { filePath: resolve(file) })
    if (!result) continue
    const diagnostics = result.messages.map(({ ruleId, line, column, severity, message }) =>
      ({ ruleId, line, column, severity, message: message.split('\n')[0] }))
    entries.push({ file, diagnostics })
  }
  const diagnostics = entries.flatMap(entry => entry.diagnostics)
  const errors = diagnostics.filter(d => d.severity === 2).length
  return { commit, entries, errors, warnings: diagnostics.length - errors }
}

report.before = await inspect(from)
report.after = await inspect(to)
const root = resolve(output)
mkdirSync(root, { recursive: true })
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined })
try {
  report.browser = browser.version()
  const page = await browser.newPage({ viewport: { width: 1280, height: 420 }, locale: 'ja-JP' })
  for (const key of ['before', 'after']) {
    const result = report[key]
    await page.setContent(`<!doctype html><html lang="ja"><meta charset="UTF-8">
      <style>
        *{box-sizing:border-box}body{margin:32px 40px;color:#162a39;font:17px/1.5 system-ui,sans-serif}
        header,h1{display:flex;align-items:center;justify-content:space-between}
        header{border-bottom:1px solid #bfcbd2;padding-bottom:12px;color:#435969}
        h1{font-size:25px;margin:18px 0}small{font:16px ui-monospace,monospace}
        table{width:100%;border-collapse:collapse;text-align:left}
        th,td{border-bottom:1px solid #d5dfe5;vertical-align:top;padding:10px}
        th{background:#eff4f7;font-size:16px}td{font:15px/1.55 ui-monospace,monospace}
        td:first-child{width:48%;overflow-wrap:anywhere}td:last-child{overflow-wrap:anywhere}
        td:nth-child(2),td:nth-child(3){width:7%;text-align:center}
        .issue{color:#993e0a;font-weight:600}.clean{color:#00624e}
      </style><header></header><h1></h1>
      <table><thead><tr><th>検査したファイル</th><th>エラー</th><th>警告</th><th>検出したルールと行番号</th></tr></thead><tbody></tbody></table></html>`)
    await page.evaluate(({ key, result, issue, version }) => {
      const add = (parent, name, text, cls) => {
        const el = document.createElement(name)
        el.textContent = text
        if (cls) el.className = cls
        parent.append(el)
        return el
      }
      const header = document.querySelector('header')
      const title = document.querySelector('h1')
      add(header, 'b', 'Puzzle Kit　/　Issue #' + issue + '　/　変更したファイルの静的検査')
      add(header, 'small', 'ESLint ' + version + '　' + result.commit.slice(0, 12))
      add(title, 'span', (key === 'before' ? '修正前' : '修正後') + '　' + result.entries.length + ' ファイル')
      add(title, 'span', 'エラー ' + result.errors + ' 件　警告 ' + result.warnings + ' 件',
        result.errors || result.warnings ? 'issue' : 'clean')
      for (const {file, diagnostics} of result.entries) {
        const line = document.querySelector('tbody').insertRow()
        add(line, 'td', file)
        for (const severity of [2, 1]) {
          const n = diagnostics.filter(d => d.severity === severity).length
          add(line, 'td', String(n), n ? 'issue' : '')
        }
        const last = add(line, 'td', diagnostics.length ? '' : '—')
        for (const rule of new Set(diagnostics.map(d => d.ruleId))) {
          const lines = diagnostics.filter(d => d.ruleId === rule).map(d => d.line)
          add(last, 'div', (rule || 'Unused directive') + '　' + lines.join(', '))
        }
      }
      if (document.body.scrollWidth > window.innerWidth) throw Error('Report overflow')
    }, { key, result, issue: report.issue, version: report.eslint })
    const png = await page.screenshot({ path: join(root, key + '.png'), fullPage: true })
    result.sha256 = createHash('sha256').update(png).digest('hex')
    console.log(key, result.commit.slice(0, 8), result.entries.length, 'files', result.errors, 'errors', result.warnings, 'warnings')
  }
} finally {
  await browser.close()
}
writeFileSync(join(root, 'evidence.json'), JSON.stringify(report, null, 2) + '\n')
assert.equal(report.after.errors + report.after.warnings, 0, 'Unresolved diagnostics')
