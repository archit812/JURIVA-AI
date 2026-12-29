const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const base='http://127.0.0.1:5184'
  const p=await browser.newPage({viewport:{width:1270,height:850},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(5500)
  try{
    await p.route('**/*',r=>{
      if(new URL(r.request().url()).origin!==base){errors.push('External connection');return r.abort()}
      return r.continue()
    })
    await p.goto(base+'/?ui=desk#cases')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {sample}=await import('./model.js')
      const {save}=await import('./store.js')
      const [c,files]=sample()
      c.notes[1].text='Receipt · न्याय · नमस्ते <img src=x>'
      c.register={tasks:[
        {title:'Check the exhibit',id:'1',bundle:true,detail:'Secret description'},
        {title:'Completed task',id:'2',bundle:true,done:true},
        {title:'Not marked',id:'3'}],
        exhibits:[{id:'4',number:'P-1',title:'Invoice',bundle:true},{id:'5',number:'P-2',title:'Excluded exhibit'}]}
      c.chat=[{question:'Confidential chat',answer:'Confidential response'}]
      await save({...c,id:'phase11'},files)
    })
    await p.reload()
    await p.waitForSelector('main')
    await p.evaluate(()=>location.hash='brief/phase11')
    const start=async()=>{
      await p.click('[data-action=mobile-brief]')
      assert(await p.isDisabled('dialog [type=submit]'))
      assert.equal(await p.locator('dialog .brief-picks label').count(),6)
      assert.doesNotMatch(await p.innerText('dialog'),/Call the client|Secret description|Completed task|Not marked|Confidential|Excluded exhibit/)
      for(const text of ['Key facts','Hearing checklist','Exhibit index']){
        await p.locator('.brief-picks label').filter({hasText:text}).locator('input').check()
      }
      assert.equal(await p.locator('dialog img').count(),0)
      assert(await p.locator('dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth))
      assert.match(await p.innerText('dialog [data-count]'),/3 of 6 selected/)
    }
    await start()
    await p.click('dialog [data-action=close]')
    assert.equal(await p.locator('[data-brief-key]').count(),0)
    const download=async()=>{
      await start()
      const waiting=p.waitForEvent('download')
      await p.click('dialog [type=submit]')
      const file=await waiting
      assert.equal(file.suggestedFilename(),'Juriva hearing.txt')
      const bytes=fs.readFileSync(await file.path(),'utf8')
      assert.match(bytes,/^JURIVA-HEARING-1\n[A-Za-z0-9+/]+=*$/)
      assert.doesNotMatch(bytes,/Sharma|Receipt|Invoice|Delivery/)
      await p.waitForSelector('[data-brief-key]')
      assert.equal(await p.getAttribute('[data-brief-key]','type'),'password')
      await p.click('[data-reveal]')
      const key=await p.inputValue('[data-brief-key]')
      assert.equal(key.length,44)
      assert(!bytes.includes(key))
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
      assert.equal(await p.getAttribute('[data-brief-key]','type'),'password')
      await p.click('dialog [type=submit]')
      await p.waitForFunction(()=>document.querySelector('[data-brief-key]')?.value==='')
      assert(!await p.evaluate(k=>[localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(k)),key))
      return {bytes,key}
    }
    const limits=await p.evaluate(async()=>{
      const {protectBrief}=await import('./mobile-brief.js')
      const inputs=[[],Array(501).fill({text:'x'}),[{text:'界'.repeat(400000)}]]
      return Promise.all(inputs.map(items=>protectBrief({items}).then(()=>false,()=>true)))
    })
    assert.deepEqual(limits,[true,true,true])
    const first=await download()
    await p.setViewportSize({width:520,height:720})
    const second=await download()
    assert.notEqual(first.key,second.key)
    assert.notEqual(first.bytes,second.bytes)
    const data=await p.evaluate(async({bytes,key})=>{
      const {unseal}=await import('./exchange.js')
      return unseal(key,'hearing-brief',bytes.split('\n')[1])
    },first)
    assert.deepEqual(data.items.map(r=>r.section),['Key facts','Hearing checklist','Exhibit index'])
    assert.equal(data.items[0].reference,'Delivery register.txt · p. 1')
    assert.doesNotMatch(JSON.stringify(data),/Call the client|Confidential|Secret description|supplier seeks|signed delivery slips|rolls received|Excluded exhibit/)
    assert.deepEqual(errors,[])
    if(process.env.BRIEF_CHECK){
      const result=spawnSync(path.resolve(process.env.BRIEF_CHECK),[],{input:JSON.stringify([first,second]),encoding:'utf8'})
      if(result.status!==0)throw Error('Native reader interop check failed. '+result.stderr.slice(0,220))
      console.log(result.stdout.trim())
    }
    console.log('Selective export, cancel, narrow layout, privacy, fresh keys, hidden key cleanup and independent copies passed')
  }catch(e){console.error(errors,p.url(),(await p.innerText('main').catch(()=>'' )).slice(0,260));throw e}
  finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
