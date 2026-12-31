const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1360,height:860},timezoneId:'America/New_York'})
    await p.clock.setFixedTime(new Date('2028-02-15T08:00:00Z'))
    p.setDefaultTimeout(5000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    const click=name=>p.getByRole('button',{name,exact:true}).first().click()
    const el=name=>p.locator('dialog[open] [name="'+name+'"]')
    const save=async()=>{
      await p.click('dialog[open] [type=submit]')
      await p.waitForSelector('dialog[open]',{state:'hidden'})
    }
    const task=()=>p.evaluate(async()=>(await (await import('/store.js')).allCases())[0].register.tasks[0])
    const shot=name=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+name+'.png'}):null
    const url='http://127.0.0.1:5184/?ui=desk#'
    await p.goto(url+'cases')
    await p.waitForSelector('main')
    const checks=await p.evaluate(async()=>{
      const {newCase}=await import('/model.js')
      const {save}=await import('/store.js')
      const {calculate,rules}=await import('/limitation.js')
      const {revision}=await import('/deadline.js')
      const {dueReminders}=await import('/reminders.js')
      const {eventTimes,defaults}=await import('/reminder-time.js')
      const {calendarEvents}=await import('/practice-court.js')
      const c={...newCase({title:'Fictional appeal'}),id:'lim'}
      await save(c)
      let checks=0
      function check(ok,label){if(!ok)throw Error(label);checks++}
      const calc=(start,days,options={})=>calculate({start,days,...options}).result
      function invalid(fn){
        try{fn()}catch{checks++;return}
        throw Error('Invalid input accepted')
      }
      for(const r of rules){
        const expected=r.id==='116a'?'2028-05-29':'2028-03-30'
        check(calc('2028-02-29',r.days,{rule:r.id})===expected,r.label)
        invalid(()=>calc('2028-02-29',r.days,{rule:r.id,first:'include'}))
        invalid(()=>calc('2028-02-29',1,{rule:r.id}))
      }
      for(let year=2000;year<2400;year++){
        const leap=year%4===0&&(year%100!==0||year%400===0)
        const feb=year+'-02-'+(leap?'29':'28')
        check(calc(year+'-01-31',1,{unit:'months'})===feb,'month end')
        check(calc(feb,1)===year+'-03-01','leap day')
        check(calc(year+'-12-31',1)===(year+1)+'-01-01','year end')
      }
      check(calc('2028-02-29',1,{unit:'years'})==='2029-02-28','anniversary')
      check(calc('2027-03-05',1,{weekends:true,roll:true,openings:'2027-03-06'})==='2027-03-06','working Saturday')
      check(calc('2027-03-05',2,{unit:'working',weekends:true,holidays:'2027-03-08'})==='2027-03-10','working count')
      check(calc('2027-03-05',2,{unit:'working',weekends:true,copyFrom:'2027-03-05',copyTo:'2027-03-08'})==='2027-03-10','working exclusion')
      check(calc('2027-03-05',2,{copyFrom:'2027-03-05',copyTo:'2027-03-06'})==='2027-03-08','trigger overlap')
      check(calc('2027-03-05',2,{first:'include',copyFrom:'2027-03-05',copyTo:'2027-03-06'})==='2027-03-08','included trigger')
      for(const options of [{unit:'unknown'},{rule:'ghost'},{copyFrom:'2028-01-02'},{copyFrom:'2028-01-04',copyTo:'2028-01-08'},
        {copyFrom:'2028-01-03',copyTo:'2028-01-02'},{holidays:'2027-02-29'},{holidays:'2028-01-02',openings:'2028-01-02'}])
        invalid(()=>calc('2028-01-01',2,options))
      invalid(()=>calc('9999-12-31',1))
      const t={id:'one',category:'Limitation date',title:'Verify',date:'2028-03-10',limitation:{alerts:true}}
      const timing={...defaults,enabled:true,outcomes:true}
      const record={...c,calendarEnabled:true,calendarTiming:timing,register:{tasks:[t]}}
      const ms=day=>Date.parse('2028-03-'+day+'T08:00+05:30')
      const alarms=eventTimes(t,timing).alarms
      check(alarms.join()===['03','07','09'].map(ms).join(),'staged reminders')
      check(calendarEvents(record)['task-one'].alarms.join()===alarms.join(),'calendar stages')
      check(!dueReminders([record],timing,ms('03')-1).length,'too soon')
      const messages=alarms.map(now=>dueReminders([record],timing,now)[0])
      check(new Set(messages.map(r=>r.id)).size===3,'distinct stages')
      check(messages[0].text.includes('2028-03-10')&&!messages[0].text.includes('Tomorrow'),'date wording')
      check(!dueReminders([record],timing,ms('03')+14*3600000).length,'quiet')
      check(!dueReminders([record],{...timing,enabled:false},ms('07')).length,'paused')
      check(eventTimes(t,{...timing,morning:'06:00'}).alarms[0]===ms('03')-3600000,'quiet deferral')
      t.done=true
      check(!Object.keys(calendarEvents(record)).length&&!dueReminders([record],timing,ms('07')).length,'completed')
      check(!revision(record,t.date,'').changed.length,'completed exclusions')
      return checks
    })
    await p.reload()
    await p.goto(url+'diary')
    await click('Calculate deadline')
    await el('title').fill('Review order')
    await el('start').fill('2028-02-29')
    await el('rule').selectOption('124')
    assert.equal(await el('days').inputValue(),'30')
    assert(await el('days').evaluate(e=>e.readOnly))
    await p.click('dialog summary')
    await el('copyFrom').fill('2028-03-02')
    assert(await el('reviewed').isDisabled())
    await el('copyTo').fill('2028-03-03')
    assert.match(await p.innerText('.deadline-preview'),/2028-04-01/)
    await el('reviewed').check()
    await el('weekends').check()
    assert(!await el('reviewed').isChecked())
    assert.match(await p.innerText('.deadline-preview'),/Proposed date · 2028-04-03/)
    await el('reviewed').check()
    await shot('calculation')
    await save()
    const first=await task()
    assert.equal(first.date,'2028-04-03')
    assert(first.limitation.alerts)
    await p.goto(url+'practice/lim/court')
    await click('Court holidays')
    await el('holidays').fill('2028-04-03')
    await el('confirmDates').check()
    await el('holidays').fill('2028-04-03, 2028-04-04')
    assert(!await el('confirmDates').isChecked())
    assert.match(await p.innerText('.deadline-preview'),/2028-04-03 → 2028-04-05/)
    await p.click('dialog[open] [type=submit]')
    assert.equal((await task()).date,first.date)
    await el('confirmDates').check()
    await shot('revised')
    await save()
    await p.reload()
    const updated=await task()
    assert.equal(updated.id,first.id)
    assert.match(updated.dateHistory,/2028-04-05/)
    assert.equal(updated.date,'2028-04-05')
    await click('Court holidays')
    await el('openings').fill('2028-04-01')
    await el('confirmDates').check()
    await save()
    assert.equal((await task()).date,'2028-04-01')
    await p.goto(url+'case/lim/file/tasks')
    await click('Edit task')
    assert(await el('date').isDisabled())
    await click('Cancel')
    await click('Recalculate deadline')
    assert.equal(await el('copyFrom').inputValue(),'2028-03-02')
    await el('alerts').uncheck()
    await el('reviewed').check()
    await save()
    assert.equal((await task()).limitation.alerts,false)
    assert.deepEqual(errors,[])
    console.log(checks+' rule, date and alarm checks plus UI confirmation, rescheduling, special openings, edit protection and persistence passed')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
