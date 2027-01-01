// Local-only review and delivery simulation. No external accounts.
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
    record.register={people:[{id:'client',title:'Sample client',role:'Client'},
      {id:'opponent',title:'Other side',role:'Opponent'},{id:'second',role:'Represented party',title:'Second client'}]}
    await p.clock.install({time:new Date('2032-02-28T14:00:00+05:30')})
    const view={body:'Hearing reminder\n2032-02-29 · 10:00 IST\nDelhi High Court',subject:'Hearing reminder',upcoming:true,
      email:{to:'sample@example.test',from:'lawyer@example.test',request:'e'},
      whatsapp:{to:'12025550111',from:'Demo business',request:'w',connection:'c'}}
    let release
    await p.exposeFunction('fixture',async(cmd,v)=>{
      if(cmd==='account'){
        if(v.action==='status')return {token:'test',email:'test@example.test'}
        if(v.action==='list')return cases
        if(v.action==='reminder_review'){
          if(v.data.pid==='second'){
            await new Promise(resolve=>{release=resolve})
            return {...view,body:'Do not display a stale response'}
          }
          return view
        }
        return []
      }
      if(cmd==='hearing_mail'){
        const d=v.data
        calls.push(d)
        if(d.action==='check')return {status:view.email.status='delivered'}
        const row=view[d.channel]
        row.created=Date.now()/1000
        row.same=true
        if(d.channel==='whatsapp')return {status:row.status='rejected'}
        if(!d.retry){
          row.status='unconfirmed'
          row.retry=true
          row.pending=true
          throw Error('Lost response')
        }
        row.retry=false
        row.check=true
        return {status:row.status='accepted'}
      }
    })
    await p.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:(cmd,v)=>window.fixture(cmd,v)}}
    })
    const check=name=>p.check('dialog[open] [name='+name+']')
    const send=()=>p.click('dialog[open] [type=submit]')
    const select=id=>p.selectOption('[data-recipient]',id)
    const shot=name=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+name+'.png',animations:'disabled'}):null
    await p.goto(base+'/?ui=desk#diary')
    await p.click('[href="#client-reminders"]')
    const hearing=p.locator('.client-reminders [data-hearing]')
    assert.doesNotMatch(await hearing.textContent(),/Private title|Archived/)
    await p.check('[data-private]')
    assert.match(await hearing.textContent(),/Private title/)
    await p.uncheck('[data-private]')
    await hearing.selectOption('a')
    assert.doesNotMatch(await p.locator('[data-recipient]').textContent(),/Other side/)
    await select('second')
    await select('client')
    await p.waitForSelector('[data-review=email]')
    release()
    assert.equal(await p.locator('[data-notice] .notice-message').textContent(),view.body)
    await shot('review')
    await p.click('[data-review=email]')
    await p.keyboard.press('Escape')
    await p.click('[data-review=whatsapp]')
    await check('confirmed')
    await send()
    assert.equal(calls.length,0)
    await check('consent')
    await send()
    await p.waitForSelector('[data-result=whatsapp]')
    assert(calls[0].consent&&calls[0].confirmed)
    assert.equal(calls[0].to,'12025550111')
    assert.equal(calls[0].body,view.body)
    await p.click('[data-review=email]')
    await check('confirmed')
    await send()
    assert.equal(calls.length,1)
    await check('fallback')
    await send()
    await p.waitForSelector('[data-reload]')
    assert.equal(await p.locator('[data-review]').count(),0)
    view.email.pending=false
    await p.click('[data-reload]')
    await p.getByText('Review retry').waitFor()
    await p.click('[data-review=email]')
    await check('fallback')
    await check('confirmed')
    await send()
    await p.waitForSelector('[data-refresh]')
    assert.equal(calls[1].request,calls[2].request)
    assert.equal(calls[1].previous,'rejected')
    assert(calls[2].retry)
    await p.click('[data-refresh]')
    await p.locator('[data-result=email]').getByText(/Delivered to mail server/).waitFor()
    assert.equal(await p.locator('[data-review]').count(),0)
    await p.setViewportSize({width:845,height:690})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await shot('receipt')
    await p.check('[data-private]')
    assert.equal(await p.locator('[data-notice]').textContent(),'')
    assert.deepEqual(errors,[])
    console.log('Client reminder review, privacy, consent, fallback, retry and receipt passed')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
