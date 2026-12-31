// No provider credentials or real calendar traffic. The native suite separately
// tests provider HTTP, encryption, revision checks and atomic case updates.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const p=await browser.newPage({viewport:{width:1320,height:850},timezoneId:'America/Los_Angeles'})
  try{
    p.setDefaultTimeout(4500)
    const base='http://127.0.0.1:5184',errors=[],calls=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==base){errors.push(url.origin);return route.abort()}
      return route.fulfill({path:path.join('app',url.pathname==='/'?'index.html':url.pathname)})
    })
    const record={id:'a',title:'Fictional v. Example',court:'Delhi High Court',number:'W.P.(C) 456/2032',
      date:'2032-02-29',room:'R-7',time:'10:00',revision:1,docs:[],notes:[],drafts:[],research:[],chat:[]}
    const cases=[record,{...record,id:'x',title:'Archived',archived:true},
      {...record,id:'s',title:'Private title',confidential:true}]
    record.register={tasks:[{id:'a',title:'Limitation',date:'2032-04-01',limitation:{}},
      {id:'b',title:'Completed',date:'2032-04-02',done:true}]}
    const accounts={calendar:{id:'g',account:'demo@example.test',files:[]},
      outlookCalendar:{id:'m',account:'second@example.test',files:[]}}
    const links={calendar:[],outlookCalendar:[]}
    let remote='2032-03-01T12:30',failed=false,hold=false,resume
    await p.exposeFunction('fixture',async(cmd,v)=>{
      const d=v.data
      if(cmd==='account'){
        if(v.action==='status')return {token:'test',email:'test@example.test'}
        if(v.action==='list')return cases
        if(v.action==='connections'){
          if(d.op==='list')return accounts
          assert.equal(d.connection,accounts[d.service].id)
          if(d.op==='diary_links')return {verified:true,rows:links[d.service]}
          if(d.op==='diary_unlink'){
            assert.equal(d.confirmed,true)
            links[d.service]=links[d.service].filter(x=>x.key!==d.cid+'/'+d.slot)
          }
        }
        return []
      }
      if(cmd==='provider_action'){
        assert.equal(d.confirmed,true)
        assert.equal(d.connection,accounts[d.service].id)
        const rows=links[d.service],key=d.cid+'/'+d.slot
        const link=rows.find(x=>x.key===key)
        calls.push(d.op)
        if(hold)await new Promise(resolve=>{resume=resolve})
        if(failed)throw Error('Calendar refused')
        if(d.op==='renew'){
          assert.equal(d.accessToken,'local-test-token')
          return {account:accounts[d.service].account,checked:1950000000}
        }
        if(d.op==='diary_create')rows.push({key,version:'v1',base:d.at})
        else if(d.op==='diary_read')return remote?{at:remote,etag:'tag'}:{missing:true}
        else if(d.op==='diary_retry')link.pending=false
        else {
          assert.equal(d.remote,remote)
          assert.equal(d.etag,'tag')
          assert.equal(d.version,link.version)
          if(d.op==='diary_push')link.base=remote=d.at
          else if(d.op==='diary_pull'){
            link.base=remote
            if(d.at!==remote){
              ;[record.date,record.time]=remote.split('T')
              record.revision++
              return {pulled:true}
            }
          }else throw Error('Unexpected operation')
        }
        return {}
      }
    })
    await p.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:(cmd,v)=>window.fixture(cmd,v)}}
    })
    const rows=p.locator('[data-sync-rows]'),hearing=rows.locator('section').filter({hasText:'Hearing'})
    const shot=name=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+name+'.png',animations:'disabled'}):null
    const act=async (op,parent=hearing)=>{
      await parent.locator('[data-op='+op+']').click()
      await p.check('dialog[open] [name=confirmed]')
      await p.click('dialog[open] [type=submit]')
      await p.waitForSelector('dialog[open]',{state:'hidden'})
      await p.waitForSelector('[data-list]:not([inert])')
    }
    await p.goto(base+'/?ui=desk#diary')
    await p.click('[href="#calendar-sync"]')
    await hearing.waitFor()
    assert.doesNotMatch(await rows.innerText(),/Private title|Archived|Completed/)
    await p.check('[data-private]')
    assert.match(await rows.innerText(),/Private title/)
    await p.uncheck('[data-private]')
    await hearing.locator('[data-op=create]').click()
    await p.keyboard.press('Escape')
    assert.deepEqual(calls,[])
    await act('create')
    await act('read')
    assert.match(await hearing.innerText(),/Calendar changed/)
    record.time='11:15'
    record.revision++
    await p.reload()
    await act('read')
    assert.match(await hearing.innerText(),/Conflict · both changed/)
    await shot('conflict')
    await act('pull')
    assert.equal(record.time,'12:30')
    await act('read')
    assert.match(await hearing.innerText(),/In sync/)
    remote='2032-03-02'
    await act('read')
    await act('push')
    assert.equal(remote,'2032-03-01T12:30')
    record.time='13:15'
    remote='2032-03-01T13:15'
    await p.reload()
    await act('read')
    await act('agree')
    assert.equal(calls.at(-1),'diary_pull')
    failed=true
    await act('read')
    assert.match(await hearing.innerText(),/refused/)
    failed=false
    remote=null
    await act('read')
    assert.match(await hearing.innerText(),/Missing or cancelled/)
    assert.equal(await hearing.locator('[data-op=pull]').count(),0)
    await act('unlink')
    assert.equal(links.calendar.length,0)
    links.outlookCalendar.push({key:'a/hearing',version:'v1',base:'2032-03-01T13:15',pending:true})
    await p.click('[href="#calendar-sync/outlookCalendar"]')
    await act('retry')
    const limit=rows.locator('section').filter({hasText:'Limitation'})
    await act('create',limit)
    remote='2032-04-03'
    await act('read',limit)
    assert.equal(await limit.locator('[data-op=pull]').count(),0)
    assert.equal(await limit.locator('[data-op=push]').count(),1)
    const batch=async()=>{
      await p.click('[data-check]')
      await p.check('dialog[open] [name=confirmed]')
      await p.click('dialog[open] [type=submit]')
    }
    let before=calls.length
    failed=true
    await batch()
    await p.getByText('Stopped after 0 of 2',{exact:false}).waitFor()
    assert.equal(calls.length,before+1)
    failed=false
    hold=true
    await batch()
    await p.click('[data-halt]')
    assert.equal(typeof resume,'function')
    hold=false
    resume()
    await p.getByText('Stopped after 1 of 2',{exact:false}).waitFor()
    assert.equal(calls.length,before+2)
    await batch()
    await p.getByText('Comparison complete.',{exact:false}).waitFor()
    assert.equal(calls.length,before+4)
    await p.setViewportSize({width:850,height:710})
    await shot('compact')
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await p.click('[href="#connections//outlookCalendar"]')
    await p.waitForSelector('form[data-op=renew]',{state:'attached'})
    assert.equal(await p.inputValue('[data-service]'),'outlookCalendar')
    await p.click('[data-settings] summary')
    const renew=p.locator('form[data-op=renew]')
    await renew.locator('[name=accessToken]').fill('local-test-token')
    await renew.locator('[name=confirmed]').check()
    await renew.locator('button').click()
    await p.getByText('Provider account · second@example.test').waitFor()
    assert.equal(await renew.locator('[name=accessToken]').inputValue(),'')
    assert.deepEqual(errors,[])
    console.log('Calendar review, conflicts, access failures, recovery, privacy and both connectors passed')
  }catch(e){console.error(await p.locator('body').innerText().catch(()=>''));throw e}
  finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
