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
    const state=window.board.getState()
    const {createAddEdgeAction}=await import('/src/store/actions.ts')
    const topology=state.topology
    const horizontal=[...topology.edges.values()].map(edge=>({
      edge,a:topology.vertices.get(edge.startVertex).position,b:topology.vertices.get(edge.endVertex).position,
    })).filter(e=>e.a.y===e.b.y)
    const rows=[...new Set(horizontal.map(e=>e.a.y))].sort((a,b)=>a-b)
    const row=n=>horizontal.filter(e=>e.a.y===rows[n]).sort((p,q)=>p.a.x-q.a.x).slice(2,7).map(e=>e.edge.id)
    const orange=row(3),blue=row(6),lines={}
    const add=(id,edgeId,color)=>{
      const line={id,edgeId,color,layer:'problem',thickness:'thickest',style:'solid',lineTarget:'edge'}
      lines[id]=line
      return line
    }
    state.historyManager.clear()
    state.historyManager.startGroup()
    blue.forEach((edgeId,i)=>{
      // Give an unrelated record exactly the string the old path would mistakenly delete.
      add('edge-'+edgeId,orange[i],'#d86616')
      const line=add(crypto.randomUUID(),edgeId,'#1865b8')
      state.historyManager.addAction(createAddEdgeAction(line))
    })
    state.historyManager.endGroup()
    window.board.setState({puzzle:{...state.puzzle,problem:{...state.puzzle.problem,lines}}})
  })
  const read=()=>page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const lines=Object.values(window.board.getState().puzzle.problem.lines)
    return {orange:lines.filter(l=>l.color==='#d86616').length,blue:lines.filter(l=>l.color==='#1865b8').length,
      drawnOrange:document.querySelectorAll('.line-layer-problem [stroke="#d86616"]').length}
  })
  const initial=await read()
  console.log({initial})
  assert.equal(initial.orange,5)
  assert.equal(initial.blue,5)
  assert.ok(initial.drawnOrange>0)
  await page.evaluate(()=>window.board.getState().undo())
  const undone=await read()
  console.log({undone})
  assert.equal(undone.orange,stage==='after'?5:0)
  assert.equal(undone.blue,0)
  assert.equal(undone.drawnOrange,stage==='after'?initial.drawnOrange:0)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await page.evaluate(()=>window.board.getState().redo())
  const redone=await read()
  assert.equal(redone.blue,5)
  assert.equal(redone.orange,stage==='after'?5:0)
  assert.deepEqual(errors,[])
  const evidence={stage,viewport,initial,undone,redone,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log(evidence)
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
