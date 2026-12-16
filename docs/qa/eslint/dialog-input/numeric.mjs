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
  await page.locator('input[type="file"][accept*="application/pdf"]').setInputFiles({
    name:'board.svg',mimeType:'image/svg+xml',
    buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360"><rect width="360" height="360" fill="#dff0ff"/></svg>'),
  })
  await page.locator('#puzzle-canvas .background-image-layer image').first().waitFor()
  const button=page.locator('button[title="盤面調整"],button[title="Board Adjust"]')
  await button.first().waitFor({timeout:12000})
  const target=page.locator('input[inputmode="numeric"]').first()
  if (!(await target.isVisible())) await button.first().click()
  await target.waitFor({timeout:5000})
  const initial=await target.inputValue()
  const draft='5'
  assert.notEqual(initial,draft)
  await target.fill(draft)
  await target.press('Escape')
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const displayed=await target.inputValue()
  assert.equal(displayed,stage==='before'?draft:initial)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-numeric.png',animations:'disabled'})
  const evidence={stage,viewport,initial,draft,displayed,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-numeric.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
