const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')

async function run(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:860}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const base='http://127.0.0.1:5184/'
  await page.route('**/live-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><main></main>'}))
  try{
    await page.goto(base+'live-fixture')
    const real=process.env.ARCHIVE_FIXTURES
    if(real)for(const k of ['SK23','SC26','sebi','orders','nclt','ibc','regulations','circulars']){
      const file=fs.readFileSync(real+'/'+k)
      await page.route('**/fixture/'+k,r=>r.fulfill({body:file}))
    }
    await page.evaluate(async real=>{
      const {parseUpdates,catalogueChanges}=await import('/research-updates.js')
      const listing='<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><IsTruncated>false</IsTruncated><Contents><Key>metadata/parquet/year=2026/metadata.parquet</Key><LastModified>2026-12-12T00:00:00Z</LastModified></Contents></ListBucketResult>'
      const changes=catalogueChanges(listing,['year=2025','year=2026'],'2026-11-11')
      if(changes.missing[0]!=='year=2025'||changes.changed[0]!=='year=2026')throw Error('Update detection')
      const {locate}=await import('/research-reader.js')
      const source='21. First excerpt\n22. Different excerpt\n23. Last excerpt'
      if(locate(source,'21','Different excerpt')||locate(source,'22','Different excerpt 23. Last')||
        !locate(source,'22','Different excerpt')||locate('1. a\n1. b','1','a'))throw Error('Paragraph boundaries')
      const xml='<rss><channel><item><title>A</title><link>https://www.sebi.gov.in/notices/a</link></item><item><title>B</title><link>https://example.org/</link></item></channel></rss>'
      const html='<tr><td>1</td><td>03 Feb, 2025</td><td><a href=/uploads/order/abc123.pdf download>Fictional matter</a></td></tr>'
      if(parseUpdates('sebi',xml).length!==1||parseUpdates('nclat',html)[0].key!=='ibbi:order:abc123')throw Error('Feed URL filter')
      if(real)for(const name of ['sebi','orders','nclt','ibc','regulations','circulars']){
        const list=parseUpdates(name==='orders'?'nclat':name,await (await fetch('/fixture/'+name)).text())
        if(!list.length||list.some(d=>!d.title||!d.url.startsWith('https://')))throw Error(name)
      }
      window.calls=[]
      window.__TAURI__={core:{invoke:async(cmd,data)=>{
        calls.push({cmd,data})
        if(cmd==='research_data'){
          if(window.fail)throw Error('Offline')
          if(data.key.startsWith('year='))return (await fetch('/fixture/'+(data.key.includes('/')?'SK23':'SC26'))).arrayBuffer()
          return new TextEncoder().encode(data.key==='sebi'?xml:html).buffer
        }
        if(cmd==='research_web')return {title:'Fixture page',text:'Reviewed web extract',url:'https://example.org/'}
        if(cmd==='research_pdf')return [1,2,3]
        if(cmd==='read_pdf')return ['1. Fictional full text.']
        throw Error(cmd)
      }}}
    },Boolean(real))
    await page.evaluate(async()=>{
      const {updates}=await import('/research-updates.js')
      const c={id:'demo',research:[]}
      window.c=c
      window.dispose=updates(document.querySelector('main'),{},()=>c,async(c,p)=>Object.assign(c,p),new Map())
    })
    await page.getByText('Check now').click()
    await page.getByText(/Last successful check/).waitFor({timeout:3000})
    await page.getByText('Save reference').click()
    assert.equal(await page.evaluate(()=>c.research.length),1)
    await page.evaluate(()=>window.fail=true)
    await page.getByText('Check now').click()
    await page.getByText(/Update failed.*Last successful check/).waitFor()
    await page.evaluate(()=>{window.fail=false;dispose()})
    if(real){
      await page.evaluate(async()=>{
        const engine=await (await fetch('/vendor/archive.js')).text()
        const script=await (await fetch('/law-worker.js')).text()
        const map=await (await fetch('/law-topics.json')).json()
        const url=URL.createObjectURL(new Blob([engine,'\n',script],{type:'text/javascript'}))
        for(const name of ['SK23','SC26']){
          const file=await (await fetch('/fixture/'+name)).arrayBuffer()
          const worker=new Worker(url)
          const send=data=>new Promise((resolve,reject)=>{
            worker.onmessage=e=>e.data.error?reject(Error('Invalid archive '+name)):resolve(e.data)
            worker.onerror=e=>reject(Error(e.message))
            worker.postMessage(data)
          })
          const sc=name==='SC26'
          const result=await send({file,path:sc?'year=2026':'year=2023/court=11_24/bench=sikkimhc_pg',region:sc?'India':'Sikkim',map,model:{labels:Object.keys(map),vocab:['bail','rent'],neighbors:[[],[]]}})
          if(!result.archive||result.total<100)throw Error('Missing records')
          const args={mode:'citation',judge:'',q:'',from:'',to:''}
          const {rows}=await send(args)
          const hit=await send({...args,q:rows[0][5]})
          if(hit.rows[0][7]!==rows[0][7])throw Error('CNR lookup')
          worker.terminate()
        }
        URL.revokeObjectURL(url)
      })
    }
    assert.deepEqual(errors,[])
    console.log('Paragraph boundaries, official source parsing, saved links, failed refresh retention'+(real?', SC and HC columnar data':'')+' passed')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
