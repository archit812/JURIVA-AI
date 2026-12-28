const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
async function check(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const p=await browser.newPage({viewport:{width:1410,height:920},reducedMotion:'reduce'})
  const errors=[],base='http://127.0.0.1:5184'
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>errors.push(e.message))
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const fill=(k,v)=>p.fill('dialog[open] [name='+k+']',v)
  const closed=()=>p.waitForSelector('dialog[open]',{state:'hidden'})
  const submit=async name=>{await click(name);await closed()}
  const read=()=>p.evaluate(async()=>(await (await import('./store.js')).allCases()).find(c=>c.id==='test'))
  const area=async id=>{
    await p.click('[data-preset]')
    await p.selectOption('dialog [name=practiceArea]',id)
    await submit('Apply to this case')
    await p.click('.plan summary')
  }
  const openDraft=()=>p.locator('.plan-actions button').filter({hasText:'Draft ·'}).click()
  try{
    await p.route('**/*',r=>{
      if(new URL(r.request().url()).origin!==base){errors.push('Unexpected external request');return r.abort()}
      return r.continue()
    })
    await p.goto(base+'/?ui=desk#cases')
    await p.waitForSelector('main')
    const {plans,methods}=await p.evaluate(async()=>{
      const {save}=await import('./store.js')
      const {newCase,describe}=await import('./model.js')
      const {plans,methods}=await import('./specialist-plans.js')
      const txt='Notice no. N-413\nIssued by: Test office\nReply by: 17/03/2031\nAssessment year: 2030\nQuery: Explain the credit.\nMark: SilverFox'
      const f=new File([txt],'Notice.txt'),doc={...describe(f),id:'notice'}
      const c={...newCase({title:'Fictional case',kind:'Civil'}),id:'test',docs:[doc],
        research:[{id:'cite',title:'Example award',source:'Tribunal 15',text:'Minority opinion'}]}
      await save(c,[[doc.id,f]])
      await save({...newCase({title:'Other',kind:'Civil'}),id:'other'})
      return {plans,methods}
    })
    assert.equal(Object.keys(plans).length,22)
    await p.reload()
    await p.waitForSelector('main')
    await p.evaluate(()=>location.hash='case/test/specialist')
    await p.waitForSelector('.plan summary')
    const samples={
      banking:{principal:'10000',rate:'10',days:'365',fees:'51',paid:'1000'},
      family:{costs:'18000',income:'6000',paid:'1000',months:'3'},
      injury:{medical:'100.10',monthly:'4.20',months:'3',other:'1',paid:'0.01'},
      estates:{value:'101',debt:'1',beneficiary:'B',share:'65'},
      insolvency:{claimed:'90000',admitted:'82000',paid:'13500'},
      media:{revenue:'110.05',deductions:'10',rate:'10',paid:'1'}
    }
    const expected={banking:'10,051.00',family:'33,000.00',injury:'113.69',estates:'65.00',insolvency:'68,500.00',media:'9.01'}
    for(const [id,plan] of Object.entries(plans)){
      await area(id)
      assert.match(await p.innerText('.plan summary'),new RegExp(plan.name))
      if(id==='tax'){
        await click('Search case')
        await click('Read notice')
        assert.equal(await p.inputValue('dialog [name=title]'),'N-413')
        assert.equal(await p.inputValue('dialog [name=date]'),'2031-03-17')
        assert.equal(await p.inputValue('dialog [name=v_issuer]'),'Test office')
        await fill('v_reply','See exhibit six')
        await fill('page','2')
        await click('Save entry')
        await p.getByText('Page outside this file.').waitFor()
        await fill('page','1')
      }else if(id==='ip'){
        await p.fill('.plan-search input','SilverFox')
        await click('Search case')
        await click('Use source')
        await fill('title','SilverFox')
        await fill('date','2030-01-19')
      }else if(id==='arbitration'){
        await p.fill('.plan-search input','Minority')
        await click('Search case')
        await click('Use citation')
        assert.match(await p.inputValue('dialog [name=detail]'),/Tribunal 15/)
        await fill('title','Production request')
      }else{
        await click('Add entry')
        await fill('title','Example '+id)
        if(id==='property'){
          await fill('v_from','A');await fill('v_to','B');await fill('date','2001-04-05')
        }
        if(methods[id]){
          for(const [k,v] of Object.entries(samples[id]))await fill('v_'+k,v)
          assert((await p.innerText('.plan-preview')).includes(expected[id]),id+' '+await p.innerText('.plan-preview'))
          await p.check('dialog [name=checked]')
          await fill('detail','Assumptions checked')
          assert(!await p.isChecked('dialog [name=checked]'))
          await p.check('dialog [name=checked]')
        }
      }
      await submit('Save entry')
      await p.waitForSelector('.plan-rows article')
      assert.equal(await p.locator('.plan-rows article').count(),1)
      await openDraft()
      const draft=await p.inputValue('dialog [name=text]')
      assert(draft.includes(plan.output)&&draft.includes(plan.sections[0]))
      if(methods[id])assert(draft.includes(expected[id])&&!draft.includes('Assumptions checked'))
      if(id==='tax')assert(draft.includes('See exhibit six')&&draft.includes('Explain the credit.'))
      await submit('Save to Drafting')
      if(id==='ip'){
        await p.click('.plan summary')
        await click('Open source')
        await p.waitForSelector('dialog[open] #page-body')
        await p.click('dialog[open] [data-action=close]')
        await click('Schedule task')
        await submit('Add to tasks')
        assert.equal((await read()).register.tasks[0].date,'2030-01-19')
        await click('Schedule task')
        await click('Add to tasks')
        await p.getByText(/Already scheduled/).waitFor()
        await click('Cancel')
      }
      if(id==='family'&&process.env.SHOTS){
        await p.click('.plan summary')
        await p.screenshot({path:path.join(process.env.SHOTS,'maintenance.png')})
      }
    }
    const c=await read()
    assert.equal(c.specialistEntries.length,22)
    assert.equal(c.drafts.length,22)
    assert.equal(c.register.tasks.length,1)
    await area('tax')
    await click('Add entry')
    await fill('title','N-414')
    await fill('v_reply','Other confidential matter')
    await submit('Save entry')
    await openDraft()
    await p.getByText(/Filter to one notice/).waitFor()
    await p.fill('.plan input[type=search]','N-413')
    await openDraft()
    assert.doesNotMatch(await p.inputValue('dialog [name=text]'),/Other confidential matter|N-414/)
    await click('Cancel')
    await area('insolvency')
    await click('Build schedule')
    await fill('basis','Fictional order')
    await fill('start','2028-02-28')
    await fill('lines','1 Check schedule\n4 Call creditor')
    await p.check('[name=roll]')
    await p.check('[name=weekends]')
    await fill('holidays','2028-03-03')
    assert.match(await p.innerText('.plan-preview'),/2028-03-06/)
    await p.check('dialog [name=confirmed]')
    await submit('Add to tasks')
    assert.deepEqual((await read()).register.tasks.map(x=>x.date).sort(),['2028-02-29','2028-03-06','2030-01-19'])
    await area('property')
    await click('Add entry')
    await fill('title','Example property')
    await fill('v_from','C');await fill('v_to','D');await fill('date','2005-04-05')
    await submit('Save entry')
    assert.match(await p.innerText('.plan-totals'),/from B to C/)
    await p.fill('.plan input[type=search]','Transferor · C')
    await click('Edit')
    await fill('v_from','B')
    await submit('Save entry')
    assert.equal(await p.innerText('.plan-totals'),'')
    await p.locator('.plan-rows article').last().getByText('Remove',{exact:true}).click()
    await submit('Remove entry')
    await area('estates')
    await click('Add entry')
    await fill('title','Example estates')
    for(const [k,v] of Object.entries(samples.estates))await fill('v_'+k,v)
    assert.match(await p.innerText('.plan-preview'),/exceed 100%/)
    await click('Cancel')
    await p.fill('[name=finding]','unsaved')
    assert.equal(await p.getByRole('button',{name:'Add entry'}).isDisabled(),true)
    await click('Discard changes')
    await p.setViewportSize({width:690,height:760})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const rejects=await p.evaluate(async()=>{
      const {compute}=await import('./specialist-plans.js')
      const {milestones}=await import('./specialist-schedule.js')
      const {notice}=await import('./specialist-register.js')
      const base={start:'2027-01-01',lines:'1 Same\n1 same',basis:'Test'}
      const tests=[
        ()=>compute('media',{revenue:'10',rate:'2',deductions:'11',paid:'0'}),
        ()=>compute('family',{income:'0',costs:'-1',months:'3',paid:'0'}),
        ()=>compute('family',{income:'0',costs:'1.245',months:'3',paid:'0'}),
        ()=>compute('insolvency',{claimed:'30',admitted:'40',paid:'0'}),
        ()=>compute('insolvency',{claimed:'30',admitted:'20',paid:'25'}),
        ()=>compute('estates',{value:'900',debt:'0',share:'101',beneficiary:'B'}),
        ()=>milestones(base),()=>milestones({...base,lines:'0 Test'}),()=>milestones({...base,lines:'1 Test',start:'2027-02-29'})
      ]
      return tests.every(test=>{try{test();return false}catch{return true}})&&!notice('Due date: 30/02/2027').date
    })
    assert(rejects)
    await p.evaluate(async()=>{
      const {save,allCases}=await import('./store.js')
      const c=(await allCases()).find(x=>x.id==='test')
      await save({...c,archived:true})
    })
    await p.reload()
    await p.click('.plan summary')
    assert.equal(await p.locator('.plan button').count(),0)
    await p.evaluate(()=>location.hash='case/other/specialist')
    await p.click('.plan summary')
    await p.getByText(/Add the first entry/).waitFor()
    assert.equal(await p.locator('.plan article').count(),0)
    assert.deepEqual(errors,[])
    console.log('All 22 registers and drafts, six calculators, schedules, notice reader, local research, sources, edit/remove, isolation and archived mode passed')
  }catch(e){
    console.error(errors,(await p.innerText('body').catch(()=>'')).slice(-900))
    throw e
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
