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
  await page.goto(host+'/paint')
  await page.locator('#puzzle-canvas').first().waitFor()
  const red=page.getByRole('button',{name:/^(赤|Red)$/}).first()
  const number=page.getByRole('button',{name:/^(数字|Number)$/}).first()
  await red.click({timeout:6000})
  await number.click({timeout:6000})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const colour=await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
    const s=(await import(url)).usePuzzleStore.getState()
    return {color:s.toolSettings.color,mode:s.currentInputMode}
  })
  const selected=await red.evaluate(el=>el.classList.contains('ring-1'))
  assert.equal(colour.mode,'number')
  assert.equal(colour.color,stage==='before'?'#00A000':'#C3352E')
  assert.equal(selected,stage==='after')
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-paint.png',animations:'disabled'})
  const evidence={stage,viewport,selected,...colour,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-paint.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
