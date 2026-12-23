const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage({viewport:{width:1360,height:926},reducedMotion:'reduce'})
  p.setDefaultTimeout(5000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const snap=async name=>{if(process.env.SCREENSHOTS)await p.screenshot({animations:'disabled',path:process.env.SCREENSHOTS+'/'+name+'.png',fullPage:true})}
  const url='http://127.0.0.1:5184/?demo=1&ui=desk#case/demo-0'
  await p.addInitScript(()=>{
    window.calls=[]
    window.__TAURI__={core:{invoke:async(cmd,args)=>{
      if(cmd==='chat_status')return {mac:true,enabled:true,model:'openai/gpt-6.3-astra'}
      if(cmd==='export_pdf'){window.pdf=args;return true}
      if(cmd==='agent_step'){
        window.calls.push(args)
        if(args.stage==='plan'){
          if(window.mode==='slow')await new Promise(r=>setTimeout(r,350))
          return {skill:'Hearing brief',ids:window.mode==='bad'?[999]:[2]}
        }
        return {title:'Review draft',body:'The supplier seeks payment. [S2]',checks:['Confirm invoice date.'],
          evidence:[{id:2,quote:window.mode==='quote'?'invented quote':'The supplier seeks payment'}]}
      }
      throw Error('Unexpected command '+cmd)
    }}}
  })
  await p.goto(url)
  await p.fill('#question','Prepare my hearing brief')
  await p.click('.case-tabs [href$="/agent"]')
  await p.waitForSelector('[data-row]')
  assert.equal(await p.inputValue('#task'),'Prepare my hearing brief')
  assert.equal(await p.locator('[data-row]:checked').count(),0)
  assert(!/Private notes|Call the client|Verma/.test(await p.locator('.source-list').textContent()))
  await p.click('[data-skill="0"]')
  await p.click('#pick')
  await p.click('.agent-source button')
  await p.getByRole('checkbox',{name:'Delivery register.txt',exact:true}).check()
  await p.click('#local')
  assert.match(await p.inputValue('#doc-body'),/60 rolls received/)
  assert(!/Call the client|Verma/.test(await p.inputValue('#doc-body')))
  await snap('agent-template')
  await p.click('#pdf')
  assert.equal((await p.evaluate(()=>window.pdf)).body,await p.inputValue('#doc-body'))
  p.on('dialog',d=>d.accept())
  await p.click('#generate')
  assert.equal(await p.evaluate(()=>window.calls.length),0)
  const review=await p.inputValue('.agent-review textarea')
  assert(!/Call the client|Verma|Questions for the client/.test(review))
  await p.click('#cancel-task')
  assert.equal(await p.evaluate(()=>window.calls.length),0)
  async function send(mode){
    await p.evaluate(mode=>window.mode=mode,mode)
    await p.click('#generate')
    await p.click('#send-task')
  }
  await send('bad')
  await p.getByText(/Invalid source selection/).waitFor()
  assert.equal(await p.evaluate(()=>window.calls.length),1)
  await send('quote')
  await p.getByText(/could not be located/).waitFor()
  await send('slow')
  await p.click('#progress button')
  await p.waitForTimeout(450)
  assert.equal(await p.evaluate(()=>window.calls.length),4)
  await send('good')
  await p.locator('#origin').getByText('Astra 6.3').waitFor()
  const calls=await p.evaluate(()=>window.calls.slice(-2))
  assert.equal(calls[0].stage,'plan')
  assert(!calls[0].records.includes('supplier seeks payment'))
  assert.equal(JSON.parse(calls[1].records).sources.length,1)
  assert(!/60 rolls|Call the client|Verma/.test(calls[1].records))
  await p.fill('#doc-body','Edited proposal with review notes')
  for(const width of [1440,1120,1000,840,520,390]){
    await p.setViewportSize({width,height:830})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' overflow')
  }
  await p.click('#save')
  await p.waitForSelector('#drafts')
  await p.reload()
  await p.locator('#drafts').getByText('Edited proposal with review notes').waitFor()
  assert.equal(await p.locator('#drafts article').count(),2)
  await p.click('#drafts [data-action=export-pdf]')
  await p.waitForFunction(()=>window.pdf?.body==='Edited proposal with review notes')
  await p.goto(url.replace('demo-0','demo-1')+'/agent')
  assert.equal(await p.inputValue('#task'),'')
  assert.equal(await p.locator('#product').isVisible(),false)
  assert.deepEqual(errors,[])
  console.log('Agent approval, scope, real TXT, rejected evidence, cancellation, editing, persistence, PDF bridge and window widths passed. Mocked API.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
