// Loopback only. Use temporary profiles and fictional records.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function test(){
  const b=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await b.newPage()
    const base='http://127.0.0.1:5184/?demo=1&ui=desk#'
    p.setDefaultTimeout(5000)
    const errors=[],sent=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',r=>{
      const url=new URL(r.request().url())
      if(url.origin!==new URL(base).origin)return r.abort()
      if(url.pathname==='/api/ai/status')return r.fulfill({json:{enabled:true,model:'fixture'}})
      if(url.pathname.startsWith('/api/ai/')){
        sent.push(r.request().postDataJSON())
        return r.fulfill({json:{model:'fixture',answer:'Record [Notes] “payment for two deliveries”\nUnsupported [Notes] “the missing signed certificate”'}})
      }
      return r.continue()
    })
    await p.goto(base+'case/demo-0/chat')
    await p.click('.context-toggle')
    await p.getByLabel('Notes',{exact:true}).check()
    await p.fill('#question','Check the two deliveries')
    await p.press('#question','Enter')
    await p.waitForSelector('.answer-points details')
    assert.equal(sent.length,1)
    assert.deepEqual(Object.keys(sent[0]).sort(),['context','question'])
    await p.click('.answer-points summary')
    assert.equal(await p.innerText('.answer-points mark'),'payment for two deliveries')
    assert.match(await p.innerText('.answer-points li:last-child'),/Unsourced/)
    await p.click('[data-action=edit]')
    await p.check('dialog [name=aiDisabled]')
    await p.click('dialog button[type=submit]')
    await p.getByText(/Online AI disabled/).first().waitFor()
    await p.reload()
    await p.getByText(/Online AI disabled/).first().waitFor()
    assert.equal(await p.locator('button[data-mode=ai]').count(),0)
    await p.fill('#question','Next hearing')
    await p.press('#question','Enter')
    await p.waitForFunction(()=>document.querySelector('.turn:last-child .question')?.textContent==='Next hearing')
    const actual=await p.evaluate(async()=>{
      const {allCases}=await import('/store.js')
      const {reviewedChat,agentStep,aiScope}=await import('/native.js')
      const {needsReview}=await import('/document-engine.js')
      const {eligibleResearch,adverseReference,renderAnswer}=await import('/answer-review.js')
      const c=(await allCases()).find(row=>row.id==='demo-0')
      const stale={...c,aiDisabled:false}
      const signal=new AbortController().signal
      const calls=await Promise.allSettled([reviewedChat('Test','',signal,stale),agentStep('digest','Test','{}',signal,stale),aiScope(stale)])
      const research=[{courtKey:'old',title:'Vendor v. Sample'},{evidence:{key:'old'}},
        {title:'Later case',evidence:{key:'new',prior:'old',treatment:'Reversed'}}]
      const turn=c.chat.find(m=>m.review)
      return {blocked:calls.map(r=>r.reason?.message.includes('disabled')),file:c.docs[0].name,
        ocr:[79,80,89,90].map(confidence=>needsReview({text:'text',confidence})),
        region:needsReview({text:'page',confidence:96,regions:[[0,4,0,0,0,0,88]]}),
        eligible:eligibleResearch({research}).map(r=>r.title),
        warning:adverseReference({research},'Vendor v Sample'),
        changed:!renderAnswer(c,turn,[['Notes','changed source']]).includes('Exact text match')}
    })
    assert.deepEqual(actual,{blocked:[true,true,true],file:'Delivery register.txt',ocr:[true,true,true,false],
      region:true,eligible:['Later case'],warning:true,changed:true})
    await p.goto(base+'case/demo-0/agent')
    await p.waitForSelector('#generate:disabled')
    assert.equal(sent.length,1)
    assert.deepEqual(errors,[])
    console.log('Local-only chat, scope rechecks, OCR boundaries, stale quotes and adverse authority passed')
  }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
