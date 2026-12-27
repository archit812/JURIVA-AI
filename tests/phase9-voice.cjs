const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const site='http://127.0.0.1:5184/'
  const page=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'})
  const errors=[]
  const example='Open Sharma versus Kapoor, summarise the last hearing, prepare tomorrow’s arguments and create a printable brief.'
  try{
    page.setDefaultTimeout(4000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(site+'?ui=desk#cases')
    await page.waitForSelector('main')
    await page.evaluate(async()=>{
      const {newCase}=await import('/model.js')
      const {save}=await import('/store.js')
      for(const [id,number] of [['one','CS 1/31'],['two','CS 2/31'],['excluded','Restricted'],['old','Archived']]){
        const c={...newCase({title:'Sharma v. Kapoor',number,court:'Fictional court'}),id,confidential:id==='excluded',archived:id==='old'}
        c.notes=[{id:'n',section:'Private notes',text:'Never include this'},{id:'arg',section:'Arguments',text:'Review the delivery receipt '+id}]
        c.register={hearings:[{id:'first',title:'Older hearing',date:'2025-02-01'},{id:'second',title:'Directions '+id,date:'2025-02-04',detail:'Check receipt'},{id:'future',title:'Future event',date:'2099-02-04'}]}
        c.preparation=[{kind:'argument',title:'Quality issue',position:'Check invoice',reply:'Review delivery notes'},{kind:'witness',notes:'Never reveal witness notes'}]
        await save(c)
      }
    })
    await page.reload()
    await page.click('a[href="#voice"]')
    const command=async text=>{
      await page.fill('[aria-label=Transcript]',text)
      await page.click('[data-review]')
    }
    const read=()=>page.evaluate(async()=>(await (await import('/store.js')).allCases()))
    await command(example)
    assert.equal(await page.locator('.voice-choice').count(),2)
    assert.doesNotMatch(await page.innerText('.voice-result'),/Archived|Restricted/)
    await page.getByRole('button',{name:/CS 2\/31/}).click()
    const preview=page.locator('.voice-result textarea')
    const text=await preview.inputValue()
    for(const str of ['Directions two','Check receipt','Review the delivery receipt two','Review delivery notes','No matching listing'])assert(text.includes(str),str)
    assert.doesNotMatch(text,/Never|Older hearing|Future event|Directions one/)
    assert((await read()).every(c=>!c.drafts.length))
    await preview.fill(text+'\nVerified by lawyer')
    await page.click('.voice-result .primary')
    await page.waitForURL('**#case/two/drafts')
    const after=await read()
    assert.equal(after.find(c=>c.id==='two').drafts[0].text,text+'\nVerified by lawyer')
    assert(after.filter(c=>c.id!=='two').every(c=>!c.drafts.length))
    await page.click('a[href="#voice/two"]')
    await command('Send this brief by email')
    assert.match(await page.innerText('.voice-status'),/cannot send/)
    await command('Prepare Hamilton hearing brief')
    assert.match(await page.innerText('.voice-status'),/Try/)
    assert.equal(await preview.count(),0)
    await command('Find Restricted')
    assert.match(await page.innerText('.voice-status'),/No matching/)
    await command('पिछली सुनवाई')
    assert.match(await preview.inputValue(),/Directions two/)
    await command('Open court diary')
    assert.equal(await page.getAttribute('.voice-result a','href'),'#diary')
    await command('Prepare a brief for CS 1/31')
    assert.match(await preview.inputValue(),/Directions one/)
    await page.fill('[aria-label=Transcript]','Edited target')
    assert.equal(await preview.count(),0)
    await page.click('[data-mode=note]')
    await command('Call tomorrow. Never send this.')
    await page.click('.voice-result .primary')
    await page.waitForURL('**#case/two')
    const note=(await read()).find(c=>c.id==='two').notes[0]
    assert.equal(note.section,'Private notes')
    assert.equal(note.text,'Call tomorrow. Never send this.')
    await page.evaluate(()=>location.hash='voice/excluded')
    await command('Prepare a printable brief')
    assert.match(await preview.inputValue(),/Directions excluded/)
    await page.click('[data-mode=draft]')
    await command('<img src=x> Test document')
    await page.fill('.voice-result input','My draft')
    await page.click('.voice-result .primary')
    await page.waitForURL('**#case/excluded/drafts')
    assert.equal((await read()).find(c=>c.id==='excluded').drafts[0].title,'My draft')
    assert.equal(await page.locator('img[src=x]').count(),0)
    // Simulate a desktop speech session without asking for real microphone access.
    await page.addInitScript(text=>{
      window.calls=[]
      window.__TAURI__={core:{invoke:async(cmd,data)=>{
        if(cmd!=='voice_capture')throw Error('Unexpected request '+cmd)
        window.calls.push(data)
        if(window.denied)return {phase:'error',message:'Speech access denied.'}
        if(data.op==='cancel')return {phase:'cancelled'}
        if(data.op==='finish')return {phase:'done',text}
        return {phase:'listening',text:'Open Sharma'}
      }}}
    },example)
    await page.goto(site+'?ui=desk&speech=fixture#voice')
    await page.waitForSelector('[data-listen]')
    assert.deepEqual(await page.evaluate(()=>window.calls),[])
    await page.selectOption('select[aria-label="Speech language"]','en-IN')
    await page.click('[data-listen]')
    await page.waitForSelector('[data-live=true]')
    assert(await page.isDisabled('[data-review]'))
    await page.click('[data-listen]')
    await page.waitForSelector('.voice-choice')
    assert.equal(await page.locator('.voice-choice').count(),2)
    assert((await page.evaluate(()=>window.calls)).every(x=>x.language==='en-IN'&&!('text' in x)))
    await page.fill('[aria-label=Transcript]','')
    await page.click('[data-listen]')
    await page.click('[data-discard]')
    assert.equal(await page.inputValue('[aria-label=Transcript]'),'')
    await page.evaluate(()=>window.denied=true)
    await page.click('[data-listen]')
    await page.getByText('Speech access denied.').waitFor()
    await page.evaluate(()=>window.denied=false)
    await page.click('[data-listen]')
    await page.waitForSelector('[data-live=true]')
    await page.evaluate(()=>location.hash='cases')
    await page.waitForFunction(()=>window.calls.filter(x=>x.op==='cancel').length===2)
    await page.evaluate(()=>location.hash='voice')
    await page.waitForSelector('.voice-page')
    for(const width of [480,840,1280]){
      await page.setViewportSize({width,height:840})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    }
    if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'voice.png')})
    assert.deepEqual(errors,[])
    console.log('Case resolution, reviewed brief, private notes, draft persistence, Hindi, simulated microphone, cancellation and narrow layouts passed')
  }catch(error){
    console.error(errors,page.url(),(await page.innerText('body')).slice(-400))
    throw error
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
