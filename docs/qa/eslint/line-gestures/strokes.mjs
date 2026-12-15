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
  const page=await browser.newPage({viewport,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'})
  page.on('pageerror',e=>errors.push(e.message.split('\n')[0]))
  const host='http://127.0.0.1:'+Number(port)
  await page.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort())
  await page.goto(host+'/master')
  await page.locator('#puzzle-canvas').first().waitFor()
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/store/puzzleStore.ts')?.name
    window.board=(await import(url)).usePuzzleStore
    window.board.getState().setActiveLayer('problem')
    window.board.getState().setTool('line-normal','line')
    window.board.getState().setToolSettings({lineGridPoints:['cell'],lineDirections:['orthogonal'],lineDirected:'endpoint'})
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const points=async row=>page.locator('#puzzle-canvas > g').first().evaluate((g,row)=>{
    const matrix=g.getScreenCTM()
    return [1,4].map(col=>{
      const cell=[...window.board.getState().topology.cells.values()].find(c=>c.index[0]===row&&c.index[1]===col)
      const {x,y}=new DOMPoint(cell.center.x,cell.center.y).matrixTransform(matrix)
      return {x,y}
    })
  },row)
  await tick()
  const cdp=await page.context().newCDPSession(page)
  const states=[]
  for(const row of [2,5]){
    const [from,to]=await points(row)
    const input=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await input('touchStart',[{...from,id:1}])
    for(let i=1;i<=12;i++)await input('touchMove',[{x:from.x+(to.x-from.x)*i/12,y:to.y,id:1}])
    await page.waitForTimeout(150)
    await input('touchEnd',[])
    await tick()
    states.push(await page.evaluate(()=>{
      const s=window.board.getState()
      return {lines:Object.keys(s.puzzle.problem.lines).length,groups:Object.keys(s.puzzle.problem.lineGroups??{}).length,
        preview:s.drawingLineIds.length,highlighted:s.highlightedLineIds.length}
    }))
  }
  await cdp.detach()
  console.log(states)
  assert.deepEqual(states.map(s=>s.lines),[3,6])
  assert.deepEqual(states.map(s=>s.preview),stage==='before'?[3,6]:[0,0])
  assert.deepEqual(states.map(s=>s.groups),stage==='before'?[0,0]:[1,2])
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'-strokes.png',animations:'disabled'})
  const undo=await page.evaluate(()=>{
    window.board.getState().undo()
    const p=window.board.getState().puzzle.problem
    return {lines:Object.keys(p.lines).length,groups:Object.keys(p.lineGroups??{}).length}
  })
  assert.equal(undo.lines,3)
  const evidence={stage,viewport,states,undo,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'-strokes.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
