import {getFile,encode} from './store.js'
import {native,invoke} from './native.js'
import {esc} from './desk.js'
import {ordered} from './matter-data.js'
import {sourceLabel} from './model.js'

// One in-memory, bounded page index. Never write document text to web storage or chat.
const cache=new Map()
let folder, timer, serial=0
export function resetIndex(id){
  clearTimeout(timer)
  serial++
  if(folder!==id){folder=id;cache.clear()}
}
addEventListener('pagehide',()=>resetIndex(null))
async function extract(c,d){
  const blob=await getFile(c.id,d.id)
  if(!blob)throw Error('File unavailable in this case.')
  const ext=d.name.split('.').pop().toLowerCase()
  if(ext==='txt')return [await blob.text()]
  if(!native)throw Error('Open the Mac app to read this format.')
  return invoke('case_pages',new Uint8Array(await blob.arrayBuffer()),{headers:{'x-format':ext}})
}
export function pages(c,d){
  if(folder!==c.id)resetIndex(c.id)
  if(!cache.has(d.id)){
    if(cache.size>=24)cache.delete(cache.keys().next().value)
    cache.set(d.id,extract(c,d).catch(e=>{if(folder===c.id)cache.delete(d.id);throw e}))
  }
  return cache.get(d.id)
}
export const jump=(id,page,label)=>`<button type="button" class="flat page-jump" data-open-page="${esc(id)}" data-page="${esc(page||1)}">${esc(label)}</button>`
export function findPages(c,q,node){
  resetIndex(c.id)
  if(!node)return
  node.innerHTML=''
  const term=q.trim().toLowerCase().replace(/\s+/g,' ')
  if(!term||!c.docs.length)return
  const token=serial
  const active=()=>token===serial&&node.isConnected
  node.innerHTML='<p class="hint">Searching attachment text locally…</p>'
  timer=setTimeout(async()=>{
    let hits=0, skipped=0
    for(const d of c.docs){
      if(!active())return
      try{
        const text=await pages(c,d)
        if(!active())return
        for(const [i,page] of text.entries()){
          const clean=page.replace(/\s+/g,' ')
          const start=clean.toLowerCase().indexOf(term)
          if(start<0)continue
          if(++hits<=100)node.insertAdjacentHTML('beforeend',jump(d.id,i+1,d.name+' · p. '+(i+1)+' — '+clean.slice(Math.max(0,start-35),start+term.length+55)))
        }
      }catch{skipped++}
    }
    if(active())node.firstChild.textContent=`${hits} matching pages${hits>100?' · first 100 shown':''}${skipped?' · '+skipped+' unreadable files':''}`
  },260)
}

