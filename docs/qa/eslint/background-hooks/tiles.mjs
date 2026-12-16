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
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" fill="#fbfcff"/><circle cx="80" cy="80" r="50" fill="#9ecadf"/><rect x="60" y="60" width="40" height="40" fill="#137082"/></svg>'
    window.board.getState().setGrid({backgroundColor:'transparent',backgroundImage:'data:image/svg+xml,'+encodeURIComponent(svg),backgroundOpacity:.85,backgroundFit:'contain',backgroundTile:false})
  })
  const pattern=page.locator('.background-image-layer pattern')
  await page.locator('.background-image-layer image').first().waitFor({state:'attached'})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await mkdir(dir,{recursive:true})
  const first=await page.screenshot({path:dir+'/'+stage+'-single.png',animations:'disabled'})
  assert.equal(await pattern.count(),0)
  assert.deepEqual(errors,[])
  await page.evaluate(()=>window.board.getState().setGrid({backgroundTile:true}))
  await page.waitForFunction(()=>document.querySelector('.background-image-layer pattern')||!document.querySelector('#puzzle-canvas'))
  const second=await page.screenshot({path:dir+'/'+stage+'-tile.png',animations:'disabled'})
  const count=await pattern.count(),visible=await page.locator('#puzzle-canvas').first().isVisible()
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
  const result={stage,viewport,visible,patterns:count,errors,original:hash(first),tiled:hash(second)}
  console.log(JSON.stringify(result))
  await writeFile(dir+'/'+stage+'-tile.json',JSON.stringify(result,null,2)+'\n')
  if(stage==='before'){
    assert.ok(errors.some(message=>message.includes('Rendered fewer hooks')))
    assert.equal(visible,false)
  }else{
    assert.ok(visible && count>0)
    await page.evaluate(()=>window.board.getState().setGrid({backgroundTile:false}))
    await pattern.first().waitFor({state:'detached'})
    await page.locator('.background-image-layer image').first().waitFor({state:'attached'})
    await page.evaluate(()=>window.board.getState().setGrid({backgroundImage:undefined}))
    await page.locator('.background-image-layer').first().waitFor({state:'detached'})
    assert.ok(await page.locator('#puzzle-canvas').first().isVisible())
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
