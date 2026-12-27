const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1400,height:900}})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(4500)
    const input=(key,value)=>p.fill('dialog [name="'+key+'"]',value)
    const click=name=>p.getByRole('button',{name,exact:true}).click()
    const tab=async key=>{
      await p.click('.prep a[href$="/'+key+'"]')
      await p.waitForSelector('.prep [aria-current][href$="/'+key+'"]')
    }
    const save=async()=>{
      await p.click('dialog button[type=submit]')
      await p.waitForSelector('dialog[open]',{state:'hidden'})
    }
    const expect=async text=>p.locator('.prep').getByText(text,{exact:false}).first().waitFor()
    await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#cases')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {save}=await import('/store.js')
      const {sample}=await import('/model.js')
      const [c,files]=sample()
      c.id='hearing-test'
      c.register={
        people:[{id:'person',title:'Respondent',service:'Pending',role:'Opposing party',phone:'private-phone'}],
        events:[{id:'event',title:'Second delivery',date:'2026-03-14',position:'Disputed'}],
        hearings:[{id:'hearing',title:'First hearing',date:'2026-02-10'}],
        exhibits:[{id:'ex',number:'P1',title:'Slip',position:'Admitted',responses:[{position:'Denied',party:'Buyer'}]}]
      }
      c.research=[{id:'test-law',source:'Test citation',title:'Fictional judgment',text:'test',
        evidence:{key:'fiction',excerpt:'Example holding',page:4,checked:'2026-01-01'}},
        {id:'other',title:'Unverified source',text:'Not a checked passage'}]
      await save(c,files)
    })
    await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#case/hearing-test')
    await p.reload()
    await p.click('.case-tabs a[href$="/prepare"]')
    for(const label of ['Service pending','Document missing','Conflicting exhibit positions','Disputed event','No pinpoint evidence'])await expect(label)
    const body=await p.innerText('.prep')
    assert(body.indexOf('First hearing')<body.indexOf('Second delivery'))
    assert(!body.includes('private-phone')&&!body.includes('Call the client'))
    for(const [title,quote] of [['First delivery','60 rolls received'],['Other delivery','40 rolls received']]){
      await tab('passage')
      await click('Add passage')
      await input('title',title)
      await input('quote','Invented fact')
      await click('Save passage')
      await p.waitForSelector('#error:not(:empty)')
      await p.locator('[data-page-preview]').evaluate((el,quote)=>{
        const i=el.value.indexOf(quote)
        el.setSelectionRange(i,i+quote.length)
      },quote)
      await click('Use selected text')
      assert.equal(await p.inputValue('[name=quote]'),quote)
      await save()
      await expect('Matches current page text')
    }
    await tab('assessment')
    await click('Add assessment')
    await input('title','Check quantities')
    await p.selectOption('[name=category]','Weakness')
    await input('detail','Private risk assessment')
    await p.check('[name=facts-0]')
    await save()
    await expect('Private risk assessment')
    await tab('argument')
    await p.click('.prep summary')
    await click('Second delivery')
    assert.equal(await p.inputValue('dialog [name=title]'),'Second delivery')
    assert.equal(await p.locator('dialog [name^=law-]').count(),1)
    await input('title','Delivery dispute')
    for(const key of ['position','opponent','counter','reply','alternative','oral'])await input(key,'Test '+key)
    await p.check('[name=facts-0]')
    await p.check('[name=law-0]')
    await save()
    await p.reload()
    await expect('Example holding')
    await expect('Test alternative')
    await expect('40 rolls received')
    await click('Edit')
    await input('oral','Updated submission')
    await save()
    await expect('Updated submission')
    await tab('witness')
    await click('Add witness')
    await input('title','Arun')
    await input('comparison','Compare delivery volumes')
    await input('notes','PRIVATE PREPARATION')
    await p.check('[name=facts-0]')
    await p.check('[name=facts-1]')
    await save()
    await p.click('.prep-compare summary')
    await expect('Distinct figures or negatives')
    assert.equal(await p.locator('.prep-compare .prep-line div').allTextContents().then(t=>t.join(',')),'40,60')
    await p.getByText('Suggested questions for review').click()
    await expect('personally observe')
    await expect('60 rolls received')
    for(const width of [1400,1000,790]){
      await p.setViewportSize({width,height:900})
      assert(await p.locator('.prep').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/prep-'+width+'.png'})
    }
    await tab('passage')
    await p.locator('[data-prep=remove]').first().click()
    await p.waitForSelector('#status:text("Unlink this passage")')
    await p.locator('[data-prep=edit]').first().click()
    await input('quote','60 rolls received')
    await click('Save passage')
    await p.waitForSelector('#error:text("Unlink this passage")')
    await click('Cancel')
    const excluded=await p.evaluate(async()=>{
      const {allCases}=await import('/store.js')
      const {sources}=await import('/agent-core.js')
      const {references}=await import('/matter-data.js')
      const c=(await allCases()).find(x=>x.id==='hearing-test')
      return references(c,c.docs[0].id)&&!JSON.stringify(sources(c)).includes('PRIVATE PREPARATION')
    })
    assert(excluded)
    await p.click('a[href="#brief/hearing-test"]')
    const paper=await p.innerText('.paper')
    for(const s of ['PRIVATE PREPARATION','Private risk assessment','Updated submission','Example holding'])assert(!paper.includes(s))
    await p.evaluate(async()=>{
      const {allCases,save}=await import('/store.js')
      const c=(await allCases()).find(x=>x.id==='hearing-test')
      c.docs[0].scans={1:{text:'Changed page text'}}
      await save({...c,archived:true})
    })
    await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#case/hearing-test/prepare/witness')
    await p.reload()
    await expect('PRIVATE PREPARATION')
    await expect('Text changed')
    assert.equal(await p.locator('[data-prep]').count(),0)
    assert.deepEqual(errors,[])
    console.log('Preparation checks, evidence matching, assessment, issue links, witnesses, archive and privacy passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
