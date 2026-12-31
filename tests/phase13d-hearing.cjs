const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1430,height:920}})
    const errors=[],calls=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(5000)
    const field=k=>p.locator('dialog [name="'+k+'"]')
    const open=async path=>{await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#'+path);await p.reload();await p.waitForSelector('main')}
    const click=name=>p.getByRole('button',{name,exact:true}).click()
    const save=async()=>{await p.click('dialog [type=submit]');await p.waitForSelector('dialog[open]',{state:'hidden'})}
    const snap=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.png'})}
    await open('cases')
    const count=await p.evaluate(async()=>{
      const {speakingPlan}=await import('/hearing-outline.js')
      let n=0
      for(let minutes=1;minutes<=60;minutes++)for(const pace of [80,90,110,130,180]){
        const stages=speakingPlan('Opening','Record',[{title:'First',position:'word '.repeat(5000),alternative:'Fallback'},
          {title:'Second',position:'Final point',reply:'Answer'}],minutes,pace)
        if(stages.length!==5||stages[0].start!==0||stages[4].end!==minutes*60||
          stages.some((s,i)=>s.used>s.budget||i&&stages[i-1].end!==s.start)||
          stages.reduce((a,b)=>a+b.used,0)>pace*minutes||!stages[2].body.includes('2. Final point')||
          !stages[4].body.includes('Fallback'))throw Error('Time budget failed')
        n++
      }
      const reply=speakingPlan('','',[{counter:'Delivery denied'},{counter:'Already answered',reply:'See receipt'}])[3].body
      if(!reply.includes('Prepare a reply to · Delivery denied')||!reply.includes('2. See receipt')||
        reply.includes('Already answered'))throw Error('Objection presented as a rebuttal')
      for(const invalid of [0,-1,61,2.5]){
        try{speakingPlan('','',[],invalid)}catch{continue}
        throw Error('Invalid minutes accepted')
      }
      const {sample}=await import('/model.js'),{save}=await import('/store.js')
      const [c,files]=sample(),source=c.docs[0].id
      c.id='oral'
      c.preparation=[
        {kind:'passage',id:'a',title:'First slip',source,page:'1',quote:'60 rolls received'},
        {kind:'passage',id:'b',title:'Second slip',source,page:'1',quote:'40 rolls received'},
        {kind:'witness',id:'w',title:'Arun',facts:['a','b'],role:'PRIVATE ROLE',comparison:'PRIVATE COMPARISON',notes:'PRIVATE WITNESS',questions:'PRIVATE ROUGH DRAFT'},
        {kind:'assessment',id:'private',title:'PRIVATE GAP',facts:[]},
        {kind:'argument',id:'x',title:'Quantity',position:'Received both deliveries',oral:'Receipt confirmed',reply:'Check totals',alternative:'Inspect originals',facts:['a'],authorities:['law']},
        {kind:'argument',id:'y',title:'Condition',position:'Condition disputed',reply:'Inspect goods',alternative:'Review records',facts:['b'],authorities:[]}
      ]
      c.research=[{id:'law',source:'Example citation',title:'Example decision',evidence:{key:'k',page:6,checked:'yes',excerpt:'FULL AUTHORITY TEXT'}}]
      await save(c,files)
      return n
    })
    assert.equal(count,300)
    const path='case/oral/prepare/witness'
    await open(path)
    await click('Add question')
    await field('second').selectOption('a')
    await click('Suggest locally')
    await p.getByText(/two distinct passages/).waitFor()
    await field('second').selectOption('b')
    await click('Suggest locally')
    await click('Use questions')
    assert.match(await field('yes').inputValue(),/Second slip/)
    await field('answer').fill('PRIVATE ANSWER')
    const draft={question:'Were you present?',yes:'When did you arrive?',no:'Who was present?',unknown:'Would the slip help?',quotes:['60 rolls','40 rolls']}
    let answer={...draft,quotes:['40 rolls','60 rolls']}
    await p.route('**/api/ai/chat',route=>{
      calls.push(route.request().postDataJSON())
      return route.fulfill({json:{answer:JSON.stringify(answer)}})
    })
    await click('Review AI request')
    assert.equal(calls.length,0)
    await click('Send to AI')
    await p.getByText(/does not match/).waitFor()
    assert.match(await field('question').inputValue(),/personally observe/)
    answer=draft
    await click('Review AI request')
    await click('Send to AI')
    await click('Use questions')
    for(const call of calls)assert.deepEqual(JSON.parse(call.context),[{page:1,quote:'60 rolls received'},{page:1,quote:'40 rolls received'}])
    for(const choice of ['yes','no','unknown']){
      await field('outcome').selectOption(choice)
      assert((await p.innerText('[data-follow]')).includes(draft[choice]))
    }
    await snap('witness')
    await save()
    await click('Add question')
    await field('question').fill('Did you check quantity?')
    await save()
    await click('Earlier')
    await p.getByText('1. Did you check quantity?').waitFor()
    await click('Edit')
    await field('facts-1').uncheck()
    await p.click('dialog [type=submit]')
    await p.locator('#error').getByText(/Update the linked/).waitFor()
    await field('facts-1').check()
    await save()
    await p.reload()
    await p.getByText('2. Were you present?').waitFor()
    assert.match(await p.innerText('.cross-current'),/Would the slip help/)
    await open('packet/oral')
    const preview=async()=>{await p.click('.packet form button.primary');await p.waitForSelector('.packet-ready');return p.innerText('.packet-ready')}
    await p.getByLabel('Quantity',{exact:true}).check()
    await p.getByLabel('Condition',{exact:true}).check()
    const initial=await preview()
    assert.match(initial,/Five-minute oral brief/)
    assert.doesNotMatch(initial,/Arun|Were you present|PRIVATE/)
    for(const n of [10,15,30,5]){
      await click(n+' min')
      assert.equal(await p.inputValue('[name=minutes]'),String(n))
    }
    await p.selectOption('[name=format]','note')
    await p.fill('[name=minutes]','7')
    await p.fill('[name=pace]','100')
    await p.fill('[name=relief]','Order inspection')
    await p.getByLabel(/Arun/).check()
    const note=await preview()
    for(const term of ['Hearing note','7-minute oral brief','7:00','1. Receipt confirmed','2. Condition disputed','Order inspection',
      'Inspect originals','Were you present?','Who was present?','Source references','PDF p. 6','[1]','[2]','[3]'])assert(note.includes(term),term)
    assert.doesNotMatch(note,/FULL AUTHORITY TEXT|PRIVATE|Call the client/)
    if(process.env.SHOTS)await p.pdf({path:process.env.SHOTS+'/hearing.pdf',preferCSSPageSize:true})
    await click('Start rehearsal')
    await p.waitForFunction(()=>document.querySelector('.brief-timer output').textContent.startsWith('6:59'))
    await click('Pause')
    await click('Resume')
    await click('Reset')
    assert.match(await p.innerText('.brief-timer'),/7:00/)
    await snap('note')
    await click('Start rehearsal')
    await p.fill('[name=minutes]','0')
    assert.equal(await p.locator('.packet-ready,.brief-timer output').count(),0)
    assert(!await p.locator('.packet form').evaluate(f=>f.checkValidity()))
    await p.uncheck('[name=oral]')
    const untimed=await preview()
    assert.match(untimed,/Fallback · Inspect originals/)
    assert.doesNotMatch(untimed,/words per minute/)
    await p.selectOption('[name=format]','bundle')
    const body=await preview()
    assert.match(body,/FULL AUTHORITY TEXT/)
    assert.match(body,/Cross-examination/)
    assert.doesNotMatch(body,/PRIVATE/)
    await p.evaluate(async()=>{
      const {allCases,save}=await import('/store.js')
      const c=(await allCases()).find(c=>c.id==='oral')
      c.docs[0].scans={1:{text:'Replacement'}}
      await save({...c,aiDisabled:true})
    })
    await p.reload()
    await p.getByLabel(/Arun/).check()
    await p.click('.packet form button.primary')
    await p.getByText(/Text changed/).waitFor()
    await open(path)
    await click('Add question')
    assert.equal(await p.locator('[data-cross-ai]').count(),0)
    await field('question').fill('Question?')
    await p.click('dialog [type=submit]')
    await p.locator('#error').getByText(/Evidence changed/).waitFor()
    assert.deepEqual(errors,[])
    console.log('300 budgets, witness branches, private exclusions, rejected quotes, stale record, note, full bundle and timer passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
