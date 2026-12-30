// Run against serve.py. Measure the All tools destinations independently of case shortcuts.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function audit(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const base='http://127.0.0.1:5184/?demo=1&ui=desk'
    const p=await browser.newPage({viewport:{width:1300,height:840}})
    p.setDefaultTimeout(7000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
    for(const origin of ['','/demo-0']){
      await p.goto(base+'#tools'+origin)
      await p.waitForSelector('.tool-card')
      const hrefs=await p.locator('.tool-card').evaluateAll(links=>links.map(a=>a.hash))
      assert.equal(hrefs.length,19)
      const results={}
      for(const href of hrefs){
        await p.locator('.tool-card[href="'+href+'"]').click()
        await p.waitForFunction(()=>!document.querySelector('.tool-card')&&document.querySelector('main'))
        const category=await p.evaluate(()=>document.querySelector('main .preview-bar')?'preview':document.querySelector('main').className||'unknown')
        const key=href.split('/')[1]
        assert.notEqual(category,'preview',key)
        if(['contract','translate'].includes(key))await p.waitForSelector(origin?'.case-work #work-source':'.account-settings a[href="#tool/'+key+'/demo-0"]')
        if(key==='acts')await p.getByRole('button',{name:'Bare Acts',exact:true,pressed:true}).waitFor()
        if(origin&&['drafting','templates'].includes(key)){
          await p.waitForSelector('dialog.studio[open]')
          if(key==='templates')await p.waitForSelector('#studio-versions:not([hidden])')
          await p.keyboard.press('Escape')
        }
        if(origin&&['summary','docqa'].includes(key)){
          await p.waitForSelector('dialog.document-review[open]')
          if(key==='summary')assert(await p.isVisible('#summary[open]'))
          await p.click('#review-close')
        }
        if(origin&&key==='scan'){
          await p.waitForSelector('#phone-scan')
          assert.equal(await p.inputValue('dialog [name=caseId]'),origin.slice(1))
          await p.keyboard.press('Escape')
        }
        if(key==='notifications')await p.waitForSelector('.agenda')
        if(category==='preview'){
          const frame=p.frameLocator('main iframe')
          await frame.locator('body').waitFor()
        }
        ;(results[category]??=[]).push(href.split('/')[1])
        await p.goto(base+'#tools'+origin)
        await p.waitForSelector('.tool-card')
      }
      console.log(JSON.stringify({origin:origin||'global',count:hrefs.length,results}))
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
audit().catch(e=>{console.error(e);process.exitCode=1})
