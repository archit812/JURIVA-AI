// An isolated, offline Tauri bridge. Public feed verification is opt-in in native-smoke.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1320,height:850},timezoneId:'America/Los_Angeles'})
    p.setDefaultTimeout(4500)
    await p.clock.install({time:new Date('2032-02-29T11:00:00+05:30')})
    const base='http://127.0.0.1:5184'
    const errors=[],calls=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==base){errors.push(url.origin);return route.abort()}
      return route.fulfill({path:path.join('app',url.pathname==='/'?'index.html':url.pathname)})
    })
    const record={id:'a',title:'Fictional v. Example',court:'Delhi High Court',number:'W.P.(C) 456/2032',
      date:'2032-02-29',room:'R-7',time:'10:00',revision:1,docs:[],notes:[],drafts:[],research:[],chat:[]}
    const cases=[record,{...record,id:'b',title:'Mehta v. Sample',number:'CS 12/2032',courtFeed:'delhi',room:'3'},
      {...record,id:'x',title:'Archived',archived:true,courtFeed:'delhi'},
      {...record,id:'s',title:'Private title',confidential:true,courtFeed:'delhi'}]
    let text='R - 7, NEW COURTS BLOCK\n4 W.P.(C)-456/2032\n5 CS 12/2032\n6 CS 12/20320'
    const tr=(url,date='29-02-2032')=>`<tr><td headers="view-field-date-table-column">${date}</td><td><a href="${url}">PDF</a></td></tr>`
    const file='/files/2032-02/cause-list/hearings.pdf'
    const html=tr(file)+tr(file)+tr('https://example.test/a.pdf')+tr('/files/2032-02/cause-list/../escape.pdf')+tr(file,'31-02-2032')+tr(file,'28-02-2032')
    let pdfFailure=false,boardFailure=false,stale=false
    await p.exposeFunction('fixture',(cmd,v)=>{
      if(cmd==='account'){
        if(v.action==='status')return {token:'test',email:'test@example.test'}
        if(v.action==='list')return cases
        if(v.action==='save'){
          const c=v.data.record
          const index=cases.findIndex(x=>x.id===c.id)
          if(stale||c.revision!==cases[index].revision)throw Error('Stale revision')
          cases[index]={...c,revision:c.revision+1}
          return
        }
        return []
      }
      if(cmd==='court_feed'){
        calls.push(v)
        if(v.source==='delhi-board'&&boardFailure)throw Error('Board offline')
        return [...Buffer.from(v.source==='delhi-index'?html:JSON.stringify({all_courts:{3:'X',5:'*',58:'A4',59:'<script>'}}))]
      }
      if(cmd==='court_pdf'){calls.push(v);if(pdfFailure)throw Error('Unavailable');return [37,80,68,70,45]}
      if(cmd==='read_pdf')return [text]
      if(cmd==='page_image')return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAwUBAScY42YAAAAASUVORK5CYII='
    })
    await p.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:(cmd,v)=>window.fixture(cmd,v)}}
    })
    const shot=name=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+name+'.png',animations:'disabled'}):null
    const wait=async pattern=>p.locator('[data-results]').getByText(pattern).first().waitFor()
    const submit=()=>p.click('dialog[open] [type=submit]')
    const refresh=async()=>{
      await p.click('[data-refresh]')
      await p.waitForSelector('[data-refresh]:enabled')
    }
    const verify=async()=>{await p.check('dialog[open] [name=verified]');await submit()}
    await p.goto(base+'/?ui=desk#diary')
    await p.click('a[href="#court-updates"]')
    await wait(/Review matches/)
    await p.getByText('Board exhausted').waitFor()
    assert.equal(calls.filter(x=>x.url).length,1)
    assert.equal((await p.locator('[data-results] article').count()),1)
    await p.click('[data-follow]')
    await submit()
    await wait('Fictional v. Example · W.P.(C) 456/2032 · Delhi High Court')
    await p.getByText('Item A4').waitFor()
    await p.waitForSelector('[data-match="0"]')
    assert.equal(cases[0].courtFeed,'delhi')
    assert.equal(cases[0].revision,2)
    assert.equal(await p.locator('[data-match]').count(),2)
    assert.doesNotMatch(await p.innerText('main'),/Private title|Archived/)
    assert.equal(await p.locator('[data-board] script').count(),0)
    await shot('feed')
    await p.click('[data-match="0"]')
    assert.equal(await p.inputValue('dialog [name=itemNumber]'),'4')
    assert.equal(await p.inputValue('dialog [name=room]'),'R7')
    assert.equal(await p.inputValue('dialog [name=date]'),'2032-02-29')
    await submit()
    assert.equal(cases[0].revision,2)
    text=text.replace('4 W.P.','9 W.P.')
    await p.evaluate(async()=>{
      const {refreshLists}=await import('./court-feed.js')
      const cases=await (await import('./store.js')).allCases()
      await refreshLists(()=>cases,()=>{})
    })
    await verify()
    assert.match(await p.innerText('#error'),/changed or expired/)
    await p.click('dialog [data-action=close]')
    await p.click('[data-match="0"]')
    await p.click('dialog [data-page-preview]')
    await p.waitForSelector('[data-source-page] img')
    await p.fill('dialog [name=time]','12:00')
    stale=true
    await verify()
    assert.match(await p.innerText('#error'),/Stale revision/)
    stale=false
    await submit()
    await wait('Reviewed')
    assert.equal(cases[0].itemNumber,'9')
    assert.equal(cases[0].time,'12:00')
    assert.equal(cases[0].courtReceipt.page,1)
    assert(!JSON.stringify(cases[0]).includes('NEW COURTS BLOCK'))
    await p.click('[data-match="0"]')
    text='5 CS 12/2032'
    await p.click('dialog [data-page-preview]')
    await p.getByText(/The source changed/).waitFor()
    await verify()
    assert.match(await p.innerText('#error'),/changed or expired/)
    await p.click('dialog [data-action=close]')
    await refresh()
    await wait(/Previous match missing/)
    assert.equal(cases[0].revision,3)
    pdfFailure=true
    await refresh()
    await wait(/could not be read/)
    assert.equal(cases[0].date,'2032-02-29')
    boardFailure=true
    await p.clock.fastForward(61000)
    await p.getByText(/Board unavailable/).waitFor()
    assert.doesNotMatch(await p.innerText('[data-board]'),/Item A4/)
    const checks=await p.evaluate(async()=>{
      const {indiaDay,findListings,freshBoard,boardRooms}=await import('./court-feed.js')
      const now=Date.parse('2032-02-29T18:29:50Z')
      const m=boardRooms({all_courts:{1:'*',2:'X',52:'B5',60:'8',61:'9',3:'<img>'}})
      const rows=findListings({cnr:'ABCD012345672032'},['COURT NO. 12\n1 ABCD-01-234567-2032','2 ABCD012345672032','3 ABCD0123456720329'],{})
      return [indiaDay(now),indiaDay(now+10000),freshBoard({at:now},now+10000),freshBoard({at:now-90000},now),[...m],rows.map(r=>[r.page,r.room,r.itemNumber])]
    })
    assert.deepEqual(checks,['2032-02-29','2032-03-01',false,false,[['1','*'],['2','X'],['R1','B5'],['R9','8']],[[1,'12','1'],[2,'','2']]])
    assert(calls.every(v=>JSON.stringify(v)===JSON.stringify({url:'https://delhihighcourt.nic.in'+file})||
      ['delhi-index','delhi-board'].includes(v.source)&&Object.keys(v).length===1))
    await p.click('[data-stop="0"]')
    await submit()
    await p.waitForSelector('[data-stop="1"]',{state:'detached'})
    assert.equal(cases[0].courtFeed,'')
    await p.click('[data-paste]')
    await p.fill('dialog [name=text]','COURT NO. 13\n104. W.P.(C) 456/2032 <img src=x>')
    await submit()
    await p.waitForSelector('[data-pasted]')
    assert.equal(await p.locator('[data-import] img').count(),0)
    for(const width of [1034,810,390]){
      await p.setViewportSize({width,height:820})
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1),'overflow '+width)
    }
    await p.click('[data-pasted]')
    await verify()
    assert.equal(cases[0].itemNumber,'104')
    assert.equal(cases[0].room,'13')
    await p.click('.court-updates a[href="#diary"]')
    await p.waitForSelector('.court-diary')
    pdfFailure=false
    text='27 CS 12/2032'
    const count=calls.filter(x=>x.url).length
    await p.clock.fastForward(30*60000)
    await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('Open Court updates'))
    assert.equal(calls.filter(x=>x.url).length,count+1)
    assert.doesNotMatch(await p.innerText('#status'),/Mehta|Private title|12\/2032/)
    assert.equal(cases[1].revision,1)
    const notices=await p.evaluate(async()=>{
      const feed=await import('./court-feed.js')
      const cases=await (await import('./store.js')).allCases()
      const alerts=[]
      await feed.refreshLists(()=>cases,msg=>alerts.push(msg))
      return alerts
    })
    assert.deepEqual(notices,[])
    assert.deepEqual(errors,[])
    console.log('Court feed allowlist, opt-in, shared downloads, exact matches, review races, status expiry, removal, privacy, paste and sizes passed')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
