import {encode,decode,seal,unseal,attachment} from './exchange.js'
import {field,select,pair} from './matter-forms.js'
import {native,invoke} from './native.js'
import {identity} from './session.js'
import {demoMode} from './store.js'
import {describe,today,dateLabel} from './model.js'
import {items,link} from './matter-data.js'
import {esc} from './desk-text.js'
import {onlineRequest} from './online-requests.js'
import {confirmBox} from './firm.js'

const formats={digital:'Digital copy',original:'Paper original',both:'Digital + original'}
const contacts=c=>items(c,'people').filter(p=>['Client','Represented party'].includes(p.role))
const normalize=title=>title.trim().toLowerCase().replace(/\s+/g,' ')
const needFile=item=>item.mode!=='original'&&!item.digital
const needPaper=item=>item.mode!=='digital'&&!item.paper
const missing=item=>[needFile(item)&&'digital copy',needPaper(item)&&'paper original'].filter(Boolean).join(' + ')
const pending=r=>r.items.filter(missing)
const requests=c=>c.documentRequests||[]
const stamp=()=>crypto.randomUUID()
const modes=Object.entries(formats)
const limit=12

export function suggestions(c){
  const proposed=new Map()
  const add=(title,mode)=>{
    const k=normalize(title)
    const prev=proposed.get(k)
    if(k)proposed.set(k,{title,mode:prev&&prev.mode!==mode?'both':mode})
  }
  for(const x of items(c,'exhibits')){
    if(!x.source)add(x.title,'digital')
    if(x.status==='Outstanding')add(x.title,'original')
  }
  for(const x of c.preparation||[]){
    if(x.kind==='assessment'&&!x.resolved&&x.category==='Missing document')add(x.title,'digital')
  }
  for(const r of requests(c))if(!r.closed)for(const x of r.items)proposed.delete(normalize(x.title))
  return [...proposed.values()]
}

// Explicit allowlist for the offline page. No vault IDs, staff names, storage
// locations, internal notes, other requests or document contents leave here.
export function clientCopy(r){
  return {id:r.id,kind:'Document checklist',recipient:r.recipient,message:r.message,due:r.due,
    items:r.items.map(x=>({id:x.id,title:x.title,mode:x.mode,
      digital:x.digital&&{name:x.digital.name,pages:x.digital.pages,date:x.digital.date},
      paper:x.paper&&{date:x.paper.date}}))}
}
export function outstandingCopies(c,kind){
  const rows=[]
  for(const r of requests(c)){
    if(r.closed)continue
    for(const x of pending(r)){
      const what=kind==='originals'?(needPaper(x)&&'paper original'):kind==='digital'?(needFile(x)&&'digital copy'):missing(x)
      if(what)rows.push(`${r.recipient} · ${x.title} — ${what} · Due ${r.due}`)
    }
  }
  return rows
}
export function reminderText(r){
  return ['Document reminder · Due '+r.due,...pending(r).map(x=>x.title+' — '+missing(x)),
    'Use the encrypted request page for uploads. Please arrange paper delivery separately.'].join('\n')
}

export function requestView(c,{group,button,line}){
  const rows=requests(c)
  const open=rows.filter(r=>!r.closed).flatMap(pending)
  const totals=`<div class="work-figures"><div>Items outstanding<strong>${open.length}</strong></div><div>Digital copies due<strong>${open.filter(needFile).length}</strong></div><div>Paper originals due<strong>${open.filter(needPaper).length}</strong></div></div>`
  return group('Document requests',`<div class="work-controls">${c.archived?'':button('docs-create','Request documents')}<a href="${esc(link(c,'people'))}">Manage parties →</a></div>
    ${rows.length?totals:'<p>Request a digital copy, a paper original or both. Review each upload before adding it to the case.</p>'}`)+
    rows.map(r=>{
      const active=!r.closed&&!c.archived
      const left=pending(r).length
      const status=r.closed?'Closed':!left?'Complete':(r.due<today()?'Overdue · ':'')+left+' outstanding'
      const actions=active?`<div class="work-controls">${button('docs-export',left?'Save client page':'Save receipt page',r.id)}
        ${native&&!demoMode?button('docs-online','Online portal',r.id):''}${button('docs-key','Show key',r.id)}${r.items.some(needFile)?button('docs-import','Review uploads',r.id):''}
        ${left?button('docs-remind','Draft reminder',r.id):''}${button('docs-close','Close checklist',r.id)}</div>`:''
      const lines=r.items.map(x=>{
        const digital=x.digital,paper=x.paper
        const info=[formats[x.mode],
          digital?`Received ${digital.date} · ${digital.name} · ${digital.pages} page(s)`:needFile(x)&&'Digital copy pending',
          paper?`Original received ${paper.date} · ${paper.by}${paper.delegate?' via '+paper.delegate:''} · ${paper.reference}`:needPaper(x)&&'Original pending'
        ].filter(Boolean).join('\n')
        return line(x.title,info,active&&needPaper(x)&&!(native&&demoMode)?button('docs-paper','Record original',r.id+'/'+x.id):'')
      }).join('')
      const notes=(r.responses||[]).map(a=>a.note?line('Client note · '+a.date,a.note):'').join('')
      return group(esc(r.recipient)+' · '+status,`<p>Due ${esc(dateLabel(r.due))} · Created ${esc(dateLabel(r.date))}</p>
        <p>${esc(r.message)}</p>${actions}${lines}${notes}${r.lastDraft?`<small>Last reminder drafted ${esc(r.lastDraft)} · Delivery unconfirmed</small>`:''}`)
    }).join('')
}

