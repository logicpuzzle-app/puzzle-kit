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
    const state=window.board.getState()
    state.setActiveLayer('answer')
    state.setTool('surface-cycle','surface')
    state.setToolSettings({ inputConstraint:'noAdjacent',color:'#222222',secondaryColor:'#009900' })
    const cells=[...state.topology.cells.values()]
    const cell=(r,c)=>cells.find(i=>i.index[0]===r&&i.index[1]===c)
    const a=cell(4,4),b=cell(4,5)
    state.addLine({from:a.id,fromType:'cell',to:b.id,toType:'cell',lineTarget:'cell',layer:'answer',color:'#0a60b0',style:'solid',thickness:'normal'})
    state.addSurface({cellId:a.id,layer:'answer',color:'#cc0000',displayMode:'dot'})
    window.at=a.center
    state.historyManager.clear()
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await tick()
  const {x,y}=await page.locator('#puzzle-canvas > g').first().evaluate(g=>{
    const p=new DOMPoint(window.at.x,window.at.y).matrixTransform(g.getScreenCTM())
    return {x:p.x,y:p.y}
  })
  await page.mouse.click(x,y,{button:'right'})
  await tick()
  const observed=await page.evaluate(()=>{
    const s=window.board.getState()
    const marks=Object.values(s.puzzle.answer.surfaces)
    return {lines:Object.keys(s.puzzle.answer.lines).length,display:marks.map(m=>m.displayMode),colors:marks.map(m=>m.color),undo:s.canUndo()}
  })
  console.log(observed)
  assert.equal(observed.lines,1)
  assert.deepEqual(observed.display,[stage==='before'?'fill':'dot'])
  assert.equal(observed.undo,stage==='before')
  await page.mouse.move(0,0)
  await tick()
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-shade.png',animations:'disabled'})
  const evidence={stage,viewport,...observed,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-shade.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
