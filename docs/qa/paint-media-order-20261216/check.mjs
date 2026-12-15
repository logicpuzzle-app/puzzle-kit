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
  await page.addInitScript(()=>{
    const start=FileReader.prototype.readAsDataURL
    FileReader.prototype.readAsDataURL=function(file) {
      if (file.name==='red.svg') {
        window.releaseRed=()=>new Promise(done=>{
          this.addEventListener('loadend',()=>done(),{once:true})
          start.call(this,file)
        })
        return
      }
      start.call(this,file)
    }
  })
  await page.goto(host+'/paint')
  const file=page.locator('input[type="file"][accept*="application/pdf"]')
  const select=async color=>file.setInputFiles({
    name:color+'.svg',mimeType:'image/svg+xml',
    buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360"><rect width="360" height="360" fill="'+color+'"/></svg>'),
  })
  const indicator=()=>page.evaluate(()=>{
    const url=document.querySelector('#puzzle-canvas .background-image-layer image')?.getAttribute('href')
    return url?atob(url.split(',')[1]).match(/fill="(red|blue)"/)?.[1]:null
  })
  await select('red')
  await page.waitForFunction(()=>!!window.releaseRed)
  await select('blue')
  await page.locator('#puzzle-canvas .background-image-layer image').first().waitFor()
  assert.equal(await indicator(),'blue')
  await page.evaluate(()=>window.releaseRed())
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const displayed=await indicator()
  assert.equal(displayed,stage==='before'?'red':'blue')
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  const evidence={stage,viewport,selected:['red','blue'],completed:['blue','red'],displayed,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