function create({c,modal,save}){
  const clients=contacts(c)
  if(!clients.length)throw Error('Add a client or represented party in Parties first.')
  const proposed=suggestions(c)
  const choices=proposed.map((x,i)=>`<button type="button" data-suggest="${i}">+ ${esc(x.title)}</button>`).join('')
  modal('Request documents',pair(select('pid','Client','',[['','Choose a client'],...clients.map(p=>[p.id,p.title])]),
    field('due','Due date','','date',`required min="${today()}"`))+
    field('message','Instructions','','textarea','required')+
    (choices?`<details><summary>Suggestions from this case (${proposed.length})</summary><p>Review names for private details before sharing.</p><div class="work-controls">${choices}</div></details>`:'')+
    `<div data-items></div><button type="button" data-add>Add document</button>
    <small>Up to ${limit} items. Save the encrypted client page and share the key separately.</small>`,
    'Create checklist',data=>{
      const client=clients.find(p=>p.id===data.pid)
      if(!client||!data.due||data.due<today()||!data.message||data.message.length>2000)throw Error('Choose a client and a current or future date. Keep instructions under 2,000 characters.')
      const list=[...box.children].map(row=>({id:stamp(),title:row.querySelector('input').value.trim(),mode:row.querySelector('select').value}))
      if(!list.length||list.length>limit||list.some(x=>!x.title||x.title.length>180)||new Set(list.map(x=>normalize(x.title))).size!==list.length)
        throw Error('Use a different document name for each item, up to 180 characters.')
      const row={id:stamp(),key:encode(crypto.getRandomValues(new Uint8Array(32))),date:today(),due:data.due,
        message:data.message,pid:client.id,recipient:client.title,items:list,responses:[]}
      return save({...c,documentRequests:[row,...requests(c)]})
    })
  const form=document.querySelector('dialog[open] form'),box=form.querySelector('[data-items]')
  form.elements.message.maxLength=2000
  function add(item){
    const blank=[...box.children].find(row=>!row.querySelector('input').value.trim())
    if(item&&blank){
      blank.querySelector('input').value=item.title
      blank.querySelector('select').value=item.mode
      return
    }
    if(box.children.length>=limit){form.querySelector('#error').textContent='Limit of 12 documents per checklist.';return}
    const row=document.createElement('div')
    row.className='request-line'
    row.innerHTML=`<label>Document<input maxlength="180" required value="${esc(item?.title)}"></label>
      ${select('mode','Required copy',item?.mode||'digital',modes)}<button type="button" aria-label="Remove document">×</button>`
    row.querySelector('button').onclick=()=>{if(box.children.length>1)row.remove();else row.querySelector('input').value=''}
    box.append(row)
  }
  add()
  form.querySelector('[data-add]').onclick=()=>add()
  for(const button of form.querySelectorAll('[data-suggest]'))button.onclick=()=>add(proposed[button.dataset.suggest])
}

