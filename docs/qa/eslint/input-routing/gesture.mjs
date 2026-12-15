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
    window.board.getState().setActiveLayer('problem')
    window.board.getState().setTool('select','select')
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await tick()
  const box=await page.locator('#puzzle-canvas').first().boundingBox()
  const x=box.x+box.width/2,y=box.y+box.height/2
  await page.mouse.move(x-120,y-95)
  await page.mouse.down()
  await page.mouse.move(x+110,y+65,{steps:6})
  await tick()
  const rect=page.locator('#puzzle-canvas rect[fill="rgba(0, 120, 215, 0.1)"]')
  assert.equal(await rect.count(),1)
  await page.evaluate(()=>{
    window.board.getState().setActiveLayer('answer')
    window.board.getState().setActiveLayer('problem')
    window.board.getState().setTool('select','select')
  })
  await tick()
  const outlines=await rect.count()
  assert.equal(outlines,stage==='before'?1:0)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-gesture.png',animations:'disabled'})
  await page.mouse.up()
  const evidence={stage,viewport,layers:['problem','answer','problem'],outlines,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-gesture.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