export async function readSource(c,r,key='source'){
  const d=c.docs.find(d=>d.id===r[key])
  if(!d)throw Error('File unavailable in this case.')
  const dialog=document.querySelector('dialog')
  dialog.classList.add('writing')
  dialog.innerHTML=`<div class="row"><h2 id="dialog-title">${esc(d.name)}</h2><button data-action="close">Close</button></div>
    <div class="row source-tools"><label>Page <select id="source-page" disabled></select></label>
    ${native&&/\.(pdf|png|jpe?g)$/i.test(d.name)?'<button id="show-original">View page</button>':''}
    <button data-action="download" data-id="${esc(d.id)}">Save original</button></div>
    <p id="source-message">Reading locally…</p><div id="reader-box"></div><p role="alert" id="error"></p>`
  dialog.showModal()
  const select=dialog.querySelector('#source-page'),msg=dialog.querySelector('#source-message')
  let text
  try{text=await pages(c,d)}catch(e){msg.textContent=e.message+' Save the original to inspect it.';return}
  if(!select.isConnected||!dialog.open)return
  const desired=key==='source'?Number(r.page)||1:1
  select.disabled=false
  select.innerHTML=text.map((_,i)=>`<option>${i+1}</option>`).join('')
  select.value=String(desired<=text.length&&desired>=1?desired:1)
  const original=dialog.querySelector('#show-original')
  if(original)original.onclick=async()=>{
    const target=dialog.querySelector('#page-preview')
    if(!target)return
    if(target.src){target.hidden=!target.hidden;return}
    try{
      const file=await getFile(c.id,d.id)
      if(/\.pdf$/i.test(d.name)){
        const image=await invoke('page_image',new Uint8Array(await file.arrayBuffer()),{headers:{'x-page':select.value}})
        target.src='data:image/png;base64,'+image
      }else{
        const {body}=await encode([d.id,file])
        target.src='data:image/'+(/\.png$/i.test(d.name)?'png':'jpeg')+';base64,'+body
      }
      target.hidden=false
    }catch(e){msg.textContent=e.message}
  }
  select.onchange=()=>{
    msg.textContent='Extracted text · Verify OCR against the original.'
    const n=select.value
    const linked=c.notes.filter(x=>x.source===d.id&&x.page===n)
    dialog.querySelector('#reader-box').innerHTML=`<img id="page-preview" hidden alt="Source page"><div id="source-copy" class="copy">${esc(text[Number(n)-1]||'No readable text on this page.')}</div>
      ${linked.map(x=>`<p>${esc(x.text)} ${chatLink(c,x)}</p>`).join('')}
      ${c.archived?'':`<button data-bookmark="${esc(d.id)}">Bookmark page</button>`}`
    if(r.quote&&Number(n)===desired){
      const copy=dialog.querySelector('#source-copy')
      const raw=copy.textContent
      const start=Number.isInteger(r.offset)&&raw.slice(r.offset,r.offset+r.quote.length)===r.quote?r.offset:raw.indexOf(r.quote)
      if(start<0){msg.textContent='Passage not found in the current extraction. Check the original.';return}
      const highlight=document.createElement('mark')
      highlight.textContent=r.quote
      copy.replaceChildren(raw.slice(0,start),highlight,raw.slice(start+r.quote.length))
      requestAnimationFrame(()=>{if(highlight.isConnected)highlight.scrollIntoView({block:'center'})})
    }
  }
  select.onchange()
  if(desired>text.length)msg.textContent='Requested page unavailable. Showing page 1.'
}
const chatLink=(c,n)=>n.turn!==undefined&&c.chat[n.turn]?`<a href="#case/${c.id}/chat/${Number(n.turn)}">Related chat →</a>`:''
export function bookmark(c,id,modal,commit){
  const page=document.querySelector('#source-page').value
  if(c.archived||!page)return
  document.querySelector('dialog').close()
  modal('Bookmark page '+page,`<label>Private note<input name="text" required maxlength="500" value="Page ${esc(page)}"></label>
    <label>Related chat<select name="turn"><option value="">None</option>${c.chat.map((t,i)=>`<option value="${i}">${esc(t.question.slice(0,90))}</option>`).join('')}</select></label>
    <p>Bookmarks and linked chats stay out of the exported PDF.</p>`,'Save bookmark',data=>{
    const mark={id:crypto.randomUUID(),section:'Private notes',source:id,page,text:data.text,bookmark:true}
    if(data.turn!=='')mark.turn=Number(data.turn)
    return commit({...c,notes:[mark,...c.notes]})
  })
}
export function chooseBundle(c,modal,save){
  if(c.archived)throw Error('Restore this case to change the hearing file.')
  const exhibits=ordered(c,'exhibits')
  const tasks=ordered(c,'tasks').filter(t=>!t.done)
  const choices=(rows,key)=>rows.map((r,i)=>{
    const source=key==='exhibits'?sourceLabel(c,r):''
    const label=key==='exhibits'?r.number+' · '+r.title:r.title
    return `<label class="row"><input type="checkbox" name="${key}-${i}" ${r.bundle?'checked':''}>
      <span>${esc(label)}${key==='exhibits'?`<small>${esc(source||'No source linked · printed index only')}</small>`:''}</span></label>`
  }).join('')
  modal('Choose hearing file contents',`<p>${esc(c.title)} · The indexed PDF includes the entire source file for each selected exhibit.</p>
    ${exhibits.length?`<h3>Exhibits</h3>${choices(exhibits,'exhibits')}`:''}
    ${tasks.length?`<h3>Open tasks</h3>${choices(tasks,'tasks')}`:''}`,'Update hearing file',data=>{
    const register={...c.register}
    for(const [key,rows] of Object.entries({exhibits,tasks})){
      const selected=new Map(rows.map((r,i)=>[r.id,!!data[key+'-'+i]]))
      if(rows.some(r=>selected.get(r.id)!==!!r.bundle)){
        register[key]=register[key].map(r=>selected.has(r.id)&&selected.get(r.id)!==!!r.bundle
          ?{...r,bundle:selected.get(r.id),updated:Date.now()}:r)
      }
    }
    if(register.exhibits===c.register?.exhibits&&register.tasks===c.register?.tasks){
      document.querySelector('dialog[open]').close()
      return
    }
    return save({...c,register})
  })
}

