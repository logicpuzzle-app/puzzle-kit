import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
const [port,stage,dir] = process.argv.slice(2)
assert.ok(stage==='before'||stage==='after')
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined})
const errors=[]
try {
  const viewport={width:1190,height:936}
  const page=await browser.newPage({viewport,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'})
  page.on('pageerror',e=>errors.push(e.message.split('\n')[0]))
  const host='http://127.0.0.1:'+Number(port)
  await page.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort())
  await page.goto(host+'/master')
  await page.locator('#puzzle-canvas').first().waitFor()
  const fixture=await readFile('e2e/fixtures/slitherlink-opaque-board.json','utf8')
  await page.evaluate(async fixture=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
    window.board=(await import(url)).usePuzzleStore
    const state=window.board.getState()
    if(!state.importPuzzle(fixture))throw Error('import')
    state.setActiveLayer('answer')
    if(window.board.getState().showConstraintLayer)state.toggleConstraintLayer()
    state.setTool('line-normal','line')
    state.setToolSettings({lineGridPoints:['vertex'],lineDirections:['orthogonal']})
    state.setZoom(3)
  },fixture)
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await tick()
  const sort=page.getByTitle('行優先ソート',{exact:true})
  const list=sort.locator('xpath=../../../..')
  const rows=list.locator('.select-none')
  const selected=()=>page.evaluate(()=>window.board.getState().highlightedLineIds.map(id=>{
    const l=window.board.getState().puzzle.answer.lines[id]
    return {id,from:l.from,to:l.to}
  }))
  await list.getByRole('checkbox').uncheck({timeout:5000})
  await tick()
  console.log('rows',await rows.count())
  assert.equal(await rows.count(),8)
  await rows.first().click()
  const start=await selected()
  assert.equal(start.length,1)
  await sort.click()
  await rows.first().click({modifiers:['Shift']})
  await tick()
  const range=await selected()
  console.log({stage,start,range})
  assert.equal(range.length,stage==='after'?8:1)
  assert.equal(range.some(e=>e.id===start[0].id),stage==='after')
  if(stage==='after')assert.deepEqual(range.at(-1),start[0])
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await rows.nth(2).click({modifiers:['Shift']})
  const extended=await selected()
  assert.equal(extended.length,stage==='after'?6:3)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify({stage,viewport,start,range,extended,errors,
    sha256:createHash('sha256').update(png).digest('hex')},null,2)+'\n')
}finally{await browser.close()}
