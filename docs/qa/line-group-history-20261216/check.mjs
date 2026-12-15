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
  const read=()=>page.evaluate(()=>{
    const s=window.board.getState()
    const p=s.puzzle.problem, groups=Object.values(p.lineGroups??{})
    return {lines:Object.keys(p.lines).length,groups:groups.length,
      dangling:groups.flatMap(g=>g.lineIds.filter(id=>!Object.hasOwn(p.lines,id))).length}
  })
  const states=[]
  for(const row of [2,5]){
    const [from,to]=await points(row)
    await page.mouse.move(from.x,from.y)
    await page.mouse.down()
    await page.mouse.move(to.x,to.y,{steps:12})
    await page.mouse.up()
    await tick()
    states.push(await read())
  }
  console.log(states)
  assert.deepEqual(states.map(s=>s.lines),[3,6])
  assert.deepEqual(states.map(s=>s.groups),[1,2])
  await page.evaluate(()=>{
    const state=window.board.getState()
    state.removeLineGroup(Object.values(state.puzzle.problem.lineGroups)[0].id)
    state.setHighlightedLineIds([])
  })
  await tick()
  const ungroup=await read()
  assert.deepEqual(ungroup,{lines:6,groups:1,dangling:0})
  const undo=async()=>{await page.evaluate(()=>window.board.getState().undo());await tick();return read()}
  const redo=async()=>{await page.evaluate(()=>window.board.getState().redo());await tick();return read()}
  const restored=await undo()
  console.log({ungroup,restored})
  assert.deepEqual(restored,stage==='after'?states[1]:{lines:3,groups:1,dangling:3})
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  const again=await undo()
  const replay=[await redo(),await redo()]
  if(stage==='after') {
    assert.deepEqual(again,states[0])
    assert.deepEqual(replay,[states[1],ungroup])
  }
  const evidence={stage,viewport,states,ungroup,restored,again,replay,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
