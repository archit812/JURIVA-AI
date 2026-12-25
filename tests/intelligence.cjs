const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const p=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'})
  try{
    const base='http://127.0.0.1:5184/?ui=desk#'
    const errors=[],requests=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(5000)
    const go=route=>p.goto(base+route)
    const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,name+'.png')})}
    let mode='valid'
    await p.route('**/api/ai/agent',async route=>{
      const data=route.request().postDataJSON()
      requests.push(data)
      const evidence=[{id:1,quote:'delivery on 14 March'}]
      const points=[{section:'Allegations',text:'The buyer alleges late delivery.',evidence},
        {section:'Missing information',text:'Where is the original signed receipt?',evidence},
        {section:'Possible conflict',text:'The dates differ.',evidence:[...evidence,{id:2,quote:'17 March'}]}]
      if(mode==='invalid')points[0].evidence=[{id:2,quote:'14 March'}]
      if(mode==='missing')points[1].evidence=[]
      if(mode==='single')points[2].evidence=evidence
      await route.fulfill({json:{points:mode==='absent'?[]:points}})
    })
    await go('cases')
    await p.waitForSelector('.new-case')
    await p.evaluate(async()=>{
      const {save}=await import('/store.js')
      const {newCase,describe}=await import('/model.js')
      const c={...newCase({title:'A v. B'}),id:'review'}
      const text='Pleading\nThe buyer alleges delivery  on 14 March.\nItem | Quantity\nPens | 42\nPencils | 70\n'+('Line of text for reading position.\n'.repeat(60))
      const pairs=[['Pleading.txt',text],['Receipt.txt','Receipt\nSupplier recorded 17 March.'],['Copy.txt',text],['Secret.txt','Excluded content'],['Large.txt','A'.repeat(54000)]]
      const files=pairs.map(([name,body])=>new File([body],name))
      c.docs=files.map(describe)
      await save(c,files.map((f,i)=>[c.docs[i].id,f]))
      const {classify}=await import('/document-engine.js')
      for(const t of ['FIR','Contract','Court order','Charge sheet','Judgment'])if(classify({name:'File.txt'},t)!==t)throw Error(t)
    })
    await p.reload()
    await p.waitForSelector('.hearing-card')
    await go('case/review/documents')
    await p.click('[data-action=file-index]')
    await p.waitForSelector('#index-files button[type=submit]')
    assert.match(await p.innerText('#index-files'),/Identical file · Pleading/)
    const entry=p.locator('#index-files fieldset').first()
    assert.equal(await entry.locator('select').inputValue(),'Pleading')
    await entry.locator('input').fill('Receipt.txt')
    await p.click('#index-files button[type=submit]')
    assert.match(await p.innerText('#index-files #error'),/different name/)
    await entry.locator('button').click()
    await p.click('#index-files button[type=submit]')
    await p.locator('#docs').getByText('Pleading 01.txt',{exact:true}).click()
    await p.selectOption('#reader-mode','Paper')
    await p.selectOption('#compare-document','0')
    await p.waitForSelector('#compare-pane .copy')
    assert.match(await p.innerText('#compare-pane .copy'),/17 March/)
    await p.click('.table-view summary')
    assert.equal(await p.locator('td').count(),6)
    await shot('compare')
    await p.locator('#source-copy').evaluate(el=>{
      const range=new Range(),text=el.firstChild,start=text.data.indexOf('14 March')
      range.setStart(text,start);range.setEnd(text,start+8)
      getSelection().removeAllRanges()
      getSelection().addRange(range)
    })
    await p.click('#annotate')
    await p.fill('#annotation textarea','Recheck the signed log')
    await p.click('#annotation button')
    await p.waitForSelector('.read-note')
    assert.equal(await p.innerText('#source-copy mark'),'14 March')
    await p.locator('#source-copy').evaluate(el=>{el.scrollTop=355;el.dispatchEvent(new Event('scroll'))})
    await p.keyboard.press('Escape')
    await go('case/review/agent')
    await p.waitForSelector('#case-agent')
    await go('case/review/documents')
    await p.locator('#docs').getByText('Pleading 01.txt',{exact:true}).click()
    await p.waitForSelector('#source-copy mark')
    assert.equal(await p.inputValue('#reader-mode'),'Paper')
    await p.waitForFunction(()=>document.querySelector('#source-copy').scrollTop>300)
    await p.keyboard.press('Escape')
    await p.click('[data-action=document-review]')
    const inputs=p.locator('.review-files input')
    await inputs.last().check()
    await p.click('#summary summary')
    await p.click('#summary-review')
    await p.getByText(/2 AI requests/).waitFor()
    await p.click('#summary-cancel')
    await inputs.last().uncheck()
    for(const i of [0,1])await inputs.nth(i).check()
    await p.click('#summary-local')
    await p.waitForSelector('[data-point]')
    assert.equal(requests.length,0)
    await p.selectOption('#summary-size','Detailed')
    for(mode of ['invalid','missing','single','absent','valid']){
      await p.click('#summary-review')
      assert.doesNotMatch(await p.innerText('#summary .review-preview'),/Excluded content|Recheck/)
      await p.click('#summary-send')
      if(mode==='valid')await p.waitForSelector('#summary-save')
      else if(mode==='absent')await p.getByText(/No supported points/).waitFor()
      else await p.waitForSelector('#summary-error:not(:empty)')
    }
    assert(requests.every(data=>data.stage==='digest'&&data.task.startsWith('Detailed')&&!data.records.includes('Excluded content')))
    assert.equal(await p.locator('[data-point]').count(),4)
    await p.click('[data-point="0"]')
    assert.equal(await p.textContent('#source-copy mark'),'delivery  on 14 March')
    await p.keyboard.press('Escape')
    await p.click('#summary-save')
    await p.waitForSelector('.document-review',{state:'detached'})
    await p.reload()
    await p.waitForSelector('#docs .entry')
    await go('case/review')
    await p.click('[data-citation="2"]')
    assert.equal(await p.innerText('#source-copy mark'),'17 March')
    for(const width of [991,768,480,390]){
      await p.setViewportSize({width,height:670})
      assert(await p.locator('dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    await p.keyboard.press('Escape')
    await go('brief/review')
    await p.waitForSelector('.paper')
    assert.doesNotMatch(await p.innerText('.paper'),/dates differ|Recheck|signed receipt/)
    assert.deepEqual(errors,[])
    console.log('Index, duplicate detection, rename, tables, annotations, comparison, position, batching, summary validation, privacy and citations passed')
  }catch(e){console.error(await p.locator('dialog[open]').allTextContents().then(v=>v.join(' ').slice(-320)));throw e}
  finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
