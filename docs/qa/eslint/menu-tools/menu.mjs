import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFile, mkdir } from 'node:fs/promises'
const [port,stage,dir] = process.argv.slice(2)
assert.ok(stage==='before'||stage==='after')
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined})
const errors=[]
try {
  const viewport={width:1290,height:768}
  const page=await browser.newPage({viewport,locale:'ja-JP',reducedMotion:'reduce'})
  page.on('pageerror',e=>errors.push(e.message.split('\n')[0]))
  const host='http://127.0.0.1:'+Number(port)
  await page.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort())
  await page.goto(host+'/master')
  await page.locator('#puzzle-canvas').first().waitFor()
  await page.getByRole('button',{name:/^(ファイル|File)$/}).first().click()
  const exit=page.getByRole('button',{name:/^(終了|Exit)$/})
  await exit.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-menu.png',animations:'disabled'})
  const counts=await page.evaluate(async()=>{
    const load=(file)=>import('/src/components/'+file)
    const [animals,ribbon,text]=await Promise.all([
      load('icons/AnimalIcons'),load('toolbar/RibbonIcons'),load('canvas/symbols/TextSymbols')
    ])
    const maps=[animals.ANIMAL_ICON_MAP, ribbon.CATEGORY_ICONS, ribbon.SPECIAL_TOOL_ICONS,
      ribbon.CONSTRAINT_ICONS,ribbon.INPUT_MODE_ICONS, text.UNICODE_SYMBOLS]
    return maps.map(m=>Object.keys(m).length)
  })
  const navigation=page.waitForEvent('request',{predicate:r=>r.isNavigationRequest()&&r.url()===host+'/'})
  await Promise.all([navigation,exit.click()])
  await page.waitForLoadState('domcontentloaded')
  const evidence={stage,viewport,counts,errors,requested:'/',sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.ok(counts.every(n=>n>0))
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-menu.json',JSON.stringify(evidence,null,2)+'\n')
}finally{
  await browser.close()
}
