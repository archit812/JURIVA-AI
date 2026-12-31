// Exercise desktop-only UI flows with an isolated IPC fixture and no outbound network.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const p=await browser.newPage({viewport:{width:960,height:720},reducedMotion:'reduce'})
  const errors=[],calendar=[],drafts=[]
  let confirmed=false,permission=false,charge,second,denyBatch=false
  let c={id:'fiction',title:'Buyer v. Supplier',number:'CS 10/2027',date:'2032-03-10',docs:[],notes:[],drafts:[],research:[],chat:[],
    register:{people:[{id:'party',title:'Fictional buyer',role:'Client',phone:'+91 99999 99999'}]},
    invoices:[{id:'inv',title:'Hearing',paise:150000,paid:false,due:'2032-03-10'}]}
  const base='http://127.0.0.1:5184'
  const click=key=>p.locator('[data-work='+key+']').first().click()
  const field=key=>p.locator('dialog[open] [name='+key+']')
  const submit=()=>p.click('dialog[open] button[type=submit]')
  const save=async()=>{await submit();await p.waitForSelector('dialog[open]',{state:'hidden'})}
  p.setDefaultTimeout(5000)
  try{
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==base){errors.push(url.origin);return route.abort()}
      return route.fulfill({path:path.join('app',url.pathname==='/'?'index.html':url.pathname)})
    })
    await p.exposeFunction('fixture',async(cmd,v)=>{
      if(cmd==='account'){
        if(v.action==='status')return {token:'demo',email:'test@example.test'}
        if(v.action==='list')return second?[c,second]:[c]
        if(v.action==='save'){
          if(denyBatch)throw Error('Stale case')
          if(v.data.linked?.length)second=v.data.linked[0]
          c=v.data.record
          return
        }
        return []
      }
      if(cmd==='sync_calendar'){
        if(!permission||v.cid==='other')throw Error('Permission denied')
        calendar.push(v.events)
      }else if(cmd==='court_pdf')return [37,80,68,70,45]
      else if(cmd==='case_pages')return [{text:'CS 10/2027 Room 2'}]
      else if(cmd==='verify_receipt'){
        charge=v
        if(!confirmed)throw Error('Merchant rejected lookup')
      }else if(cmd==='whatsapp_draft')drafts.push(v)
    })
    await p.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:(cmd,v)=>window.fixture(cmd,v)}}
    })
    await p.goto(base+'/?ui=desk#practice/fiction/court')
    await click('calendar')
    await submit()
    await p.getByText(/Permission denied/).waitFor()
    assert(!c.calendarEnabled)
    permission=true
    await save()
    assert(c.calendarEnabled)
    const original=calendar.at(-1).hearing.start
    assert.equal(original,Date.parse('2032-03-10T09:00+05:30'))
    assert.deepEqual(calendar.at(-1).hearing.alarms,[
      Date.parse('2032-03-09T18:00+05:30'),Date.parse('2032-03-10T08:00+05:30')])
    await click('calendar')
    await field('morning').fill('06:30')
    await field('quietEnd').fill('07:30')
    await save()
    assert.equal(calendar.at(-1).hearing.alarms.at(-1),Date.parse('2032-03-10T07:30+05:30'))
    await click('watch')
    await field('url').fill('https://www.sci.gov.in/example.pdf')
    await submit()
    await p.getByText('CS 10/2027 Room 2').waitFor()
    await save()
    await click('match')
    await field('date').fill('2032-03-20')
    await submit()
    await field('checked').check()
    await save()
    assert.equal(c.date,'2032-03-20')
    assert.notEqual(calendar.at(-1).hearing.start,original)
    assert.equal(calendar.at(-1).hearing.alarms.at(-1),Date.parse('2032-03-20T07:30+05:30'))
    assert.deepEqual(Object.keys(calendar.at(-1)),['hearing'])
    assert(!JSON.stringify(calendar).includes('Buyer'))
    await click('deadline')
    await field('title').fill('Confidential limitation review')
    await field('rule').selectOption('116b')
    await field('start').fill('2032-02-29')
    await field('reviewed').check()
    await save()
    const slot='task-'+c.register.tasks[0].id
    const expectedAlarms=days=>days.map(day=>Date.parse('2032-03-'+day+'T07:30+05:30'))
    assert.deepEqual(calendar.at(-1)[slot].alarms,expectedAlarms([23,27,29]))
    await click('holidays')
    await field('holidays').fill('2032-03-30')
    await field('confirmDates').check()
    await save()
    assert.deepEqual(calendar.at(-1)[slot].alarms,expectedAlarms([24,28,30]))
    assert(!JSON.stringify(calendar).includes('Confidential limitation'))
    await click('calendar')
    await field('mode').selectOption('off')
    await save()
    assert.deepEqual(calendar.at(-1),{})
    await click('order')
    await field('url').fill('https://www.sci.gov.in/mock.pdf')
    await save()
    assert.equal(c.docs[0].sourceUrl,'https://www.sci.gov.in/mock.pdf')
    for(const width of [480,800,1120,1440]){
      await p.setViewportSize({width,height:790})
      for(const tab of ['clients','exchange','court','finance']){
        await p.click('nav a[href$="/'+tab+'"]')
        await p.waitForSelector('nav a[aria-current][href$="/'+tab+'"]')
        const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
        assert(overflow<=1,tab+' overflow '+overflow+' at '+width)
      }
    }
    await click('remind')
    await field('recipient').selectOption('party')
    await field('channel').selectOption('WhatsApp draft')
    assert.equal(drafts.length,0)
    await save()
    assert.equal(drafts[0].number,'919999999999')
    assert.match(c.communications[0].kind,/draft/)
    await click('collect')
    await field('kind').selectOption('Razorpay')
    await field('merchant').fill('fixture-key')
    await field('secret').fill('fixture-secret')
    await field('reference').fill('pay_fixture')
    await submit()
    await p.getByText(/Merchant rejected/).waitFor()
    assert.equal(c.invoices[0].paid,false)
    assert.equal(await field('secret').inputValue(),'')
    confirmed=true
    await field('secret').fill('fixture-secret')
    await save()
    assert.equal(charge.invoice,'inv')
    assert.equal(charge.amount,150000)
    assert.equal(c.invoices[0].paid,true)
    assert(!JSON.stringify(c).includes('fixture-'))
    c={...c,calendarEnabled:true,revision:10,itemNumber:'1'}
    second={...c,id:'other',title:'Another listing',itemNumber:'2'}
    await p.reload()
    await p.waitForSelector('main')
    await p.goto(base+'/?ui=desk#cause-list/'+c.date)
    await p.click('[data-edit]')
    for(const form of await p.locator('.cause-edit').all()){
      await form.locator('select').selectOption('Adjourned')
      await form.locator('[data-offset="7"]').click()
    }
    const before=calendar.length
    await p.click('[data-review]')
    denyBatch=true
    await p.click('[data-review]')
    await p.getByText(/No hearings saved/).waitFor()
    assert.equal(calendar.length,before)
    denyBatch=false
    await p.click('[data-review]')
    await p.getByText(/2 hearings saved.*Calendar sync failed for 1 case/).waitFor()
    assert.equal(calendar.length,before+1)
    assert.equal(c.date,'2032-03-27')
    assert.equal(second.date,c.date)
    assert.deepEqual(calendar.at(-1).hearing.alarms,[Date.parse('2032-03-26T18:00+05:30'),Date.parse('2032-03-27T07:30+05:30')])
    assert.deepEqual(calendar.at(-1)[slot].alarms,expectedAlarms([24,28,30]))
    assert.deepEqual(errors,[])
    console.log('Simulated Calendar permission, rescheduling, court PDF, WhatsApp draft, gateway refusal and reconciliation passed at 4 window widths')
  }catch(e){console.error(errors,p.url(),(await p.innerText('body')).slice(-500));throw e}
  finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
