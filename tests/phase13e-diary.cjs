const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1370,height:900},timezoneId:'Asia/Kolkata'})
    p.setDefaultTimeout(4500)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.clock.setFixedTime(new Date('2028-02-29T10:00:00+05:30'))
    const url='http://127.0.0.1:5184/?ui=desk'
    const mode=m=>p.locator('.diary-modes [data-mode="'+m+'"]').click()
    const snap=name=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+name+'.png'}):null
    const diary=p.locator('.court-diary')
    const field=name=>p.locator('dialog[open] [name="'+name+'"]')
    await p.goto(url+'#diary')
    await diary.waitFor()
    await p.evaluate(async()=>{
      const {save}=await import('./store.js')
      const {newCase}=await import('./model.js')
      for(const [i,title] of ['Arora v. Mehta','Rao v. Sen','Acme','Retired'].entries()){
        const c=newCase({title,id:String(i),court:'Delhi High Court',date:'2028-02-29',time:i===2?'':'11:00'})
        c.archived=i===3
        if(i===0)c.register={
          hearings:[{title:'Service recorded',id:'a',date:'2028-02-28',time:'11:00'},
            {title:'Prior listing',id:'b',date:c.date,time:c.time}],
          tasks:[{title:'File reply',date:'2028-03-01',time:'10:30',category:'Court deadline',id:'t'},
            {title:'Expired task',date:c.date,done:true,id:'old'}]}
        await save(c)
      }
    })
    await p.reload()
    await diary.waitFor()
    assert.equal(await diary.locator('.clash').count(),2)
    assert.doesNotMatch(await diary.innerText(),/Retired|Expired task/)
    await diary.locator('[data-conflicts]').click()
    assert.equal(await diary.locator('a:not(.cause-link)').count(),2)
    assert.equal(await diary.locator('.cause-link').getAttribute('href'),'#cause-list/2028-02-29')
    await diary.locator('[data-conflicts]').click()
    await mode('Month')
    assert.equal(await diary.locator('[data-date]').count(),35)
    assert.match(await diary.innerText(),/Service recorded/)
    await snap('month')
    await diary.locator('[data-step="1"]').click()
    assert.equal(await diary.locator('input').inputValue(),'2028-03-29')
    await diary.locator('[data-step="0"]').click()
    await diary.locator('[data-day="2028-02-28"]').click()
    assert.equal(await diary.getAttribute('data-view'),'Day')
    assert.equal(await diary.locator('.history').count(),1)
    await mode('Agenda')
    assert.match(await diary.innerText(),/File reply/)
    await snap('agenda')
    await diary.locator('select').selectOption('history')
    assert.equal(await diary.locator('.history').count(),2)
    await diary.locator('select').selectOption('all')
    await mode('Month')
    for(const width of [1034,810,390,1370]){
      await p.setViewportSize({width,height:870})
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
        document.querySelector('.court-diary').scrollWidth<=document.querySelector('.court-diary').clientWidth+1),'overflow at '+width)
    }
    await p.click('[data-action=create]')
    await field('date').fill('2028-02-29')
    await field('time').fill('11:00')
    await p.locator('dialog [data-slot]').waitFor()
    await field('time').fill('11:20')
    await p.locator('dialog [data-slot]').waitFor({state:'hidden'})
    await p.keyboard.press('Escape')
    await p.click('[data-action=reminders]')
    assert.equal(await field('zone').inputValue(),'ist')
    await field('quietEnd').fill('22:00')
    await p.click('dialog [type=submit]')
    await p.getByText(/different quiet times/).waitFor()
    await field('quietEnd').fill('06:30')
    await field('lead').fill('45')
    assert.match(await p.innerText('[data-next-alert]'),/10:15 IST/)
    await snap('reminders')
    await p.click('dialog [type=submit]')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    await p.reload()
    await p.click('[data-action=reminders]')
    assert.equal(await field('lead').inputValue(),'45')
    assert.equal(await field('quietEnd').inputValue(),'06:30')
    await field('enabled').uncheck()
    assert(await field('lead').isDisabled())
    await p.click('dialog [type=submit]')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    await p.reload()
    await p.click('[data-action=reminders]')
    assert(!await field('enabled').isChecked())
    await field('enabled').check()
    assert.equal(await field('lead').inputValue(),'45')
    await p.keyboard.press('Escape')
    await p.evaluate(async()=>{
      const {save,allCases}=await import('./store.js')
      const c=(await allCases()).find(c=>c.title==='Rao v. Sen')
      await save({...c,date:'2028-03-01'})
    })
    await p.reload()
    await diary.waitFor()
    for(const view of ['Day','Week','Month','Agenda']){
      await mode(view)
      assert.equal(await diary.locator('.clash').count(),0)
      assert.equal(await diary.locator('.hearing').count(),view==='Day'?2:3)
    }
    await p.goto(url+'&demo=1#diary')
    await p.click('[data-action=reminders]')
    assert.equal(await field('lead').inputValue(),'30')
    assert.deepEqual(errors,[])
    console.log('Day, week, month, agenda, leap day, history, filters, conflicts, moved hearings, sizes and reminder persistence passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
