const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const page=await browser.newPage({viewport:{width:1300,height:840}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6500)
  try{
    await page.goto('http://127.0.0.1:5184/?demo=1&ui=desk#cases')
    await page.getByRole('link',{name:'Plans & usage'}).click()
    const prices=()=>page.locator('.plan-options strong').allTextContents()
    await page.waitForSelector('.plan-options')
    assert.deepEqual(await prices(),['₹299','₹799','₹1,499'])
    assert.match(await page.innerText('[data-activity]'),/Sign in/)
    await page.click('[data-cycle=year]')
    assert.deepEqual(await prices(),['₹2,990','₹7,990','₹14,990'])
    assert.equal(await page.locator('[data-cycle=year]').getAttribute('aria-pressed'),'true')
    await page.click('[data-cycle=month]')
    assert.equal(await page.locator('.plan-options button,.plan-options a').count(),0)
    await page.evaluate(async()=>{
      const {mountPlans}=await import('./plans.js')
      let read=0
      const first={month:'2027-01',chat:8,plan:3,write:2,digest:1,reported:12,tokens:12540,live:2}
      mountPlans(document.querySelector('[data-plans]'),async()=>{
        if(!read++)throw Error('private failure')
        return {incomplete:read>2,months:[first,{...first,month:'2026-12',chat:0,plan:0,write:0,digest:0,reported:0,tokens:0,live:0}]}
      })
    })
    assert.doesNotMatch(await page.innerText('[data-activity]'),/private failure/)
    await page.getByRole('button',{name:'Retry'}).click()
    assert.equal(await page.innerText('[data-total]'),'14')
    assert.equal(await page.innerText('[data-tokens]'),'12,540')
    assert.match(await page.innerText('[data-activity]'),/12 of 14/)
    await page.selectOption('[aria-label="Activity month"]','1')
    assert.equal(await page.innerText('[data-total]'),'0')
    assert.equal(await page.innerText('[data-tokens]'),'—')
    await page.click('[data-reload]')
    await page.getByText(/Totals may be incomplete/).waitFor()
    await page.getByText('Request breakdown').click()
    assert.equal(await page.innerText('[data-live]'),'2')
    await page.evaluate(async()=>{
      const {mountAccess}=await import('./access.js')
      const site='https://firm.test',configured=true
      const plan={active:true,tier:'firm',remaining:42,limit:100,reset:1820000000,enabled:true,costs:{chat:2,plan:2,write:4,digest:3}}
      window.installs=[]
      mountAccess(document.querySelector('[data-plans]'),async(cmd,args)=>{
        if(cmd==='release_update'){
          if(args.install){installs.push(args.install);throw Error('Simulated signature failure')}
          return {configured,version:'0.8.0',available:'0.8.1'}
        }
        if(args.op==='link'&&args.data.code!=='x'.repeat(43))throw Error()
        return {site,configured,expired:args.op==='status',plan:args.op==='link'?plan:null}
      },()=>!!window.allowed)
    })
    await page.getByText(/Link expired/).waitFor()
    await page.fill('[name=code]','y'.repeat(43))
    await page.click('[data-access] form button')
    await page.getByText(/Could not verify access/).waitFor()
    await page.fill('[name=code]','x'.repeat(43))
    await page.click('[data-access] form button')
    await page.getByText(/42 of 100/).waitFor()
    await page.getByText('Install and restart').click()
    assert.deepEqual(await page.evaluate(()=>installs),[])
    await page.evaluate(()=>window.allowed=true)
    await page.getByText('Install and restart').click()
    await page.getByText(/Update failed/).waitFor()
    assert.deepEqual(await page.evaluate(()=>installs),['0.8.1'])
    await page.getByText('Check again').click()
    await page.getByText('Install and restart').waitFor()
    await page.click('[data-disconnect]')
    await page.locator('[name=code]').waitFor()
    for(const width of [1300,1000,800,420]){
      await page.setViewportSize({width,height:840})
      await page.waitForTimeout(400)
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'plans-'+width+'.png'),fullPage:true})
      assert(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.plan-page,.plan-options article')].every(n=>n.scrollWidth<=n.clientWidth+1)),'Overflow at '+width)
    }
    for(const ui of ['classic','desk&design=1']){
      await page.goto('http://127.0.0.1:5184/?ui='+ui+'#plans')
      await page.waitForSelector('.plan-options')
      assert.equal(await page.locator('aside a[href="#plans"]').count(),1)
    }
    assert.deepEqual(errors,[])
    console.log('Plan navigation, reference prices, periods, account states, usage coverage, recovery and narrow layouts passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
