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
  const ready=async()=>{
    await page.locator('#puzzle-canvas').first().waitFor()
    await page.evaluate(async()=>{
      const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
      window.board=(await import(url)).usePuzzleStore
      await document.fonts.ready
    })
  }
  const view=page.getByRole('button',{name:'表示',exact:true})
  const item=page.locator('button').filter({hasText:'解答レイヤーを表示'})
  const inspect=async()=>page.evaluate(async()=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const s=window.board.getState()
    return {shown:s.showAnswerLayer,stored:JSON.parse(localStorage.getItem('puzzlekit_ui_preferences'))?.data.showAnswerLayer,
      counts:[s.puzzle.problem,s.puzzle.answer].map(l=>Object.keys(l.numbers).length),
      answer:document.querySelector('.number-layer-answer')?.textContent||''}
  })
  await ready()
  await page.evaluate(()=>{
    const s=window.board.getState()
    for(const [layer,row,value] of [['problem',5,'3'],['answer',7,'7']]){
      const cell=[...s.topology.cells.values()].find(c=>c.index?.[0]===row&&c.index?.[1]===6)
      s.addNumber({cellId:cell.id,position:'center',size:'large',value,color:layer==='answer'?'#1562ac':'#1c2633',layer})
    }
  })
  await view.click({timeout:5000})
  await item.click({timeout:5000})
  const initial=await inspect()
  console.log({initial})
  assert.deepEqual(initial,{shown:false,stored:false,counts:[1,1],answer:''})
  await page.waitForFunction(()=>localStorage.getItem('puzzlekit_autosave')!==null,null,{timeout:6200})
  await page.reload()
  await ready()
  await view.click({timeout:5000})
  await item.waitFor({timeout:5000})
  const restored=await inspect()
  console.log({restored})
  assert.equal(restored.shown,stage==='before')
  assert.equal(restored.stored,stage==='before')
  assert.deepEqual(restored.counts,[1,1])
  assert.equal(restored.answer.includes('7'),stage==='before')
  assert.equal((await item.innerText()).includes('✓'),stage==='before')
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await item.click()
  const toggled=await inspect()
  assert.equal(toggled.shown,!restored.shown)
  assert.deepEqual(errors,[])
  const result={stage,viewport,initial,restored,toggled,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(result)
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser.close()}
