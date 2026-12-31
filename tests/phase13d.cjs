const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1320,height:860}})
    p.setDefaultTimeout(5000)
    const errors=[],calls=[]
    p.on('pageerror',e=>errors.push(e.message))
    const base='http://127.0.0.1:5184/?demo=1&ui=desk#'
    const open=async path=>{await p.goto(base+path);await p.reload();await p.waitForSelector('main')}
    const click=name=>p.getByRole('button',{name,exact:true}).click()
    const field=name=>p.locator('dialog [name="'+name+'"]')
    const save=async()=>{
      await p.click('dialog [type=submit]')
      await p.waitForSelector('dialog[open]',{state:'hidden'})
    }
    const has=text=>p.locator('.prep').getByText(text,{exact:false}).first().waitFor()
    const read=()=>p.evaluate(async()=>(await (await import('/store.js')).allCases()).find(c=>c.id==='challenge'))
    await open('cases')
    await p.evaluate(async()=>{
      const {sample}=await import('/model.js'),{save}=await import('/store.js')
      const [c,files]=sample()
      c.id='challenge'
      const source=c.docs[0].id
      c.preparation=['60 rolls received','40 rolls received'].map((quote,i)=>({id:'p'+i,kind:'passage',source,page:'1',title:'Entry '+i,quote}))
      c.preparation.push({id:'other',title:'Older issue',kind:'argument',position:'SECRET POSITION',facts:[],authorities:[],opponent:'Disputed signature'})
      c.register={exhibits:[{number:'P-2',title:'Receipt',source,status:'Outstanding',position:'Admitted',responses:[{position:'Denied'}]}]}
      c.research=['Main','Dissent'].map((title,i)=>({title,source:title+' citation',id:'law'+i,
        evidence:{excerpt:title+' reasoning',key:'key'+i,page:i+5,checked:'yes'}}))
      await save(c,files)
    })
    const path='case/challenge/prepare/argument'
    await open(path)
    await has('Hypothetical opposing position')
    await has('No supporting record passage')
    await click('Add issue')
    await field('title').fill('Was delivery complete?')
    await field('opponent').fill('Only part delivered')
    await field('pleading').selectOption('p1')
    await field('facts-0').check()
    await field('law-0').check()
    await field('contrary-0').check()
    await click('Save issue')
    await p.locator('#error').getByText(/opposing pleading/).waitFor()
    await field('facts-1').check()
    await click('Save issue')
    await p.locator('#error').getByText(/one role/).waitFor()
    await field('contrary-0').uncheck()
    await field('contrary-1').check()
    await p.click('.prep-assist summary')
    await field('destination').selectOption('challenge')
    const draft={
      position:{text:'The first entry records delivery.',sources:[{id:'F1',quote:'60 rolls'},{id:'L3',quote:'Main reasoning'}]},
      weakness:{text:'PRIVATE RISK · Compare the entries.',sources:[{id:'F2',quote:'40 rolls'}]}
    }
    let answer
    await p.route('**/api/ai/chat',route=>{
      calls.push(route.request().postDataJSON())
      return route.fulfill({json:{answer:JSON.stringify(answer)}})
    })
    await click('Review request')
    await p.waitForSelector('[data-preview] button')
    await field('title').fill('Was delivery complete in March?')
    assert.equal(await p.locator('[data-preview] button').count(),0)
    await field('title').fill('Was delivery complete?')
    assert.equal(calls.length,0)
    for(const bad of [{id:'F1',quote:'fabricated'},{id:'F2',quote:'40 rolls'},{id:'F9',quote:'60 rolls'}]){
      answer=structuredClone(draft)
      answer.position.sources[0]=bad
      await click('Review request')
      await click('Send to AI')
      await p.locator('[data-preview]').getByText(/unmatched/).waitFor()
      assert.equal(await field('position').inputValue(),'')
      assert.equal(await field('weakness').inputValue(),'')
    }
    answer=draft
    await click('Review request')
    await p.waitForSelector('[data-preview] button')
    assert.equal(calls.length,3)
    await click('Send to AI')
    await p.waitForSelector('[data-preview] p')
    assert(!calls[3].context.includes('SECRET POSITION'))
    assert.deepEqual(JSON.parse(calls[3].context).sources.map(s=>s.opposing),[false,true,false,true])
    assert.equal(await field('position').inputValue(),'')
    await click('Append both for review')
    assert.match(await field('position').inputValue(),/PDF p. 5/)
    await save()
    await p.reload()
    for(const msg of ['PRIVATE RISK','Contrary authorities','Dissent reasoning','Conflicting exhibit positions','Paper copy outstanding','Opposing position · pleading linked','Prepare a reply','Matches current page text'])await has(msg)
    await click('Move down')
    await has('1. Older issue')
    await click('Create follow-up')
    assert.doesNotMatch(await field('title').inputValue(),/PRIVATE RISK/)
    await field('title').fill('Collect original slip')
    await save()
    await has('Open · Collect original slip')
    const c=await read()
    const note=c.preparation.find(r=>r.kind==='assessment')
    assert.equal(c.register.tasks[0].prepId,note.id)
    assert(!JSON.stringify(c.register.tasks).includes('PRIVATE'))
    assert.equal(c.preparation.filter(r=>r.kind==='argument')[1].id,note.issueId)
    for(const width of [1320,800]){
      await p.setViewportSize({width,height:860})
      assert(await p.locator('.prep').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/issues.png',fullPage:true})
    await click('Review weakness')
    await field('resolved').check()
    await save()
    await has('Was delivery complete?')
    assert(!(await p.innerText('.prep')).includes('PRIVATE RISK'))
    await p.locator('[data-prep=remove]').last().click()
    await p.waitForSelector('#status:text("Unlink this issue")')
    await open('packet/challenge')
    await p.getByLabel('Was delivery complete?',{exact:true}).check()
    await p.click('form button.primary')
    await p.waitForSelector('.packet-ready')
    const packet=await p.innerText('.packet-ready')
    assert.match(packet,/Contrary authority/)
    assert.match(packet,/Opposing pleading/)
    assert.doesNotMatch(packet,/PRIVATE RISK|SECRET POSITION|Collect original slip/)
    await p.evaluate(async()=>{
      const {save,allCases}=await import('/store.js')
      const c=(await allCases()).find(c=>c.id==='challenge')
      c.docs[0].scans={1:{text:'Changed text'}}
      c.research.push({id:'later',evidence:{prior:'key0',treatment:'Reversed'}})
      await save({...c,aiDisabled:true})
    })
    await open(path)
    await p.locator('.prep-weakness li').filter({hasText:'Text changed'}).first().waitFor()
    await has('Overruled or reversed')
    await p.locator('[data-prep=edit]').last().click()
    await p.waitForSelector('[name=unlink]')
    assert.equal(await p.locator('[data-review]').count(),0)
    await click('Cancel')
    await open('case/challenge/prepare/assessment')
    await has('Resolved')
    await click('Remove')
    await save()
    const updated=await read()
    assert.equal(updated.register.tasks[0].title,'Collect original slip')
    assert(!updated.register.tasks[0].prepId)
    assert.equal(calls.length,4)
    assert.deepEqual(errors,[])
    console.log('Paired drafting, rejected quotes, role checks, order, linked weaknesses, tasks, packet privacy and stale support passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
