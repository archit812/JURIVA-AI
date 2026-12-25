// UI-only test. tests/native-smoke.js exercises the actual desktop bridge and QR.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH ? {} : {channel:'chrome'})
  try {
    const page=await browser.newPage({viewport:{width:1320,height:860},reducedMotion:'reduce'})
    page.setDefaultTimeout(8000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const site='http://127.0.0.1:5184'
    await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==site||route.request().method()!=='GET'){
        errors.push(url.origin)
        return route.abort()
      }
      return route.fulfill({path:path.join('app',url.pathname==='/'?'index.html':url.pathname)})
    })
    let registered=false, active=false, pending=false, actions=[]
    await page.exposeFunction('mockAccount',async ({action,data})=>{
      actions.push(action)
      switch(action){
        case 'status':return active?{email:'demo@example.test',token:'test'}:{registered,verificationPending:pending}
        case 'cancel':pending=false;return null
        case 'signup':case 'recover':
          if(action==='recover')assert.equal(data.recovery,'example backup')
          pending=true
          return {expiresAt:Date.now()+600000,manual:'TEST',qr:'',recovery:'x'.repeat(43)}
        case 'signin':pending=true;return {expiresAt:Date.now()+300000}
        case 'verify':
          assert(pending)
          if(data.code!=='123456')throw Error('Incorrect code')
          registered=active=true
          return {ok:true}
        case 'auto_backup':return null
        case 'legacy_authorize':case 'legacy_end':return null
        case 'legacy':
          assert(actions.includes('legacy_authorize'))
          assert.equal(data.record.id,'previous')
          assert.equal(data.additions[0].body,'Ynl0ZXM=')
          return true
        case 'working_list':return []
        case 'backup_status':return {items:[{id:'fixture',at:1800000000}],events:[{event:'Signed in',at:1800000000}]}
        case 'change_password':
          assert(active && data.token==='test')
          assert.equal(data.next,'  another test password ')
          return null
        case 'logout':active=false;return null
        case 'trash_list':case 'list':case 'touch':assert(active && data.token==='test');return []
        default:throw Error('Unexpected action')
      }
    })
    await page.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:async (name,payload)=>{
        if(name==='account')return window.mockAccount(payload)
        if(name==='transfer' && payload.action==='backup' && payload.password==='fictional backup')return {cases:2,files:3}
      }}}
    })
    const submit=()=>page.click('form .primary')
    const email=async()=>{
      await page.fill('#email','Demo@example.test')
      await submit()
    }
    const finish=async()=>{
      await page.fill('#code','123456')
      await submit()
      await page.waitForSelector('[data-action=sign-out]')
      if(!actions.includes('change_password')){
        await page.click('#security-link')
        await page.waitForSelector('[data-manage=check_local]')
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/settings.png',fullPage:true})
        await page.click('[data-manage=backup]')
        await page.fill('dialog [name=password]','fictional backup')
        await page.fill('dialog [name=confirm]','wrong')
        await page.click('dialog button[type=submit]')
        await page.waitForSelector('dialog #error:not(:empty)')
        await page.fill('dialog [name=confirm]','fictional backup')
        await page.click('dialog button[type=submit]')
        await page.waitForSelector('dialog',{state:'hidden'})
        assert.match(await page.textContent('#transfer-status'),/Saved and verified/)
        await page.evaluate(()=>new Promise((resolve,reject)=>{
          const open=indexedDB.open('juriva-ai.workspace',1)
          open.onupgradeneeded=()=>{
            open.result.createObjectStore('cases',{keyPath:'id'})
            open.result.createObjectStore('files')
          }
          open.onsuccess=()=>{
            const tx=open.result.transaction(['cases','files'],'readwrite')
            tx.objectStore('cases').put({id:'previous',docs:[{id:'file'}]})
            tx.objectStore('files').put({bytes:new TextEncoder().encode('bytes').buffer},['previous','file'])
            tx.oncomplete=()=>{open.result.close();resolve()}
            tx.onabort=reject
          }
        }))
        assert(!actions.includes('legacy_authorize'))
        await page.click('[data-manage=legacy]')
        await page.click('dialog button[type=submit]')
        await page.waitForSelector('dialog',{state:'hidden'})
        await page.waitForFunction(()=>document.querySelector('#transfer-status').textContent.includes('Imported 1'))
        assert(actions.includes('legacy_end'))
        await page.click('[data-manage=delete]')
        await page.click('dialog [data-action=close]')
        assert(!actions.includes('delete_account'))
        await page.click('[data-action=change-password]')
        await page.fill('[name=password]','example passphrase')
        await page.fill('[name=next]','  another test password ')
        await page.fill('[name=confirm]','  another test password ')
        await page.fill('[name=code]','111111')
        await page.click('dialog button[type=submit]')
        await page.waitForSelector('dialog',{state:'hidden'})
        assert(actions.includes('change_password'))
      }
      await page.click('.desk-side [data-action=sign-out]')
      await page.waitForSelector('#email')
      assert(!active)
    }
    await page.goto(site+'/#cases')
    await page.waitForSelector('#email')
    assert(!actions.includes('list'))
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/signup.png'})
    await email()
    await page.fill('#password','example passphrase')
    await page.fill('#confirm','wrong')
    await submit()
    assert(!actions.includes('signup'))
    await page.fill('#confirm','example passphrase')
    await submit()
    await page.waitForSelector('#backupKey')
    await submit()
    assert.equal(await page.locator('#code').count(),0)
    await page.check('.confirm input')
    await submit()
    await page.fill('#code','999999')
    await submit()
    await page.waitForSelector('#validation:not(:empty)')
    await finish()
    await page.setViewportSize({width:480,height:520})
    await email()
    await page.click('[data-go=recover]')
    await page.fill('#recovery','example backup')
    await page.fill('#password','new example passphrase')
    await page.fill('#confirm','new example passphrase')
    await submit()
    await page.check('.confirm input')
    await submit()
    await page.click('summary')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.setViewportSize({width:1320,height:860})
    await finish()
    assert(actions.includes('recover'))
    await email()
    await page.fill('#password','new example passphrase')
    await submit()
    await finish()
    assert(actions.includes('signin'))
    // Simulate a window becoming visible while the session check is delayed.
    active=true
    await page.goto(site+'/#cases')
    await page.waitForSelector('[data-action=sign-out]')
    const resume=async()=>page.evaluate(()=>{
      const invoke=window.__TAURI__.core.invoke
      window.__TAURI__.core.invoke=(name,payload)=>{
        if(payload.action!=='status')return invoke(name,payload)
        window.__TAURI__.core.invoke=invoke
        return new Promise(resolve=>{window.resumeStatus=resolve})
      }
      document.dispatchEvent(new Event('visibilitychange'))
      return document.documentElement.hidden
    })
    assert(await resume())
    await page.evaluate(()=>window.resumeStatus({token:'test'}))
    await page.waitForSelector('[data-action=sign-out]')
    assert(await resume())
    active=false
    await page.evaluate(()=>window.resumeStatus({registered:true}))
    await page.waitForSelector('#email')
    assert.equal(await page.locator('.desk-side').count(),0)
    assert.deepEqual(errors,[])
    console.log('Account forms, sign-out, recovery and narrow window passed with simulated IPC')
  } finally {await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
