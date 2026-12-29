const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {spawn}=require('node:child_process')
const path=require('node:path')
const {once}=require('node:events')
const base='http://127.0.0.1:5184',origin='https://relay.test'
async function test(){
  const proc=spawn('python3',['-u','-c',`from relay.server import serve
import tempfile
with tempfile.TemporaryDirectory() as d:
 with serve(d+'/test.db','x'*32) as h:
  print(h.server_port,flush=True)
  h.serve_forever()`],{stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const relay='http://127.0.0.1:'+String((await once(proc.stdout,'data'))[0]).trim()+'/v1'
    const api=async data=>{
      const response=await fetch(relay,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      assert.equal(response.status,200,'Relay op '+data.op)
      return response.json()
    }
    browser=await chromium.launch()
    const p=await browser.newPage(),m=await browser.newPage({viewport:{width:390,height:844}})
    const errors=[]
    for(const page of [p,m]){
      page.setDefaultTimeout(6000)
      page.on('pageerror',e=>errors.push(e.message))
    }
    const key=()=>require('node:crypto').randomBytes(32).toString('base64')
    const id='a'.repeat(32),auth=key(),invite=key(),contentKey=key(),localKey=key()
    let corrupt=false,paired=false,offline=false,dropped=false,failAck=true
    await p.exposeFunction('device',async d=>{
      if(d.op==='list')return paired?[{id,origin,label:'Tablet',cid:'matter'}]:[]
      if(d.op==='create'){
        await api({op:'create',id,auth,invite,secret:'x'.repeat(32)})
        paired=true
        return {v:1,id,invite,origin,key:contentKey}
      }
      if(d.op==='content_key')return contentKey
      if(d.op==='ack'&&failAck){failAck=false;throw Error('Lost ack')}
      const result=await api({...d,auth})
      if(d.op==='revoke')paired=false
      return result
    })
    await p.goto(base+'/?ui=desk')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {mountDevices}=await import('./devices.js')
      const {sample}=await import('./model.js')
      const [c,files]=sample()
      c.id='matter'
      const canvas=document.createElement('canvas')
      canvas.width=350;canvas.height=500
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white';ctx.fillRect(0,0,350,500)
      ctx.fillStyle='#222';ctx.fillText('Fictional page 1',50,50)
      const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      c.docs.push({id:'fictionalpage',name:'Fixture.png',size:image.size})
      const {save}=await import('./store.js')
      await save(c,[['fictionalpage',image]])
      const s=document.createElement('section')
      document.body.prepend(s)
      const dialog=document.querySelector('dialog')
      const run=async f=>{try{await f()}catch(e){document.body.dataset.err=e.message;throw e}}
      function modal(title,body,action,cb){
        dialog.innerHTML='<form>'+body+'<button type=submit>'+action+'</button></form>'
        dialog.showModal()
        dialog.querySelector('form').onsubmit=e=>{e.preventDefault();run(()=>cb(Object.fromEntries(new FormData(e.target))))}
      }
      window.files=[]
      mountDevices(s,{cases:()=>[c],modal,run,notify:()=>{},refresh:()=>{},save:async(next,payload)=>{
        Object.assign(c,next)
        window.files.push(payload[0][1].size)
      }},window.device)
    })
    const phone=fs.readFileSync('mobile/build/assets/index.html','utf8')
    await m.route('**/*',async route=>{
      const r=route.request()
      if(r.url()==='https://phone.test/')return route.fulfill({contentType:'text/html',body:phone})
      assert.equal(r.url(),origin+'/v1')
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'}
      if(r.method()==='OPTIONS')return route.fulfill({status:200,headers,body:''})
      if(offline)return route.abort()
      const data=r.postDataJSON()
      const response=await fetch(relay,{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json'}})
      if(data.op==='upload'&&!dropped){dropped=true;return route.abort()}
      const body=await response.json()
      if(corrupt&&data.op==='pull'&&body.payload)body.payload=body.payload.slice(4)
      await route.fulfill({status:response.status,headers,contentType:'application/json',body:JSON.stringify(body)})
    })
    await m.goto('https://phone.test/')
    const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
    const pc=s=>click(p,s),mc=s=>click(m,s)
    const unlock=()=>m.evaluate(k=>window.openJuriva(k),localKey)
    await unlock()
    await pc('Pair device')
    await p.fill('dialog [name=label]','Tablet')
    await p.check('dialog [name=checked]')
    await pc('Create pairing code')
    const qr=await p.locator('dialog img').getAttribute('src')
    await mc('Choose QR image')
    const imageFile=async image=>m.setInputFiles('input[type=file]',{name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')})
    await imageFile(qr)
    await mc('Connect')
    await m.getByText(/Enter these digits/).waitFor()
    const code=await m.innerText('h1')
    assert.match(code,/^\d{6}$/)
    await p.fill('dialog [name=code]',code)
    await pc('Approve device')
    const status=async()=>{
      await p.waitForSelector('dialog[open]',{state:'hidden'})
      await pc('Device status')
    }
    await status()
    await pc('Send update')
    await p.locator('dialog .brief-picks input').first().check()
    await p.check('dialog [name=checked]')
    await pc('Send encrypted update')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    await mc('Refresh')
    await m.getByText(/supplier seeks/).waitFor()
    if(process.env.SHOTS)await m.screenshot({path:path.join(process.env.SHOTS,'mobile.png')})
    const saved=()=>m.evaluate(async()=>{
      const db=await new Promise(resolve=>{const open=indexedDB.open('juriva-phone');open.onsuccess=()=>resolve(open.result)})
      const entry=db.transaction('vault').objectStore('vault').get('paired')
      return new Promise(resolve=>{entry.onsuccess=()=>{db.close();resolve(entry.result)}})
    })
    const encrypted=await saved()
    assert.equal(typeof encrypted,'string')
    for(const marker of [contentKey,localKey,origin,'Sharma','supplier seeks'])assert(!encrypted.includes(marker))
    await mc('Lock')
    assert.doesNotMatch(await m.innerText('body'),/Sharma/)
    await m.evaluate(k=>window.openJuriva(k),key())
    await m.getByText(/Cannot read the saved pairing/).waitFor()
    assert.equal(await saved(),encrypted)
    await unlock()
    await mc('Device')
    await mc('Notifications')
    await mc('Disable')
    await m.getByText('Disabled.',{exact:true}).waitFor()
    await mc('Choose photo')
    await m.getByRole('button',{name:'Back'}).click()
    assert.doesNotMatch(await m.innerText('body'),/Call the client|Signed delivery slips/)
    const img=await m.evaluate(()=>{
      const c=document.createElement('canvas');c.width=800;c.height=1000
      const ctx=c.getContext('2d');ctx.fillStyle='#222';ctx.fillRect(0,0,800,1000)
      ctx.fillStyle='white';ctx.fillRect(100,100,600,800)
      ctx.fillStyle='black';ctx.fillText('Fictional scan',140,180)
      return c.toDataURL()
    })
    await m.evaluate(async src=>{
      const img=new Image();img.src=src;await img.decode()
      const c=document.createElement('canvas')
      c.width=img.width;c.height=img.height
      const ctx=c.getContext('2d')
      navigator.mediaDevices.getUserMedia=async()=>{
        const stream=c.captureStream(10)
        const timer=setInterval(()=>{
          if(!stream.active)return clearInterval(timer)
          ctx.drawImage(img,0,0)
        },90)
        window.fixtureStream=stream
        return stream
      }
    },img)
    await mc('Scan page')
    await m.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
    await mc('Capture')
    await m.waitForSelector('canvas')
    assert.equal(await m.evaluate(()=>window.fixtureStream.active),false)
    assert(await m.evaluate(()=>{const c=document.querySelector('canvas');return c.width>590&&c.width<650&&c.height<850}))
    const box=await m.locator('canvas').boundingBox()
    await m.mouse.move(box.x+10,box.y+10);await m.mouse.down();await m.mouse.move(box.x+80,box.y+80);await m.mouse.up()
    await mc('Review destination')
    await m.getByText(/Confirm the case/).waitFor()
    assert.equal((await api({op:'status',id,auth})).items.length,0)
    await mc('Confirm and upload')
    await m.getByText(/Offline or interrupted/).waitFor()
    assert.equal((await api({op:'status',id,auth})).items.length,1)
    offline=true
    await m.reload()
    assert.doesNotMatch(await m.innerText('body'),/Sharma/)
    await unlock()
    await m.getByText(/supplier seeks/).waitFor()
    await m.setViewportSize({width:1024,height:768})
    await mc('Review pending scan')
    offline=false
    await mc('Confirm and upload')
    await m.getByText(/Sent for desktop/).waitFor()
    const state=await api({op:'status',id,auth})
    assert.equal(state.items.length,1)
    await status()
    await pc('Review scan '+state.items[0].slice(0,6))
    await pc('Import to this case')
    await status()
    await pc('Review scan '+state.items[0].slice(0,6))
    await pc('Clear relay copy')
    await status()
    assert.equal(await p.evaluate(()=>window.files.length),1)
    assert.equal((await api({op:'status',id,auth})).items.length,0)
    await pc('Send update')
    await p.selectOption('dialog [name=doc]','fictionalpage')
    await p.waitForSelector('dialog img.device-page')
    await p.check('dialog [name=checked]')
    await pc('Send encrypted update')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    corrupt=true
    await mc('Refresh')
    await m.getByText(/Cannot unlock/).waitFor()
    await m.getByText(/supplier seeks/).waitFor()
    corrupt=false
    await mc('Refresh')
    await m.getByText(/Fixture.png/).waitFor()
    if(process.env.SHOTS)await m.screenshot({path:path.join(process.env.SHOTS,'tablet.png')})
    assert.equal(await m.evaluate(()=>getComputedStyle(document.querySelector('#reader')).gridTemplateColumns.split(' ').length),2)
    await mc('Expand page')
    assert.equal(await m.locator('.sheet img').evaluate(el=>getComputedStyle(el).maxHeight),'none')
    await mc('Fit page')
    await mc('Mark up a copy')
    const paper=await m.locator('canvas').boundingBox()
    const original=await m.locator('canvas').evaluate(c=>c.toDataURL())
    const mark=async()=>{
      await m.mouse.move(paper.x+10,paper.y+10)
      await m.mouse.down()
      await m.mouse.move(paper.x+200,paper.y+245,{steps:6})
      await m.mouse.up()
    }
    await mc('Highlight')
    await mark()
    assert.notEqual(await m.locator('canvas').evaluate(c=>c.toDataURL()),original)
    await mc('Undo')
    assert.equal(await m.locator('canvas').evaluate(c=>c.toDataURL()),original)
    await mc('Crop')
    await mark()
    assert(await m.locator('canvas').evaluate(c=>c.width<350&&c.height<500))
    await mc('Reset')
    assert.equal(await m.locator('canvas').evaluate(c=>c.toDataURL()),original)
    await mc('Review destination')
    await mc('Keep offline')
    await status()
    await pc('Send update')
    await p.locator('dialog .brief-picks input').first().check()
    await p.check('dialog [name=checked]')
    await pc('Send encrypted update')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    await mc('Review pending scan')
    await mc('Confirm and upload')
    await m.getByText(/newer brief/).waitFor()
    await mc('Keep offline')
    await mc('Refresh')
    await m.getByText(/Version 3/).waitFor()
    await mc('Review pending scan')
    await m.getByText(/changed since scan/).waitFor()
    await mc('Confirm and upload')
    await m.getByText(/Sent for desktop/).waitFor()
    assert.equal((await api({op:'status',id,auth})).items.length,1)
    await pc('Revoke')
    await pc('Revoke device')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
    await mc('Refresh')
    await m.getByText(/expired or revoked/).waitFor()
    assert.equal(await saved(),undefined)
    await m.reload()
    await unlock()
    assert.doesNotMatch(await m.innerText('body'),/Sharma/)
    const copy=await p.evaluate(async key=>{
      const {seal}=await import('./exchange.js')
      const payload=await seal(key,'hearing-brief',{title:'Fictional hearing',created:new Date().toISOString(),items:[{section:'Note',text:'Exhibit 22',reference:'Test'}]})
      return 'JURIVA-HEARING-1\n'+payload
    },contentKey)
    await mc('Read offline brief')
    await m.setInputFiles('input[type=file]',{name:'hearing.txt',mimeType:'text/plain',buffer:Buffer.from(copy)})
    await m.fill('[type=password]',key())
    await mc('Open offline')
    await m.getByText(/Cannot unlock/).waitFor()
    assert.equal(await m.inputValue('[type=password]'),'')
    await m.fill('[type=password]',contentKey)
    await mc('Open offline')
    await m.getByText(/Exhibit 22/).waitFor()
    await mc('Lock')
    assert.doesNotMatch(await m.innerText('body'),/Exhibit 22/)
    assert.deepEqual(errors,[])
    console.log('QR pairing, approval, filtered sync, camera crop, markup, confirmation, interrupted upload, offline recovery, duplicate-safe import and revocation passed')
  }finally{if(browser)await browser.close();proc.kill()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
