// Run with service/requirements.txt installed in JURIVA_PORTAL_PYTHON.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const path=require('node:path')
const fs=require('node:fs/promises')
const os=require('node:os')
async function main(){
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'juriva-portal-'))
  const server=spawn(process.env.JURIVA_PORTAL_PYTHON||'python3',['-B','-c',`
import sys
from werkzeug.serving import make_server
from service.documents import create
server=make_server('127.0.0.1',0,None)
origin='http://127.0.0.1:'+str(server.server_port)
server.app=create(dict(DOCUMENT_ORIGIN=origin,DOCUMENT_TOKEN='d'*48,DOCUMENT_DB=sys.argv[1]),
    testing=True,transport=lambda _opts,phone,url:'accepted' if phone=='+12345678900' else 'rejected')
print(origin,flush=True)
server.serve_forever()
`,path.join(tmp,'test.db')],{stdio:['ignore','pipe','inherit']})
  let browser,p
  const errors=[]
  try{
    const origin=await new Promise((resolve,reject)=>{
      server.once('error',reject)
      server.once('exit',()=>reject(Error('Fixture stopped')))
      server.stdout.once('data',buf=>resolve(buf.toString().trim()))
    })
    browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
    p=await browser.newPage({viewport:{width:1280,height:850}})
    p.setDefaultTimeout(5500)
    const base='http://127.0.0.1:5184'
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==base){errors.push(url.origin);return route.abort()}
      return route.fulfill({path:path.join('app',url.pathname==='/'?'index.html':url.pathname)})
    })
    const r={id:crypto.randomUUID(),pid:'p',recipient:'Fictional Client',key:crypto.randomBytes(32).toString('base64'),
      date:'2025-01-01',due:'2035-01-01',message:'Private instructions',responses:[],
      items:[{title:'Invoice',mode:'digital'},{title:'Letter',mode:'original'}].map(x=>({...x,id:crypto.randomUUID()}))}
    let record={id:'a',title:'Example v. Example',revision:1,docs:[],notes:[],drafts:[],research:[],chat:[],
      register:{people:[{id:'p',title:r.recipient,role:'Client',phone:'+1 (234) 567-8900'}]},documentRequests:[r]}
    let interrupt=true,configured=false
    await p.exposeFunction('fixture',async(cmd,v)=>{
      const d=v?.data
      if(cmd==='account'){
        if(v.action==='status')return {token:'test',email:'owner@example.test'}
        if(v.action==='list')return [record]
        if(v.action==='save'){
          assert.equal(record.revision,d.record.revision)
          record={...d.record,revision:record.revision+1}
        }
        return []
      }
      if(cmd==='document_portal'){
        if(!configured)throw Error('Online portal unavailable')
        if(d.op==='status')return {origin}
        assert.equal(d.revision,record.revision)
        if(d.op==='accept'&&interrupt){interrupt=false;throw Error('Fixture lost connection')}
        const res=await fetch(origin+'/desk',{method:'POST',headers:{Authorization:'Bearer '+'d'.repeat(48),
          'Content-Type':'application/json'},body:JSON.stringify(d)})
        assert.equal(res.status,200)
        return res.json()
      }
    })
    await p.addInitScript(()=>{
      window.__TAURI_INTERNALS__={}
      window.__TAURI__={core:{invoke:(cmd,v)=>window.fixture(cmd,v)}}
    })
    await p.goto(base+'/?ui=desk#practice/a/exchange')
    const answer=await p.evaluate(async c=>{
      const {command}=await import('/voice-commands.js')
      const {outstandingCopies}=await import('/document-requests.js')
      return ['Which originals are missing?','Show pending digital copies','Which documents are missing?']
        .map(q=>outstandingCopies(c,command(q).copies))
    },record)
    assert.deepEqual(answer.map(rows=>rows.length),[1,1,2])
    assert.match(answer[0][0],/Letter/)
    assert.match(answer[1][0],/Invoice/)
    const manage=()=>p.click('[data-work=docs-online]')
    const act=(op,role)=>p.click('[data-portal='+op+'][data-role='+role+']')
    const submit=()=>p.click('dialog[open] [type=submit]')
    const confirm=async()=>{await p.check('dialog[open] [name=confirmed]');await submit()}
    const login=async role=>{
      await manage()
      await act('enable',role)
      if(role==='staff')await p.fill('[name=label]','Fictional clerk')
      await confirm()
      const key=await p.textContent('[data-key]')
      assert.equal(key===r.key,role==='client')
      const url=await p.textContent('[data-url]')
      assert(url.startsWith(origin+'/open/')&&url.includes('#')&&!url.includes(key))
      await submit()
      const page=await browser.newPage({viewport:{width:375,height:812}})
      page.setDefaultTimeout(5500)
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(url)
      await page.fill('#password','Fictional password 999')
      await page.fill('#key',key)
      await page.click('#login button')
      await page.waitForSelector('#content')
      assert(!page.url().includes('#'))
      assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
      return page
    }
    await manage()
    await p.getByText('Connect your practice portal').waitFor()
    await submit()
    configured=true
    const client=await login('client'),staff=await login('staff')
    assert.doesNotMatch(await staff.innerText('body'),/Private instructions|Invoice|Fictional Client/)
    assert.equal(await staff.locator('input[type=file]').count(),0)
    assert.equal(await client.locator('input[type=checkbox]').count(),0)
    if(process.env.SHOTS)await client.screenshot({path:process.env.SHOTS+'/client.png',fullPage:true})
    await client.setInputFiles('[capture=environment]',{name:'invoice.png',mimeType:'image/png',
      buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rKZkAAAAASUVORK5CYII=','base64')})
    await client.fill('#note','Private response')
    await client.click('#submit')
    await client.getByText(/Awaiting review/).first().waitFor()
    await staff.check('input[type=checkbox]')
    await staff.fill('input[type=text]','Cabinet 17')
    await staff.click('#submit')
    await staff.getByText(/Awaiting review/).first().waitFor()
    assert.equal(record.docs.length,0)
    await manage()
    await act('review','client')
    await p.getByText('Private response').first().waitFor()
    await confirm()
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    assert.equal(record.docs.length,1)
    await p.getByText(/finish syncing receipts/).waitFor()
    assert.equal(interrupt,false)
    await manage()
    await act('review','staff')
    await confirm()
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    assert.equal(record.documentRequests[0].items[1].paper.delegate,'Fictional clerk')
    await p.waitForFunction(()=>!document.querySelector('dialog[open]'))
    await client.click('#refresh')
    await client.getByText(/Original received/).waitFor()
    await client.locator('#history').getByText(/Accepted/).waitFor()
    assert.doesNotMatch(await client.innerText('body'),/Cabinet 17|Fictional clerk/)
    await staff.click('#refresh')
    await staff.locator('#history').getByText(/Accepted/).waitFor()
    await manage()
    await act('sms','client')
    await confirm()
    await p.getByText(/SMS accepted by provider/).waitFor()
    await submit()
    for(const [role,page] of [['client',client],['staff',staff]]){
      await manage()
      await act('revoke',role)
      await submit()
      await p.waitForSelector('dialog[open]',{state:'hidden'})
      await page.click('#refresh')
      await page.waitForSelector('#login')
    }
    assert(!record.documentRequests[0].online)
    assert.equal(record.docs.length,1)
    assert.deepEqual(errors,[])
    console.log('Hosted request, separate staff, camera input, owner review, acknowledgement retry, SMS fixture and revocation passed.')
  }catch(e){
    console.error(errors,await p?.locator('body').innerText().then(x=>x.slice(-450)))
    throw e
  }finally{
    server.kill()
    await browser?.close()
    await fs.rm(tmp,{recursive:true,force:true})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
