import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const [port,stage,dir] = process.argv.slice(2)
assert.ok(stage==='before'||stage==='after')
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined})
const errors=[]
try {
  const viewport={width:1190,height:740}
  const page=await browser.newPage({viewport,locale:'ja-JP',reducedMotion:'reduce'})
  page.on('pageerror',e=>errors.push(e.message.split('\n')[0]))
  const host='http://127.0.0.1:'+Number(port)
  await page.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort())
  await page.goto(host+'/master')
  await page.locator('#puzzle-canvas').first().waitFor()
  const fixture=(await readFile('e2e/fixtures/penpa-battleships.url.txt','utf8')).trim()
  const code=await page.evaluate(async file=>{
    const {parsePenpaUrl}=await import('/src/utils/penpaCompat.ts')
    const normal=Boolean(parsePenpaUrl(file))
    window.Buffer={}
    const partial=Boolean(parsePenpaUrl(file))
    return {normal,partial}
  },fixture)
  assert.equal(code.normal,true)
  assert.equal(code.partial,stage==='after')
  await page.getByRole('button',{name:'ファイル',exact:true}).click()
  await page.getByRole('button',{name:'Penpa/puzz.linkからインポート',exact:true}).first().click()
  await page.getByPlaceholder('https://puzz.link/p?... or https://pzv.jp/p.html?...').fill(fixture)
  await page.getByRole('button',{name:'インポート',exact:true}).click()
  const message=stage==='before'?'パズルのインポートに失敗しました':'パズルをインポートしました！'
  await page.getByText(message,{exact:true}).first().waitFor({timeout:6500})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const counts=await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
    const state=(await import(url)).usePuzzleStore.getState().puzzle
    return {problem:Object.keys(state.problem.symbols).length,answer:Object.keys(state.answer.symbols).length}
  })
  assert.deepEqual(counts,stage==='before'?{problem:0,answer:0}:{problem:24,answer:8})
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  const evidence={stage,viewport,fixture:'penpa-battleships.url.txt',...code,message,counts,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
