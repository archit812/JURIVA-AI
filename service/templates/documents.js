import {attachment,seal,unseal} from '/assets/exchange.js'

const $=id=>document.getElementById(id)
const sid=location.pathname.split('/').pop()
const invite=location.hash.slice(1)
const status=document.querySelector('[role=status]')
const show=message=>{status.textContent=message}
const add=(parent,tag,text='')=>{
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}
const input=(parent,title,type)=>{
  const el=add(add(parent,'label',title),'input')
  el.type=type
  return el
}
let secret,role,snapshot,previous,fields=[],timer,expiry,busy=false
history.replaceState(null,'',location.pathname)
$('intro').textContent=invite?'First visit? Set a password of at least 12 characters. Keep this page address and the separate access key to return.':'Enter the password for this request and the access key shared separately by your lawyer.'
if(invite)$('password').autocomplete='new-password'
async function post(path,data){
  const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sid,...data})})
  if(!res.ok){
    if(res.status===401){clear();throw Error('Access has expired. Sign in again.')}
    if(res.status===429)throw Error('Request limit reached. Wait five minutes or contact your lawyer.')
    if(res.status===409)throw Error('Submission changed. Refresh the receipt history.')
    throw Error('Check your invitation, password and access. Contact your lawyer if needed.')
  }
  return res.json()
}
function clear(){
  clearInterval(timer)
  clearTimeout(expiry)
  $('content').hidden=$('exit').hidden=true
  $('login').hidden=false
  $('login').reset()
  for(const id of ['items','history','title','info','note'])$(id).replaceChildren()
  $('note').value=''
  fields=[]
  secret=role=snapshot=previous=null
  show('')
}
function render(data){
  fields=[]
  $('items').replaceChildren()
  $('title').textContent=role==='staff'?'Originals · '+data.label:data.recipient
  $('info').textContent=role==='staff'?'Only record items you have physically received. Your lawyer will review each receipt.':
    'Due '+data.due+'\n'+data.message+'\n\nSelect documents or photos. PDF, JPEG, PNG or text · 5 MB total per submission. Deliver paper originals separately.'
  for(const item of data.items){
    const row=add($('items'),'article')
    add(row,'strong',item.title)
    if(item.paper)add(row,'p','Original received · '+item.paper.date)
    else if(item.mode!=='digital')add(row,'p','Paper original pending')
    if(role==='staff'){
      if(item.paper)continue
      const checked=input(row,'I received this original','checkbox')
      const reference=input(row,'Storage location or receipt number','text')
      reference.maxLength=160
      fields.push({id:item.id,checked,reference})
    }else if(item.digital){
      add(row,'p','Received · '+item.digital.date+' · '+item.digital.name+' · '+item.digital.pages+' page(s)')
    }else if(item.mode!=='original'){
      const file=input(row,'Upload file or scan','file')
      file.accept='application/pdf,image/jpeg,image/png,text/plain'
      const camera=input(row,'Take a photo instead','file')
      camera.accept='image/jpeg,image/png'
      camera.setAttribute('capture','environment')
      file.onchange=()=>{if(file.files.length)camera.value=''}
      camera.onchange=()=>{if(camera.files.length)file.value=''}
      fields.push({id:item.id,file,camera})
    }
  }
  $('noteBox').hidden=!fields.length||role==='staff'
  $('submit').textContent=role==='staff'?'Confirm physical receipt':'Submit encrypted files'
  $('submit').hidden=!fields.length
}
const date=sec=>new Date(sec*1000).toLocaleString()
async function refresh(info){
  const data=info||await post('/account',{op:'read'})
  if(!secret)return
  if(snapshot!==data.snapshot){
    const decoded=await unseal(secret,'online/'+data.role,data.snapshot)
    if(!secret)return
    role=data.role
    snapshot=data.snapshot
    const current=JSON.stringify(decoded)
    if(current!==previous){
      if(previous)show('The checklist changed. Check your selections again.')
      previous=current
      render(decoded)
    }
  }
  const log=$('history')
  log.replaceChildren()
  if(!data.history.length)add(log,'p','No submissions yet.')
  for(const item of data.history){
    const row=add(log,'article')
    add(row,'strong',({pending:'Awaiting review',accepted:'Accepted',declined:'Declined'})[item.state]+' · '+item.ticket.slice(0,8))
    add(row,'small','Submitted '+date(item.submitted)+(item.reviewed?' · Reviewed '+date(item.reviewed):''))
  }
}
async function run(fn){
  if(busy)return
  busy=true
  for(const form of [$('send'),$('login')])form.inert=true
  try{await fn()}catch(e){show(e.message)}
  finally{busy=false;for(const form of [$('send'),$('login')])form.inert=false}
}
$('login').onsubmit=e=>{
  e.preventDefault()
  run(async()=>{
    show('Checking access…')
    const password=$('password').value
    secret=$('key').value.trim()
    $('login').reset()
    try{
      await post('/login',{invite,password})
      await refresh()
    }catch(e){clear();throw e}
    $('login').hidden=true
    $('content').hidden=$('exit').hidden=false
    show('')
    expiry=setTimeout(()=>{clear();show('Session expired. Sign in again.')},1800000)
    timer=setInterval(()=>{if(!document.hidden&&secret)run(()=>refresh())},15000)
  })
}
$('send').onsubmit=e=>{
  e.preventDefault()
  run(async()=>{
    const id=crypto.randomUUID()
    const request=await unseal(secret,'online/'+role,snapshot)
    let value
    if(role==='client'){
      const selected=fields.map(x=>({id:x.id,file:x.file.files[0]||x.camera.files[0]})).filter(x=>x.file)
      if(!selected.length||selected.reduce((n,x)=>n+x.file.size,0)>5*1024*1024)throw Error('Choose one or more files up to 5 MB in total.')
      const uploads=[]
      for(const x of selected)uploads.push({id:x.id,file:await attachment(x.file)})
      value={uploads,id,note:$('note').value}
    }else{
      const originals=fields.filter(x=>x.checked.checked).map(x=>({id:x.id,reference:x.reference.value.trim()}))
      if(!originals.length||originals.some(x=>!x.reference))throw Error('Check each original received and enter its storage reference.')
      value={id,originals}
    }
    const body=await seal(secret,(role==='client'?'documents/':'originals/')+request.id,value)
    show('Submitting…')
    const response=await post('/account',{op:'submit',ticket:id,role,body})
    $('send').reset()
    await refresh(response)
    show('Submitted · '+id.slice(0,8)+' · Awaiting review')
  })
}
$('refresh').onclick=()=>run(()=>refresh())
$('exit').onclick=()=>run(async()=>{try{await post('/account',{op:'logout'})}finally{clear()}})
window.addEventListener('pagehide',clear)