export function courtTools(c){
  const evidence=ordered(c,'exhibits').filter(r=>r.bundle)
  const marks=c.notes.filter(n=>n.bookmark||n.source&&n.page)
  return `<section class="no-print bundle-tools"><div class="row"><h2>Offline hearing file</h2>
    ${!c.archived&&(ordered(c,'exhibits').length||ordered(c,'tasks').some(t=>!t.done))?'<button data-action="choose-bundle">Choose contents</button>':''}
    ${native?'<button data-action="bundle">Export indexed PDF</button>':''}</div>
    <p>${evidence.length} selected exhibit${evidence.length===1?'':'s'} · ${ordered(c,'tasks').filter(t=>t.bundle&&!t.done).length} checklist items</p>
    <p>Selected exhibits include the full source files. Review them before sharing. Word files are converted to text. Signatures are not transferred.</p>
    ${evidence.map(r=>r.source?jump(r.source,r.page,r.number+' · '+sourceLabel(c,r)):`<p>${esc(r.number)} · Link a document to include it.</p>`).join('')}
    ${marks.length?'<h3>Page notes & bookmarks</h3>':''}
    ${marks.map(n=>`<div>${jump(n.source,n.page,sourceLabel(c,n)+' · '+n.text.slice(0,90))} ${chatLink(c,n)}</div>`).join('')}</section>`
}
export async function bundle(c,notify){
  const rows=ordered(c,'exhibits').filter(e=>e.bundle)
  if(rows.some(r=>!r.source))throw Error('Link a source to each selected exhibit or clear its hearing index checkbox.')
  const docs=rows.map(r=>c.docs.find(d=>d.id===r.source))
  if(docs.some(d=>!d))throw Error('An exhibit source is missing. Relink it in the case file before export.')
  if(!rows.length)throw Error('Select exhibits for the hearing index first.')
  if(rows.length>99||docs.reduce((n,d)=>n+d.size,0)>70*1024*1024)throw Error('Choose up to 99 exhibits totalling 70 MB.')
  const brief=document.querySelector('.paper').innerText
  const {body}=await encode(['brief',new Blob([brief])])
  const parts=[{title:c.title,name:'Hearing brief.txt',label:'Hearing brief',page:1,body}]
  notify('Preparing hearing file…')
  for(const [i,d] of docs.entries()){
    const file=await getFile(c.id,d.id)
    if(!file)throw Error('Missing source. No file saved.')
    const {body}=await encode([d.id,file])
    const r=rows[i]
    parts.push({title:c.title,name:d.name,label:r.number+' · '+r.title,page:Number(r.page)||1,body})
  }
  if(location.hash!=='#brief/'+c.id)return
  if(await invoke('court_bundle',{parts}))notify('Indexed hearing PDF saved')
}
