// Exercise review decisions with fictional judgments. The separate macOS smoke
// test covers the native bridge and real PDFs without inventing judicial treatment.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/reader-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
    await page.goto('http://127.0.0.1:5184/reader-test')
    await page.evaluate(async()=>{
      window.__TAURI__={core:{invoke:async(name,data)=>{
        if(name==='read_pdf')return ['1. A fictional case.\n65B. Example passage.','2. The   prior authority\nwas distinguished.']
        if(name==='page_image')return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZmwAAAABJRU5ErkJggg=='
        if(name==='research_web'){window.searchData=data;return {url:'https://example.org/',title:'Public note',text:'A reviewed quote.'}}
        if(name==='research_pdf')return [1]
        if(name==='reviewed_chat'){window.sent=data;return {answer:'Fixture summary'}}
        throw Error(name)
      }}}
      const {createReader,laterMentions}=await import('/research-reader.js')
      const mentions=laterMentions(['','2020-01-01','','','2019 INSC 12','','','original'],[
        {date:'2019-01-01',pages:['2019 INSC 12']},
        {date:'2022-01-01',pages:['2019 INSC 123','See 2019 INSC 12.']},
        {pages:['2019 INSC 12']}
      ])
      if(mentions.length!==1||mentions[0].page!==2)throw Error('Incorrect later citation matching')
      window.c={id:'reader-test',title:'Test case',research:[
        {courtKey:'a',decisionDate:'2015-01-01',title:'Earlier reference'},
        {courtKey:'b',decisionDate:'2026-01-01',title:'Newer reference'}
      ]}
      await (await import('/store.js')).save(window.c)
      const reader=window.reader=createReader(()=>window.c,(c,changes)=>Object.assign(c,changes))
      await reader.show({key:'test',title:'Fictional decision',date:'2020-01-01',url:'https://example.org/'})
    })
    assert.equal(await page.locator('#treatment select:first-child option').count(),2)
    await page.selectOption('.text-query select','number')
    await page.fill('.text-query input','§ 65B')
    await page.click('.text-query button')
    assert.match(await page.innerText('.passage-hits'),/Example passage/)
    await page.click('#law-next')
    await page.getByText(/Page 2 of 2/).waitFor()
    await page.selectOption('#treatment select:first-child','0')
    await page.fill('textarea','The prior authority was distinguished.')
    await page.click('#keep-quote')
    assert.match(await page.innerText('#check-status'),/Choose how/)
    await page.selectOption('#treatment select:last-child','Distinguished')
    await page.fill('[aria-label="Paragraph number"]','3')
    await page.click('#keep-quote')
    assert.match(await page.innerText('#check-status'),/Unresolved/)
    assert.equal(await page.evaluate(()=>window.c.research.length),2)
    await page.fill('[aria-label="Paragraph number"]','2')
    await page.click('#keep-quote')
    assert.match(await page.innerText('#check-status'),/Saved to/)
    const record=await page.evaluate(()=>window.c.research[0])
    assert.equal(record.evidence.prior,'a')
    assert.equal(record.evidence.treatment,'Distinguished')
    assert.match(record.evidence.digest,/^[a-f0-9]{64}$/)
    assert.equal(record.evidence.matched,'numbered block')
    assert.equal(record.evidence.page,2)
    assert.equal(record.evidence.locator,'2')
    await page.getByText('Review AI summary request').click()
    assert.equal(await page.evaluate(()=>window.sent),undefined)
    await page.getByText('Send to AI').click()
    await page.waitForFunction(()=>window.sent)
    const sent=await page.evaluate(()=>window.sent)
    assert.equal(sent.context,record.evidence.excerpt)
    assert.deepEqual(Object.keys(sent).sort(),['context','question','scope'])
    await page.click('#law-prev')
    assert.equal(await page.inputValue('textarea'),'')
    assert.equal(await page.inputValue('#treatment select:first-child'),'')
    await page.click('#law-close')
    await page.evaluate(async()=>{
      const {webResearch}=await import('/research-tools.js')
      const root=document.createElement('div')
      document.body.append(root)
      webResearch(root,{web:[['Public search','https://duckduckgo.com/']]},()=>c,()=>{},reader)
    })
    await page.click('summary')
    assert.match(await page.innerText('.web-side pre'),/fictional case/i)
    await page.getByLabel('Public web query').fill('search & law')
    await page.getByText('Search web',{exact:true}).click()
    await page.waitForFunction(()=>window.searchData)
    assert.deepEqual(await page.evaluate(()=>window.searchData),{index:0,query:'search & law (site:gov.in OR site:nic.in)'})
    assert.equal(await page.inputValue('.web-reference textarea'),'A reviewed quote.')
    assert.deepEqual(errors,[])
    console.log('Number lookup, date ordering, assessment, excerpt, page reset and explicit AI scope passed')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
