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
    const s=window.board.getState()
    s.setTool('number-normal','number')
    s.setGrid({cellSize:64,rows:7,cols:7})
    window.records=[]
    for(const [row,value,directional] of [[2,'5',false],[4,'3',true]]){
      s.setNumberSelection({row,col:3})
      const cellId=window.board.getState().numberSelection.cellId
      const key=s.addNumber({cellId,layer:'problem',position:'center',size:'small',value,
        color:'#123456',objectKey:'sample',...(directional?{direction:4,angle:37}:{})})
      window.records.push(key)
    }
    s.setNumberSelection({row:2,col:3})
    s.historyManager.clear()
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  await tick()
  const snapshot=()=>page.evaluate(()=>{
    const numbers=window.board.getState().puzzle.problem.numbers
    const topology=window.board.getState().topology
    const row=n=>topology.cells.get(n.cellId).center.y
    return {count:Object.keys(numbers).length,retained:window.records.filter(id=>Object.hasOwn(numbers,id)).length,
      entries:Object.values(numbers).sort((a,b)=>row(a)-row(b)).map(n=>({value:n.value,size:n.size,color:n.color,angle:n.angle,objectKey:n.objectKey}))}
  })
  const original=await snapshot()
  const red=page.locator('button[title="#ff0000"]').first()
  await red.click({timeout:6000})
  const first=await snapshot()
  await page.evaluate(()=>{
    const s=window.board.getState()
    s.setTool('number-directional','number')
    s.setNumberSelection({row:4,col:3})
  })
  await tick()
  await red.click({timeout:6000})
  await page.evaluate(()=>window.board.getState().setNumberSelection(null))
  await tick()
  const current=await snapshot()
  console.log({stage,original,first,current})
  assert.equal(first.count,stage==='after'?2:3)
  assert.equal(current.count,stage==='after'?2:3)
  assert.equal(current.retained,stage==='after'?2:1)
  assert.equal(current.entries.find(e=>e.angle===37).size,stage==='after'?'small':'large')
  // Erase the red five exactly once. A hidden duplicate would become visible.
  await page.evaluate(()=>{
    const s=window.board.getState()
    const red=Object.values(s.puzzle.problem.numbers).find(n=>n.value==='5'&&n.color==='#ff0000')
    s.removeNumber(red.id)
  })
  await tick()
  const erased=await snapshot()
  assert.equal(erased.entries.some(e=>e.value==='5'),stage==='before')
  assert.equal(erased.count,stage==='after'?1:2)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await page.evaluate(()=>{const s=window.board.getState();s.undo();s.undo();s.undo()})
  const undone=await snapshot()
  if(stage==='after'){
    assert.deepEqual(undone,original)
    assert.deepEqual(current.entries,original.entries.map(e=>({...e,color:'#ff0000'})))
  }
  const result={stage,viewport,original,first,current,erased,undone,errors,sha256:createHash('sha256').update(png).digest('hex')}
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser.close()}
