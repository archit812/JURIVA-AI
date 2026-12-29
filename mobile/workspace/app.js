import jsQR from 'jsqr'
import {seal,unseal,encode} from '../../app/exchange.js'
import {esc} from '../../app/desk-text.js'
import {canvasFor,editor} from './scan.js'

const $=s=>document.querySelector(s),root=$('main'),top=$('#top')
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)))
const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
const notice=message=>$('#status').textContent=message||''
let session,link,stream,secret,busy=false,timer,epoch=0,pushFor
function database(){
  return new Promise((resolve,reject)=>{
    const op=indexedDB.open('juriva-phone',1)
    op.onupgradeneeded=()=>op.result.createObjectStore('vault')
    op.onsuccess=()=>resolve(op.result)
    op.onerror=()=>reject(Error('Device storage unavailable.'))
  })
}
async function local(value){
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('vault',value===undefined?'readonly':'readwrite')
    const store=tx.objectStore('vault')
    const op=value===undefined?store.get('paired'):value?store.put(value,'paired'):store.delete('paired')
    tx.oncomplete=()=>{db.close();resolve(op.result)}
    tx.onabort=()=>{db.close();reject(Error('Local storage failed. Check available space.'))}
  })
}
async function persist(next){
  const current=epoch
  const data=next?await seal(secret,'device-storage',next):null
  if(current!==epoch)return
  await local(data)
  if(current===epoch)link=next
}
function stop(){
  stream?.getTracks().forEach(t=>t.stop())
  stream=null
}
function screen(html){
  stop()
  root.innerHTML=html
  top.replaceChildren()
  if(secret)button(top,'Lock',lock)
}
function bridge(action){
  if(window.Juriva)return window.Juriva.command(action)
  window.webkit?.messageHandlers?.juriva?.postMessage(action)
}
function lock(){
  epoch++
  clearTimeout(timer)
  session?.abort()
  link=secret=pushFor=null
  notice()
  screen('<section class="intro"><h1>Workspace locked</h1><button id="unlock">Unlock with biometrics</button></section>')
  $('#unlock').onclick=()=>bridge('unlock')
}
function resetClock(){
  clearTimeout(timer)
  if(secret)timer=setTimeout(lock,5*60*1000)
}
window.addEventListener('pointerdown',resetClock)
window.addEventListener('keydown',resetClock)
window.addEventListener('pagehide',lock)
window.lockJuriva=lock
async function run(fn){
  if(busy||!secret)return
  const current=epoch
  busy=true
  notice()
  try{await fn()}catch(e){if(current===epoch)notice(e.message)}
  finally{busy=false}
}
function button(node,title,fn){
  const b=document.createElement('button')
  b.textContent=title
  b.onclick=()=>fn===lock?lock():run(fn)
  node.append(b)
  return b
}
async function call(record,op,data={}){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000)
  const signal=session.signal
  const abort=()=>controller.abort()
  signal.addEventListener('abort',abort)
  try{
    const response=await fetch(record.origin+'/v1',{method:'POST',credentials:'omit',cache:'no-store',
      redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op,id:record.id,auth:record.device,...data}),signal:controller.signal})
    if(signal.aborted)throw Error('Locked.')
    if(response.status===410){
      if(link?.id===record.id){await persist(null);if(secret)home()}
      throw Error('Pairing expired or revoked. Create a new code on the Mac.')
    }
    if(response.status===409)throw Error('Waiting for approval or a newer brief. Refresh and review before sending.')
    if(response.status===403)throw Error('Access denied. Check the pairing code.')
    if(!response.ok)throw Error('Relay unavailable. Check the inbox and retry.')
    const value=await response.json()
    if(signal.aborted)throw Error('Locked.')
    return value
  }catch(e){
    if(e.name==='AbortError'||e instanceof TypeError)throw Error('Offline or interrupted. Saved data stays on this device. Retry when connected.')
    throw e
  }finally{clearTimeout(timeout);signal.removeEventListener('abort',abort)}
}
function home(){
  if(!secret)return
  if(!link){
    screen('<section class="intro"><h1>Pair with your Mac</h1><p>Open Paired devices in Juriva security settings. Choose your case and scan its one-time code here.</p><div class="actions"></div></section>')
    button($('.actions'),'Scan QR',()=>camera(true)).className='primary'
    button($('.actions'),'Choose QR image',()=>pick(true))
    button($('.intro'),'Read offline brief',offline)
    return
  }
  const b=link.brief
  screen(`<section class="toolbar">
    ${link.code?`<h1>${link.code}</h1><p>Enter these digits on your Mac. Approve only if you started pairing.</p>`:''}
    <div class="actions"></div></section><div id="reader"></div>`)
  button(top,'Device',settings).className='utility'
  button($('.actions'),'Refresh',refresh).className='primary'
  if(b&&!link.outbox){
    button($('.actions'),'Scan page',()=>camera(false))
    button($('.actions'),'Choose photo',()=>pick(false))
  }
  if(link.outbox)button($('.actions'),'Review pending scan',pending)
  if(b)render(b,true)
  else if(!link.code)notice('Approved. Send an update from the Mac, then refresh.')
}
function settings(){
  screen(`<h1>Paired device</h1><p>${esc(link.origin)} · Version ${link.version}</p><div class="actions"></div>`)
  if(!link.code)button($('.actions'),'Notifications',notifications)
  button($('.actions'),'Read offline brief',offline)
  button($('.actions'),'Forget device',forget)
  button($('.actions'),'Back',home)
}
function render(b,paired){
  const host=$('#reader')
  host.innerHTML=`<div><small>${b.fictional?'Fictional case · ':''}${paired?'Version '+link.version:'Offline copy'} · ${esc(new Date(b.created).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</small>
    <h1>${esc(b.title)}</h1><p>${esc([b.court,b.number,b.hearing].filter(Boolean).join(' · '))}</p>
    <input id="find" type="search" placeholder="Find in brief" autocomplete="off"><div id="passages"></div></div>`
  if(b.items.length)button(top,'Text size',()=>host.classList.toggle('large')).className='utility'
  function find(){
    const term=$('#find').value.trim().toLowerCase()
    $('#passages').innerHTML=b.items.filter(r=>[r.section,r.text,r.reference].join(' ').toLowerCase().includes(term)).map(r=>
      `<article><b>${esc(r.section)}</b>${r.section==='Hearing checklist'?'<input type="checkbox" aria-label="Check for this view"> ':''}${esc(r.text)}<small>${esc(r.reference)}</small></article>`).join('')||'No matching passages.'
  }
  if(b.items.length){
    $('#find').oninput=find
    find()
  }else{
    $('#find').remove()
    $('#passages').innerHTML='<small>Document page only</small>'
  }
  if(paired&&b.page){
    const sheet=document.createElement('div')
    sheet.className='sheet'
    sheet.innerHTML=`<h2>${esc(b.page.label)}</h2><img alt="Shared document page">`
    const image=sheet.querySelector('img')
    if(!b.page.image.startsWith('data:image/jpeg;base64,'))throw Error('Unsupported page.')
    image.src=b.page.image
    const actions=document.createElement('div')
    actions.className='actions'
    const expand=button(actions,'Expand page',()=>{
      const large=host.classList.toggle('expanded')
      expand.textContent=large?'Fit page':'Expand page'
      sheet.scrollIntoView({block:'start'})
    })
    sheet.append(actions)
    if(!link.outbox)button(actions,'Mark up a copy',async()=>{await image.decode();if(sheet.isConnected)edit(canvasFor(image),false)})
    host.append(sheet)
  }
}
function offline(){
  screen('<section class="intro"><h1>Hearing brief</h1><input type="file" accept=".txt,text/plain"><input type="password" placeholder="Access key" autocomplete="off"><div class="actions"></div></section>')
  button($('.actions'),'Open offline',async()=>{
    const file=$('[type=file]').files[0],key=$('[type=password]').value.trim()
    $('[type=password]').value=''
    if(!file||file.size>1500000)throw Error('Choose an encrypted hearing file under 1.5 MB.')
    const [header,data,...tail]=(await file.text()).trimEnd().split(/\r?\n/)
    if(tail.length||!data||header!=='JURIVA-HEARING-1')throw Error('Check the hearing file.')
    const current=epoch
    const b=await unseal(key,'hearing-brief',data)
    if(!secret||epoch!==current)return
    if(!Array.isArray(b.items)||b.items.length>500||!b.title)throw Error('Invalid hearing brief.')
    screen('<div class="actions"></div><div id="reader"></div>')
    button($('.actions'),'Close',home)
    render(b,false)
  })
  button($('.actions'),'Cancel',home)
}
function forget(){
  screen('<h1>Forget this device?</h1><p>Erase this local pairing, brief and pending upload. Also revoke the device on the Mac to clear the relay.</p><div class="actions"></div>')
  button($('.actions'),'Cancel',home)
  button($('.actions'),'Erase local copy',async()=>{await persist(null);home()})
}
async function refresh(){
  const current=epoch
  const data=await call(link,'pull',{version:link.version})
  if(!secret)return
  if(!Number.isSafeInteger(data.version)||data.version<link.version)throw Error('Older version rejected.')
  let brief=link.brief
  if(data.version>link.version){
    brief=await unseal(link.key,'brief/'+link.id+'/'+data.version,data.payload)
    if(!secret||current!==epoch)return
    if(brief.version!==data.version||!brief.title||!Array.isArray(brief.items))throw Error('Invalid update.')
  }
  await persist({...link,brief,version:data.version,code:null})
  home()
}
async function camera(qr){
  screen('<h1>Camera</h1><video autoplay muted playsinline></video><div class="actions"></div>')
  const video=$('video')
  button($('.actions'),'Back',home)
  try{
    const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920}},audio:false})
    if(!video.isConnected){media.getTracks().forEach(t=>t.stop());return}
    stream=media
    video.srcObject=media
    await video.play()
    if(!video.isConnected)return
    button($('.actions'),qr?'Read QR':'Capture',()=>process(canvasFor(video),qr)).className='primary'
  }catch{if(!video.isConnected)return;home();throw Error('Camera unavailable. Allow camera access or choose a photo.')}
}
function pick(qr){
  screen('<h1>Choose image</h1><input type="file" accept="image/*"><div class="actions"></div>')
  button($('.actions'),'Back',home)
  const input=$('[type=file]')
  input.onchange=()=>run(async()=>{
    const file=input.files[0]
    if(!file||file.size>16000000)throw Error('Choose an image under 16 MB.')
    const image=await createImageBitmap(file)
    try{if(input.isConnected)await process(canvasFor(image),qr)}finally{image.close()}
  })
}
function process(canvas,qr){
  if(!qr)return edit(canvas,true)
  const {width,height}=canvas
  const found=jsQR(canvas.getContext('2d').getImageData(0,0,width,height).data,width,height)
  if(!found)throw Error('No QR detected. Try again.')
  let pair
  try{pair=JSON.parse(found.data)}catch{throw Error('Invalid pairing code.')}
  if(pair.v!==1||!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(pair.origin)||!pairsafe(pair))throw Error('Invalid pairing code.')
  screen(`<h1>Connect to this relay?</h1><p>${esc(pair.origin)}</p><p>Continue only if the address matches your Mac.</p><div class="actions"></div>`)
  button($('.actions'),'Connect',async()=>{
    const device=random(),code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0')
    await call(pair,'claim',{auth:pair.invite,device,code})
    if(!secret)return
    await persist({id:pair.id,key:pair.key,origin:pair.origin,device,code,version:0})
    home()
  })
  button($('.actions'),'Cancel',home)
}
function pairsafe(p){
  return /^[0-9a-f]{32}$/.test(p.id)&&[p.key,p.invite].every(s=>/^[\w+/]{43}=$/.test(s)&&!s.includes('_'))
}
function edit(canvas,crop){
  if(link.outbox)throw Error('Review the pending upload first.')
  screen(`<h1>${crop?'Check the crop':'Mark up a copy'}</h1><p>${esc(link.brief.title)} · Version ${link.version}</p><div class="actions"></div><div id="edit"></div><p id="mode">Draw in ink. Reset restores the original.</p><section></section>`)
  const tool=editor($('#edit'),canvas,crop)
  for(const mode of ['Ink','Highlight','Crop'])button($('.actions'),mode,()=>{
    tool.mode(mode.toLowerCase())
    $('#mode').textContent=mode==='Crop'?'Drag across the area to keep.':mode+' selected.'
  })
  button($('.actions'),'Undo',tool.undo)
  button($('.actions'),'Reset',()=>tool.reset(false))
  button($('.actions'),'Auto crop',()=>tool.reset(true))
  button($('section'),'Review destination',async()=>{
    const current=epoch,item=id(),image=tool.result(),version=link.version
    const payload=await seal(link.key,'scan/'+link.id+'/'+item,{image,version})
    if(!secret||current!==epoch)return
    if(payload.length>6*1024*1024)throw Error('Image too large. Crop a smaller area.')
    await persist({...link,outbox:{item,payload,base:version}})
    if(secret)await pending()
  }).className='primary'
  button($('section'),'Cancel',home)
}
async function pending(){
  const current=epoch
  const {item,payload,base}=link.outbox
  const {image}=await unseal(link.key,'scan/'+link.id+'/'+item,payload)
  if(!secret||current!==epoch)return
  screen(`<small>Destination · update ${link.version}${base===link.version?"":" · changed since scan, check again"}</small><h1>${esc(link.brief.title)}</h1>
    <p>${esc([link.brief.number,link.brief.court].filter(Boolean).join(' · '))}</p>
    <img alt="Pending scan"><p>Confirm the case before uploading this copy. It will wait for review on the Mac.</p><div class="actions"></div>`)
  $('img').src=image
  button($('.actions'),'Confirm and upload',async()=>{
    await call(link,'upload',{item,payload,base:link.version})
    if(!secret)return
    await persist({...link,outbox:null})
    home()
    notice('Sent for desktop review.')
  }).className='primary'
  button($('.actions'),'Keep offline',home)
  button($('.actions'),'Discard scan',async()=>{await persist({...link,outbox:null});home()})
}
function notifications(){
  screen('<h1>Update alerts</h1><p>Send a device notification token to this relay for generic alerts. Alerts have no case details.</p><div class="actions"></div>')
  button($('.actions'),'Enable',()=>{pushFor=link.id;bridge('push')})
  button($('.actions'),'Disable',()=>{pushFor=null;return register('')})
  button($('.actions'),'Back',()=>{pushFor=null;home()})
}
async function register(push){
  const result=await call(link,'notify',{push})
  home()
  notice(!push?'Disabled.':result.configured?'Registered for updates.':'Saved. Relay delivery is not configured.')
}
window.jurivaPush=token=>{
  if(!pushFor||pushFor!==link?.id)return
  pushFor=null
  if(token)return run(()=>register(token))
  notice('Notifications unavailable. Check permission and provider setup.')
}
window.openJuriva=async key=>{
  lock()
  const current=epoch
  secret=key
  session=new AbortController()
  resetClock()
  try{
    const saved=await local()
    const value=saved?await unseal(key,'device-storage',saved):null
    if(current!==epoch)return
    link=value
    home()
    if(link)await run(refresh)
  }catch{if(current===epoch)notice('Cannot read the saved pairing. No data was replaced.')}
}
lock()
bridge('ready')
