import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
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
  })
  const doc=JSON.parse(await readFile('e2e/fixtures/split-board.json','utf8'))
  doc.state.problem.numbers={}
  doc.state.problem.lines={}
  doc.state.problem.vertexSurfaces={}
  const file=JSON.stringify(doc,(_,v)=>v==='border@1'?'room/a':v)
  const prepared=await page.evaluate(file=>{
    const state=window.board.getState
    if(!state().importPuzzle(file))return false
    state().setCurrentSchemaId('simpleloop')
    state().setActiveLayer('answer')
    state().setInputMode('auto')
    state().addSymbol({layer:'answer',cellId:'room/a',pointType:'cell',symbolType:'cross',size:'medium',rotation:0,color:'#C3352E'})
    state().setZoom(2.6)
    return state().topology.cells.has('room/a')&&state().topology.edges.has('room/a')
  },file)
  assert.equal(prepared,true)
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await tick()
  const path=await page.locator('#puzzle-canvas > g').first().evaluate(g=>{
    const edges=window.board.getState().topology.edges
    return ['room/a','border@7','border@2'].map(id=>{
      const {x,y}=edges.get(id).midpoint
      const p=new DOMPoint(x,y).matrixTransform(g.getScreenCTM())
      return {id,x:p.x,y:p.y}
    })
  })
  const draw=async()=>{
    await page.mouse.move(path[0].x,path[0].y)
    await page.mouse.down({button:'right'})
    for(const p of path.slice(1))await page.mouse.move(p.x,p.y)
    await page.mouse.up({button:'right'})
    await page.mouse.move(50,60)
    await tick()
  }
  const marks=()=>page.evaluate(()=>Object.values(window.board.getState().puzzle.answer.symbols)
    .map(s=>({id:s.id,kind:s.pointType,target:s.cellId,type:s.symbolType,color:s.color})))
  const initial=await marks()
  await draw()
  const result=await marks()
  const lines=await page.evaluate(()=>Object.values(window.board.getState().puzzle.answer.lines))
  assert.equal(lines.length,stage==='before'?2:0)
  console.log({path,initial,result})
  assert.deepEqual(result.filter(s=>s.kind==='cell'),initial)
  assert.deepEqual(result.filter(s=>s.kind==='edge'&&s.type==='cross').map(s=>s.target),stage==='before'?[]:path.map(p=>p.id))
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await draw()
  const repeated=await marks()
  assert.deepEqual(repeated,initial)
  if(stage==='after'){
    await page.evaluate(()=>window.board.getState().undo())
    const byRecord=marks=>Object.fromEntries(marks.map(s=>[s.id,s]))
    assert.deepEqual(byRecord(await marks()),byRecord(result))
    await page.evaluate(()=>window.board.getState().redo())
    assert.deepEqual(await marks(),initial)
  }
  const evidence={stage,viewport,path,initial,result,lineCount:lines.length,repeated,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
