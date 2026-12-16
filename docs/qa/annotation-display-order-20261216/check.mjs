import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFile, mkdir } from 'node:fs/promises'
const [port,stage,dir] = process.argv.slice(2)
assert.ok(stage==='before'||stage==='after')
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined})
const errors=[]
try {
  const viewport={width:1190,height:928}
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
    state.setGrid({rows:7,cols:7,cellSize:68})
    state.setTool('symbol-circle','symbol')
    const {puzzle,topology}=window.board.getState()
    const cell=(row,col)=>[...topology.cells.values()].find(c=>c.index?.[0]===row&&c.index?.[1]===col).id
    const symbol=(id,cellId,symbolType,color)=>({id,cellId,pointType:'cell',symbolType,color,size:1,rotation:0,layer:'problem'})
    const symbols={a:symbol('a',cell(5,5),'square','#b54429'),z:symbol('z',cell(1,1),'circle','#146b7f')}
    const arrow=(id,points)=>({id,type:'arrow',points,color:'#1d3c66',layer:'problem'})
    const specials={
      b:arrow('b',[cell(3,2),cell(4,2),cell(5,2)]),
      y:arrow('y',[cell(3,2),cell(3,3),cell(3,4),cell(3,5)]),
    }
    window.board.setState({puzzle:{...puzzle,problem:{...puzzle.problem,symbols,specials}}})
    state.historyManager.clear()
  })
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const choices=async picker=>picker.locator('option').evaluateAll(nodes=>nodes.slice(1).map(o=>({id:o.value,label:o.textContent})))
  await tick()
  const picker=page.getByRole('combobox',{name:'サイズを変更する記号'})
  await picker.selectOption({index:1},{timeout:5000})
  const symbols=await choices(picker)
  console.log({symbols})
  assert.deepEqual(symbols.map(x=>x.id),stage==='after'?['z','a']:['a','z'])
  const size=page.getByRole('spinbutton',{name:'サイズ（%）'})
  await size.fill('160',{timeout:5000})
  await page.getByRole('button',{name:'サイズを適用'}).click({timeout:5000})
  await tick()
  const enlarged=await page.evaluate(()=>Object.values(window.board.getState().puzzle.problem.symbols).filter(s=>s.size===1.6).map(s=>s.id))
  assert.deepEqual(enlarged,[symbols[0].id])
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png',animations:'disabled'})
  await page.evaluate(()=>{const s=window.board.getState();s.undo();s.setTool('special-arrow','special')})
  await tick()
  const arrows=await choices(page.getByRole('combobox',{name:'編集する図形'}))
  console.log({arrows})
  assert.deepEqual(arrows.map(x=>x.id),stage==='after'?['y','b']:['b','y'])
  assert.deepEqual(errors,[])
  const evidence={stage,viewport,symbols,enlarged,arrows,errors,sha256:createHash('sha256').update(png).digest('hex')}
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
