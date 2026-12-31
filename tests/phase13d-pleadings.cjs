const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1280,height:840}})
    p.setDefaultTimeout(4800)
    const errors=[],calls=[]
    p.on('pageerror',e=>errors.push(e.message))
    const base='http://127.0.0.1:5184/?demo=1&ui=desk#'
    const route='case/pleadings/prepare/argument'
    const click=name=>p.getByRole('button',{name,exact:true}).click()
    const field=name=>p.locator('dialog [name="'+name+'"]')
    const save=async()=>{
      await p.click('dialog [type=submit]')
      await p.waitForSelector('dialog[open]',{state:'hidden'})
    }
    const read=()=>p.evaluate(async()=>(await (await import('/store.js')).allCases()).find(c=>c.id==='pleadings'))
    const has=text=>p.locator('dialog').getByText(text,{exact:false}).first().waitFor()
    const request=async()=>{await click('Review request');await click('Send to AI')}
    await p.goto(base+'cases')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {sample,describe}=await import('/model.js'),{save}=await import('/store.js')
      const [c,files]=sample()
      c.id='pleadings'
      const add=(name,text)=>{
        const file=new File([text],name,{type:'text/plain'}),doc=describe(file)
        c.docs.push(doc)
        files.push([doc.id,file])
      }
      add('Reply.txt','Did the buyer sign the register? The buyer denies receipt of eight rolls.')
      add('Unselected.txt','SECRET MATERIAL')
      add('Long.txt','A'.repeat(34000)+' A final line.')
      await save(c,files)
    })
    let answer,delay
    await p.route('**/api/ai/chat',async route=>{
      calls.push(route.request().postDataJSON())
      const body=JSON.stringify(answer)
      if(delay)await delay
      await route.fulfill({json:{answer:body}}).catch(()=>{})
    })
    await p.goto(base+route)
    await p.reload()
    await click('Find issues')
    await click('Read selected pages')
    await has('Choose at least one document')
    await field('role0').selectOption('record')
    await field('range0').fill('9')
    await click('Read selected pages')
    await has('has no readable text')
    await field('range0').fill('1')
    await field('role1').selectOption('opposing')
    await field('focusIssue').fill('Delivery proof')
    await click('Read selected pages')
    await field('pick0').waitFor()
    assert.equal(await field('title0').inputValue(),'Did the buyer sign the register?')
    await p.click('[data-issue-preview] summary')
    assert.equal(calls.length,0)
    assert.doesNotMatch(await p.innerText('[data-issue-preview]'),/SECRET MATERIAL|Call the client|Unselected.txt/)
    const proposal={title:'Was delivery completed?',sources:[{id:'P1',quote:'60 rolls received'},{id:'P2',quote:'buyer denies receipt'}]}
    answer={issues:[proposal,{title:'Other?',sources:[{id:'P1',quote:'buyer denies receipt'}]}]}
    await click('Send to AI')
    await has('Unmatched or invalid')
    assert.equal(await field('pick1').count(),0)
    assert.equal(JSON.parse(calls[0].context).focus,'Delivery proof')
    answer={issues:[proposal,proposal]}
    await click('Send to AI')
    await field('pick1').check()
    assert.equal(await field('pick2').count(),0)
    await field('title1').fill('Was delivery complete?')
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/questions.png'})
    await save()
    await p.reload()
    await p.locator('.prep').getByText('1. Was delivery complete?').waitFor()
    const first=(await read()).preparation
    assert.equal(first.length,3)
    assert.equal(first[0].pleading,first[2].id)
    assert.equal(first[1].quote,'60 rolls received')
    await click('Simulate opposition')
    assert.equal(await field('destination').inputValue(),'simulate')
    await click('Review request')
    await has('Enter your position first')
    await field('position').fill('The delivery was recorded.')
    await field('oral').fill('SECRET ORAL')
    await field('weakness').fill('SECRET WEAKNESS')
    await field('opponent').fill('Actual pleaded position')
    await field('reply').fill('First reply')
    const simulation={objection:{text:'Test quantity',sources:[{id:'F2',quote:'buyer denies receipt'}]},
      reply:{text:'Point to register',sources:[{id:'F1',quote:'60 rolls'}]}}
    for(const wrong of ['objection','reply']){
      answer=structuredClone(simulation)
      answer[wrong]=simulation[wrong==='reply'?'objection':'reply']
      await request()
      await has('unmatched source')
      assert.equal(await field('counter').inputValue(),'')
    }
    assert.doesNotMatch(calls.at(-1).context,/First reply|SECRET|Actual pleaded position/)
    await field('stressReply').check()
    answer=simulation
    await request()
    await has('This is a simulation')
    assert.equal(JSON.parse(calls.at(-1).context).reply,'First reply')
    assert.doesNotMatch(calls.at(-1).context,/SECRET/)
    assert.equal(await field('reply').inputValue(),'First reply')
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/simulation.png'})
    await click('Append both for review')
    assert.match(await field('counter').inputValue(),/Hypothetical objection/)
    assert.match(await field('reply').inputValue(),/First reply[\s\S]*Proposed rebuttal/)
    assert.equal(await field('opponent').inputValue(),'Actual pleaded position')
    await field('destination').selectOption('reframe')
    answer={issue:{text:'Which deliveries were recorded?',sources:[{id:'F1',quote:'60 rolls'}]}}
    await request()
    await click('Use revised question')
    await save()
    await p.reload()
    await p.locator('.prep').getByText('1. Which deliveries were recorded?').waitFor()
    const edited=(await read()).preparation[0]
    assert.equal(edited.id,first[0].id)
    assert.deepEqual(edited.facts,first[0].facts)
    assert.match(edited.reply,/Point to register/)
    await click('Find issues')
    await field('role3').selectOption('record')
    await click('Read selected pages')
    await p.click('[data-issue-preview] summary')
    await has('2 batch')
    const before=calls.length
    let resume
    delay=new Promise(resolve=>{resume=resolve})
    answer={issues:[]}
    const sent=p.waitForRequest('**/api/ai/chat')
    await click('Send to AI')
    await sent
    await click('Stop')
    resume()
    await has('Stopped.')
    assert.equal(calls.length,before+1)
    await click('Read selected pages')
    await p.click('[data-issue-preview] summary')
    await click('Send to AI')
    await p.waitForSelector('[data-issue-preview] summary',{state:'detached'})
    assert.equal(calls.length,before+3)
    assert(calls.slice(-2).every(body=>body.context.length<=30000))
    assert.match(calls.at(-1).context,/A final line/)
    await click('Cancel')
    await p.evaluate(async()=>{
      const {allCases,save}=await import('/store.js')
      const c=(await allCases()).find(c=>c.id==='pleadings')
      await save({...c,aiDisabled:true})
    })
    await p.reload()
    await click('Find issues')
    await field('role1').selectOption('opposing')
    await click('Read selected pages')
    await field('pick0').check()
    assert.equal(await p.locator('[data-generate]').count(),0)
    await save()
    assert.equal((await read()).preparation[0].title,'Did the buyer sign the register?')
    assert.equal(await p.locator('[data-prep=simulate]').count(),0)
    assert.equal(calls.length,before+3)
    assert.deepEqual(errors,[])
    console.log('Local questions, scoped AI batches, cancellation, bad citations, role separation, rebuttal and issue reframing passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
