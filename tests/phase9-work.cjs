// Isolated desktop UI with synthetic records, microphone and provider responses.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {createHash}=require('node:crypto')
const hash=s=>createHash('sha256').update(s).digest('hex')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const p=await browser.newPage({viewport:{width:1120,height:800},reducedMotion:'reduce'})
  const base='http://127.0.0.1:5184',errors=[],sent=[],links={}
  let c={id:'fiction',title:'Buyer v. Supplier',number:'CS 10',notes:[],docs:[],drafts:[{id:'a',title:'Sample draft',text:'Original'}],research:[],chat:[],invoices:[]}
  let failed=false,segments=0,wordBytes
  const button=name=>p.getByRole('button',{name,exact:true}).click()
  const use=service=>p.selectOption('[data-service]',service)
  const form=op=>p.locator('form[data-op='+op+']')
  const go=async op=>{await form(op).locator('input[type=checkbox]').check();await form(op).locator('button').click()}
  p.setDefaultTimeout(6000)
  try{
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin!==base){errors.push(u.origin);return route.abort()}
      return route.fulfill({path:path.join('app',u.pathname==='/'?'index.html':u.pathname)})
    })
    await p.exposeFunction('fixture',async(cmd,v)=>{
      const d=v?.data
      if(cmd==='account'){
        if(v.action==='status')return {token:'fictional',email:'test@example.test'}
        if(v.action==='list')return [c]
        if(v.action==='save'){
          if(failed)throw Error('Simulated interruption')
          c=d.record
          return
        }
        if(v.action==='connections'){
          if(d.op==='list')return links
          if(d.op==='connect'&&d.confirmed){links[d.service]={label:d.label,id:'instance',files:[]};return}
          if(d.op==='disconnect'&&d.confirmed){delete links[d.service];return}
          throw Error('Unknown connection request')
        }
        return []
      }
      if(cmd==='voice_capture'){
        if(v.op==='start')segments++
        if(v.op==='finish'||segments===1&&v.op==='poll')return {phase:'done',text:segments===1?'We agreed to settle.':'Please prepare a statement.'}
        return {phase:'listening',text:''}
      }
      if(cmd==='save_copy'){wordBytes=v;return true}
      if(cmd==='provider_action'){
        assert(d.confirmed&&d.connection==='instance'&&!d.accessToken)
        if(d.op==='identity'){
          assert(!d.text)
          return {account:'test@example.test',checked:Date.now()/1000}
        }
        sent.push(d)
        if(failed)throw Error('Access refused')
        if(d.op==='download')return {text:'Cloud edit',hash:hash('Cloud edit')}
        return {id:'remote',join:d.op==='schedule'?'https://example.test/join':''}
      }
    })
    await p.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:(cmd,v)=>window.fixture(cmd,cmd==='save_copy'?Array.from(v):v)}}
    })
    await p.goto(base+'/?ui=desk#voice/fiction')
    await button('Meeting')
    assert(await p.isDisabled('[data-listen]'))
    assert(await p.isDisabled('[data-review]'))
    await p.check('[data-consent]')
    await button('Start listening')
    await p.waitForTimeout(800)
    await button('Stop listening')
    await p.waitForSelector('.meeting-items input')
    assert.equal(segments,2)
    assert.match(await p.inputValue('[name=summary]'),/agreed.*\nPlease/)
    assert(!await p.isChecked('.meeting-items input[type=checkbox]'))
    await p.uncheck('[data-consent]')
    assert.equal(await p.locator('.meeting-items').count(),0)
    await p.check('[data-consent]')
    await button('Review meeting')
    await p.fill('[name=summary]','Reviewed outcome')
    await p.check('.meeting-items input[type=checkbox]')
    await button('Add task')
    await p.locator('[aria-label="Task title"]').last().fill('Please prepare a statement.')
    await button('Save reviewed meeting')
    assert.match(await p.innerText('.voice-status'),/unique/)
    await p.locator('[aria-label="Task title"]').last().fill('Check dates')
    failed=true
    await button('Save reviewed meeting')
    await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('interruption'))
    assert(!c.notes.length)
    failed=false
    await p.screenshot({path:path.join(process.env.SHOTS,'meeting.png')})
    await button('Save reviewed meeting')
    await p.waitForURL('**#case/fiction/file/tasks')
    assert.equal(c.register.tasks.length,2)
    assert.equal(c.notes.length,1)
    assert.doesNotMatch(c.notes[0].text,/settle/)
    await p.click('a[href="#connections/fiction"]')
    await p.waitForSelector('[data-op=word]')
    await p.selectOption('[data-draft]','a')
    await button('Save Word document')
    await p.waitForFunction(()=>document.querySelector('.team-page [role=status]').textContent.includes('Word copy saved'))
    assert.deepEqual(wordBytes.slice(0,2),[80,75])
    for(const [service,op] of Object.entries({gmail:'draft',outlook:'draft',calendar:'schedule',teams:'schedule',zoom:'schedule',whatsapp:'send',onedrive:'upload',drive:'upload'})){
      await use(service)
      await form('connect').locator('[name=label]').fill(service+' label')
      await form('connect').locator('[name=accessToken]').fill('never-send-access-token')
      if(service==='whatsapp')await p.fill('[name=phone]','100000000000')
      await go('connect')
      await form(op).waitFor()
      await p.click('[data-settings] summary')
      await go('identity')
      await p.waitForFunction(()=>document.querySelector('.team-page [role=status]').textContent.includes('Provider account'))
      assert.match(await form(op).innerText(),/test@example.test/)
      if(op!=='schedule')await p.selectOption('[data-draft]','a')
      if(op==='schedule')await p.fill('[name=start]','2030-01-01T09:30')
      if(op==='draft'||op==='schedule')await p.fill('[name=title]','Client follow-up')
      if(op==='send'||op==='draft')await p.fill('[name=to]',op==='draft'?'fiction@example.test':'910000000000')
      const count=sent.length
      await form(op).locator('button').click()
      assert.equal(sent.length,count)
      if(service==='gmail'){
        failed=true
        await go(op)
        await p.waitForFunction(()=>document.querySelector('.team-page [role=status]').textContent.includes('Access refused'))
        failed=false
        assert(!await form(op).locator('input[type=checkbox]').isChecked())
      }
      await go(op)
      await p.waitForFunction(()=>document.querySelector('.team-page [role=status]').textContent.includes('remote'))
      assert.equal(sent.at(-1).service,service)
      assert.equal(sent.at(-1).op,op)
      if(op==='schedule')assert.equal(sent.at(-1).text,undefined)
      else assert.equal(sent.at(-1).text,'Original')
      if(service==='drive'){
        await p.fill('[data-body]','Local edit')
        await p.fill('[name=file]','remote')
        await go('download')
        await form('import').waitFor()
        assert.match(await p.innerText('[data-receipt]'),/Conflict/)
        assert.equal(c.drafts.length,1)
        await p.fill('[data-receipt] textarea','Reconciled text')
        await p.screenshot({path:path.join(process.env.SHOTS,'versions.png')})
        await go('import')
        await p.waitForURL('**#case/fiction/drafts')
        assert.equal(c.drafts[0].text,'Reconciled text')
        assert.equal(c.drafts[1].text,'Original')
        await p.click('a[href="#connections/fiction"]')
        await p.waitForSelector('[data-op=word]')
        await use(service)
      }
      await p.click('[data-settings] summary')
      await go('disconnect')
      await form('connect').waitFor()
      assert(!links[service])
    }
    await p.setViewportSize({width:680,height:720})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
    console.log('Meeting consent, segment rollover, reviewed actions, failed save recovery, Word, eight provider UIs, rejection, conflicts and disconnection passed')
  }catch(e){
    console.error(errors,await p.innerText('main').catch(()=>''));throw e
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