export async function requestAction(key,ref,ctx,download){
  const {c,modal,save,close,host,notify}=ctx
  if(c.archived)throw Error('Restore the case first.')
  if(key==='docs-create')return create(ctx)
  const [id,itemId]=ref.split('/')
  const r=requests(c).find(row=>row.id===id)
  if(!r?.key||r.closed)throw Error('Request unavailable.')
  const update=(patch,files=[])=>save({...c,documentRequests:requests(c).map(x=>x===r?{...x,...patch}:x),
    docs:files.length?[...files.map(x=>x.doc),...c.docs]:c.docs},files.map(x=>[x.doc.id,x.file]))
  if(key==='docs-close'&&r.online)throw Error('Revoke online access before closing this checklist.')
  if(key==='docs-close')return modal('Close checklist?',`<p>Save a final receipt page first. Closing discards the access key and stops imports. Previously shared copies remain readable.</p>`,'Close checklist',()=>update({closed:true,key:''}))
  if(key==='docs-paper'){
    const item=r.items.find(x=>x.id===itemId)
    if(!item||!needPaper(item))throw Error('No paper original due.')
    return modal('Record paper original',`<strong>${esc(item.title)} · ${esc(r.recipient)}</strong>`+
      field('date','Received on',today(),'date',`required max="${today()}" min="${r.date}"`)+
      field('reference','Storage location or receipt number','','text','required')+
      confirmBox('I checked the physical original and confirm receipt'),'Record receipt',data=>{
        if(!data.confirmed||!data.reference||data.date<r.date||data.date>today())throw Error('Check receipt details.')
        const paper={date:data.date,reference:data.reference,by:native&&!demoMode?identity.email:'Local preview',confirmed:true}
        return update({items:r.items.map(x=>x===item?{...x,paper}:x)})
      })
  }
  const client=contacts(c).find(p=>p.id===r.pid&&p.title===r.recipient)
  if(key==='docs-online'&&native&&!demoMode&&(client||r.online))return onlineRequest(ctx,r,client,update,clientCopy,reviewUploads)
  if(!client)throw Error('The original client changed. Verify Parties and create a fresh request.')
  if(key==='docs-key')return modal('Client access key',`<pre class="work-preview">${esc(r.key)}</pre><p>Share separately with ${esc(r.recipient)}. Anyone with the page and key can read it and prepare a reply.</p>`,'Done',close)
  if(key==='docs-export'){
    const payload=await seal(r.key,'request',clientCopy(r))
    if(host.isConnected&&await download(payload))notify('Encrypted client page saved')
  }
  if(key==='docs-remind'&&pending(r).length){
    const actions=['Copy',...(native&&client.email?['Mail draft']:[]),...(native&&client.phone?['WhatsApp draft']:[])]
    return modal('Draft reminder',`<strong>${esc(r.recipient)}</strong><p>${esc([client.email,client.phone].filter(Boolean).join(' · '))}</p>`+
      field('message','Outstanding documents',reminderText(r),'textarea','required')+
      select('channel','Action','Copy',actions)+'<p>Check consent and the destination. Drafts still need sending. The access key is excluded.</p>',
      'Prepare draft',async data=>{
        if(!data.message)throw Error('Enter a message.')
        if(data.channel==='Mail draft')await invoke('client_email',{recipient:client.email,subject:'Document reminder',body:data.message})
        else if(data.channel==='WhatsApp draft')await invoke('whatsapp_draft',{number:client.phone.replace(/[()\s+-]/g,''),body:data.message})
        else await navigator.clipboard.writeText(data.message)
        await update({lastDraft:today()})
      })
  }
  if(key==='docs-import')return reviewUploads(c,r,modal,update)
}

