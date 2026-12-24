import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFile, mkdir } from 'node:fs/promises'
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
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
    window.board=(await import(url)).usePuzzleStore
    window.saved=window.board.getState().exportPuzzle()
  })
  const target=page.getByRole('spinbutton').first()
  const initial=await target.inputValue()
  const draft='5'
  assert.notEqual(initial,draft)
  await target.fill(draft)
  await page.waitForFunction(()=>window.board.getState().previewGrid?.rows===5)
  assert.ok(await page.evaluate(()=>window.board.getState().importPuzzle(window.saved)))
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const displayed=await target.inputValue()
  const rows=await page.evaluate(()=>window.board.getState().grid.rows)
  const preview=await page.evaluate(()=>window.board.getState().previewGrid?.rows??null)
  assert.equal(rows,Number(initial))
  assert.equal(displayed,stage==='before'?draft:initial)
  assert.equal(preview,null)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-drafts.png',animations:'disabled'})
  const evidence={stage,viewport,initial,draft,rows,displayed,preview,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-drafts.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
