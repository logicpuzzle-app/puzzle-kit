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
    window.board.getState().setActiveLayer('problem')
    window.board.getState().setTool('symbol-arrow_N','symbol')
    window.board.getState().setToolSettings({symbolGridPoints:['cell'],symbolSize:1.5,symbolRotation:0,color:'#C3352E'})
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await tick()
  const {x,y}=await page.locator('#puzzle-canvas > g').first().evaluate(g=>{
    const c=[...window.board.getState().topology.cells.values()].find(c=>c.index[0]===4&&c.index[1]===4)
    const p=new DOMPoint(c.center.x,c.center.y).matrixTransform(g.getScreenCTM())
    return {x:p.x,y:p.y}
  })
  const draw=async(dx,dy)=>{
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:5})
    await page.mouse.up()
    await page.mouse.move(80,100)
    await tick()
  }
  const marks=()=>page.evaluate(()=>Object.values(window.board.getState().puzzle.problem.symbols))
  await draw(70,0)
  const initial=await marks()
  assert.equal(initial.length,1)
  assert.equal(initial[0].rotation,90)
  await page.evaluate(()=>window.board.getState().setToolSettings({symbolSize:0.7}))
  await tick()
  await draw(0,70)
  const result=await marks()
  const shown=await page.locator('#puzzle-canvas .symbol-layer-problem > g').count()
  assert.equal(shown,stage==='before'?0:1)
  assert.deepEqual(result,stage==='before'?[]:[{...initial[0],rotation:180}])
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await page.evaluate(()=>window.board.getState().undo())
  const undone=await marks()
  assert.deepEqual(undone,initial)
  await page.evaluate(()=>window.board.getState().redo())
  const redone=await marks()
  assert.deepEqual(redone,result)
  const evidence={stage,viewport,initial,result,shown,undone,redone,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