async function checkedFile(raw){
  if(typeof raw?.name!=='string'||raw.name.length>180||/[\\/:\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(raw.name)
    ||typeof raw.data!=='string'||raw.data.length>6990510)throw Error('Invalid attachment.')
  const bytes=decode(raw.data)
  const prefix=[...bytes.slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join('')
  const ext=raw.name.toLowerCase().split('.').pop()
  const magic={png:'89504e470d0a1a0a',jpg:'ffd8ff',jpeg:'ffd8ff',pdf:'255044462d'}
  if(ext==='txt'){
    if(bytes.includes(0))throw Error('Use plain text files only.')
    new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  }else if(!Object.hasOwn(magic,ext)||!prefix.startsWith(magic[ext]))throw Error('The file contents do not match the extension.')
  const file=new File([bytes],raw.name)
  await attachment(file)
  return file
}

export async function checkReply(c,r,text){
  if(!text||text.size>10*1024*1024)throw Error('Choose an encrypted response up to 10 MB.')
  const result=await unseal(r.key,'documents/'+r.id,(await text.text()).trim())
  const {uploads,id,note}=result
  if(!Array.isArray(uploads)||!uploads.length||uploads.length>limit||typeof note!=='string'||note.length>4000||
    typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||r.responses.some(x=>x.id===id))throw Error('Invalid or previously accepted response.')
  const seen=new Set(),names=new Set(c.docs.map(d=>normalize(d.name))),files=[]
  let bytes=0
  for(const upload of uploads){
    const item=r.items.find(x=>x.id===upload?.id)
    if(!item||!needFile(item)||seen.has(item.id))throw Error('An upload was not requested or is already on file.')
    seen.add(item.id)
    const file=await checkedFile(upload.file)
    bytes+=file.size
    if(bytes>5*1024*1024)throw Error('Attachments exceed 5 MB in total.')
    const doc=describe(file)
    const dot=doc.name.lastIndexOf('.')
    for(let i=2;names.has(normalize(doc.name));i++)doc.name=file.name.slice(0,dot).slice(0,160)+' ('+i+')'+file.name.slice(dot)
    names.add(normalize(doc.name))
    files.push({item,file,doc})
  }
  return {id,note,files}
}

function previewUpload(panel,{file,doc},i){
  const pdf=/\.pdf$/i.test(doc.name)
  const text=/\.txt$/i.test(doc.name)
  const details=panel.querySelector('[data-preview="'+i+'"]')
  if(pdf&&!native){details.remove();return}
  let loaded=false
  details.ontoggle=async()=>{
    if(!details.open||loaded)return
    loaded=true
    const body=details.querySelector('div')
    try{
      if(text){body.textContent=await file.slice(0,5000).text()+(file.size>5000?'…':'');return}
      const bytes=new Uint8Array(await file.arrayBuffer())
      const image=document.createElement('img')
      image.alt=pdf?'First page of '+doc.name:doc.name
      if(pdf){
        const picture=await invoke('page_image',bytes,{headers:{'x-page':'1'}})
        image.src='data:image/png;base64,'+picture
      }else{
        image.src='data:image/'+(/\.png$/i.test(doc.name)?'png':'jpeg')+';base64,'+encode(bytes)
      }
      await image.decode()
      body.replaceChildren(image)
    }catch{body.textContent='Preview unavailable. Verify this file before accepting.'}
  }
}

function reviewUploads(c,r,modal,update,online){
  let review,version=0
  modal('Review uploads',`<label ${online?'hidden':''}>Encrypted response<input type="file" accept=".txt" ${online?'disabled':'required'}></label>
    <p>Verify the sender independently. Review the list and confirm page counts. This only records digital copies.</p>
    <div data-review-files></div>${confirmBox('I verified the sender and checked these items')}`,'Accept uploads',data=>{
      if(!review||!data.confirmed)throw Error('Review an encrypted response first.')
      const {id,note,files}=review
      const entries=r.items.map(item=>{
        const i=files.findIndex(x=>x.item===item)
        if(i===-1)return item
        const pages=Number(data['pages'+i])
        if(!Number.isInteger(pages)||pages<1||pages>99999)throw Error('Check page counts.')
        const doc=files[i].doc
        return {...item,digital:{doc:doc.id,name:doc.name,pages,date:today()}}
      })
      return update({items:entries,responses:[...r.responses,{id,note,date:today()}]},files)
    })
  const form=document.querySelector('dialog[open] form')
  const input=form.querySelector('[type=file]'),panel=form.querySelector('[data-review-files]')
  const accept=form.querySelector('[type=submit]')
  accept.disabled=true
  input.onchange=async()=>{
    const current=++version
    review=null
    form.elements.confirmed.checked=false
    accept.disabled=true
    panel.textContent='Checking…'
    try{
      const result=await checkReply(c,r,online?.file||input.files[0])
      if(online&&result.id!==online.ticket)throw Error('Submission ID mismatch.')
      if(current!==version||!form.isConnected)return
      panel.innerHTML=`<p>${esc(result.note)}</p>`+result.files.map(({item,doc},i)=>
        `<strong>${esc(item.title)}</strong><p>${esc(doc.name)} · ${Math.ceil(doc.size/1024)} KB</p>`+
        `<details data-preview="${i}"><summary>${/\.pdf$/i.test(doc.name)?'Preview first page':'Preview file'}</summary><div>Loading…</div></details>`+
        field('pages'+i,'Pages',/\.pdf$/i.test(doc.name)?'':'1','number','required min="1" max="99999"')).join('')
      result.files.forEach((entry,i)=>previewUpload(panel,entry,i))
      review=result
      accept.disabled=false
    }catch(e){if(current===version)panel.textContent=e.message}
  }
  if(online)input.onchange()
}
