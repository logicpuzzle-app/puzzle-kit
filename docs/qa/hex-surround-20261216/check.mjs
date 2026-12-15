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
  await page.route(host+'/qa-geometry',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ja"><meta charset="UTF-8"><body></body></html>'}))
  await page.goto(host+'/qa-geometry')
  const result=await page.evaluate(async()=>{
    const {generateHexGridPoints}=await import('/src/types/hexPoint.ts')
    const {points,centerList}=generateHexGridPoints(3,3,40,2)
    const cells=centerList.map(i=>points[i])
    const valid=cells.filter(c=>c.surround.length===6 && new Set(c.surround).size===6)
    const referenced=new Set(cells.flatMap(c=>c.surround))
    const pairCounts=[]
    const seen=new Set()
    for(const index of centerList){
      const cell=points[index]
      for(const other of cell.adjacent) if(centerList.includes(other)&&!seen.has(other)){
        pairCounts.push(cell.surround.filter(v=>points[other].surround.includes(v)).length)
      }
      seen.add(index)
    }
    const shared=pairCounts.filter(n=>n===2).length
    const polygons=valid.map(c=>'<polygon points="'+c.surround.map(i=>points[i].x+','+points[i].y).join(' ')+'" fill="#dbf3ef" stroke="#15796a" stroke-width="1.4"/>').join('')
    const dot=(p,fill,r)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+r+'" fill="'+fill+'" stroke="white" stroke-width=".8"/>'
    const dots=cells.map(c=>dot(c,'#214e7e',4)).join('')+[...referenced].map(i=>dot(points[i],'#128372',3)).join('')
    const table=cells.map(c=>'<div>('+c.index.join(', ')+')<b>'+c.surround.length+'</b></div>').join('')
    document.body.innerHTML='<style>body{margin:0;background:#f4f7fa;color:#132e47;font:18px system-ui;padding:45px 62px}header{color:#1b635d;font-size:17px;font-weight:600}h1{font-size:32px;margin:12px 0 25px}main{display:grid;grid-template-columns:1.35fr 1fr;gap:26px}section,aside{background:white;border:1px solid #d8e2e8;border-radius:15px;padding:24px 30px}svg{width:100%;height:389px}section p{margin:4px 0 0;text-align:center}aside h2{font-size:19px;margin:0 0 14px}aside p{line-height:2;margin:16px 0 0;color:#42566c}article{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}article div{text-align:center;padding:8px 14px;background:#f2f7fa;border-radius:6px;font-size:14px;color:#546c83}article b{display:block;font-size:27px;color:#173956}footer{margin-top:20px;color:#4c5f74;font-size:16px}</style>'+
      '<header>Puzzle Kit　/　互換形式の検証　/　generateHexGridPoints(3, 3, 40, 2)</header><h1>六角形のマスと共有頂点</h1>'+
      '<main><section><svg viewBox="115 98 282 244">'+polygons+dots+'</svg><p><span style="color:#214e7e">●　中心</span>　　 <span style="color:#128372">●　マスから参照できる頂点</span></p></section>'+
      '<aside><h2>マスごとの頂点数</h2><article>'+table+'</article><p>6頂点のあるマス　 <b>'+valid.length+' / '+cells.length+'</b><br>参照先の頂点数　　 <b>'+referenced.size+'</b><br>2頂点を共有する隣接組　 <b>'+shared+' / '+pairCounts.length+'</b></p></aside></main>'+
      '<footer>生成したマスの中心と surround の参照先を描画。点の並びは各マスの上端から時計回りです。</footer>'
    return {complete:valid.length,vertexCount:referenced.size,shared,pairs:pairCounts.length,
      cells:cells.map(c=>({index:c.index,center:[c.x,c.y],vertices:c.surround.map(i=>[points[i].x,points[i].y])}))}
  })
  assert.equal(result.complete,stage==='after'?9:0)
  assert.equal(result.vertexCount,stage==='after'?30:0)
  assert.equal(result.pairs,16)
  assert.equal(result.shared,stage==='after'?16:0)
  await page.evaluate(()=>document.fonts.ready)
  await mkdir(dir,{recursive:true})
  const png=await page.screenshot({path:dir+'/'+stage+'.png'})
  const evidence={stage,viewport,...result,errors,sha256:createHash('sha256').update(png).digest('hex')}
  console.log({stage,count:result.vertexCount,sha256:evidence.sha256})
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
