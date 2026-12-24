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
    window.board.getState().setGrid({backgroundImage:'data:image/svg+xml,'+encodeURIComponent(svg),backgroundOpacity:.85,backgroundFit:'contain',backgroundTile:false})
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const layer=page.locator('#puzzle-canvas .background-image-layer')
  await layer.locator('image').first().waitFor({state:'attached'})
  await tick()
  await mkdir(dir,{recursive:true})
  const hash=png=>createHash('sha256').update(png).digest('hex')
  const sample=async(png,ratio)=>page.evaluate(async({image,ratio})=>{
    const rect=document.querySelector('.background-image-layer').getBoundingClientRect()
    const bitmap=new Image()
    bitmap.src='data:image/png;base64,'+image
    await bitmap.decode()
    const ctx=document.createElement('canvas').getContext('2d')
    ctx.drawImage(bitmap, -Math.floor(rect.x+rect.width*ratio),-Math.floor(rect.y+rect.height*ratio))
    return [...ctx.getImageData(0,0,1,1).data].slice(0,3)
  },{image:png.toString('base64'),ratio})
  const seen=rgb=>rgb[1]-rgb[0]>40 && rgb[2]-rgb[0]>60
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  const center=await sample(png,.5)
  console.log({stage,center})
  assert.equal(seen(center),stage==='after')
  const toggle=async values=>{await page.evaluate(update=>window.board.getState().setGrid(update),values);await tick()}
  await toggle({backgroundTile:true})
  await layer.locator('pattern').first().waitFor({state:'attached'})
  const tile=await page.screenshot({animations:'disabled'})
  const tileCenter=await sample(tile,.25)
  console.log({tileCenter})
  assert.equal(seen(tileCenter),stage==='after')
  await toggle({backgroundTile:false})
  await page.evaluate(()=>window.board.getState().setUseTopology(false))
  await tick()
  const gridImages=await layer.count()
  assert.equal(gridImages,stage==='after'?1:2)
  await page.evaluate(()=>window.board.getState().setGrid({backgroundImage:undefined}))
  await layer.first().waitFor({state:'detached'})
  assert.ok(await page.locator('#puzzle-canvas').first().isVisible())
  assert.deepEqual(errors,[])
  const result={stage,viewport,center,tileCenter,gridImages,errors,sha256:hash(png),tiled:hash(tile)}
  console.log(result)
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser.close()}
