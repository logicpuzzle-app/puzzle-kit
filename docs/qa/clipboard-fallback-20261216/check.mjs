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
    window.attempts={write:0,legacy:0,allowed:false}
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{
      window.attempts.write++
      throw new Error('Blocked for QA')
    }}})
    Object.defineProperty(document,'execCommand',{value:command=>{
      if(command!=='copy')return false
      window.attempts.legacy++
      return window.attempts.allowed
    }})
  })
  await page.goto(host+'/edit')
  await page.locator('#puzzle-canvas').first().waitFor()
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
    const board=(await import(url)).usePuzzleStore
    board.getState().setCurrentSchemaId('nurikabe')
    const cell=[...board.getState().topology.cells.values()].find(c=>c.index?.[0]===1&&c.index?.[1]===1)
    board.getState().addNumber({cellId:cell.id,layer:'problem',position:'center',value:'3',color:'#111111'})
  })
  const run=async()=>{
    await page.getByRole('button',{name:'ファイル',exact:true}).click({timeout:5000})
    await page.getByRole('button',{name:'puzz.linkにエクスポート',exact:true}).click({timeout:5000})
    const message=page.getByText(/URLのコピーに失敗しました|URLをクリップボードにコピーしました/)
    await message.first().waitFor({timeout:5000})
    return message.first().innerText()
  }
  const first=await run()
  console.log({first})
  assert.equal(first,stage==='after'?'URLのコピーに失敗しました':'URLをクリップボードにコピーしました')
  await mkdir(dir,{recursive:true})
  await page.evaluate(()=>document.fonts.ready)
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await page.getByRole('button',{name:'閉じる',exact:true}).click({timeout:5000})
  await page.evaluate(()=>{window.attempts.allowed=true})
  const retry=await run()
  assert.equal(retry,'URLをクリップボードにコピーしました')
  const attempts=await page.evaluate(()=>window.attempts)
  assert.deepEqual(attempts,{write:2,legacy:2,allowed:true})
  assert.equal(await page.locator('body > textarea').count(),0)
  assert.deepEqual(errors,[])
  const result={stage,viewport,first,retry,attempts,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(result)
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser.close()}
