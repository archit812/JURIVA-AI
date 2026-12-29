import {briefSections,sourceLabel} from './model.js'
import {ordered,scheduleText} from './matter-data.js'
import {encode,seal} from './exchange.js'
import {exportCopy,native} from './native.js'
import {esc} from './desk-text.js'

// Project only the fields shown in the selection dialog. No raw records, IDs,
// contact lists, private notes, draft text, chats or original document bytes.
export function briefOptions(c){
  const choices=[]
  for(const [section,notes] of briefSections(c)){
    for(const n of notes)choices.push({section,text:n.text,reference:sourceLabel(c,n)})
  }
  for(const t of ordered(c,'tasks')){
    if(t.bundle&&!t.done)choices.push({section:'Hearing checklist',text:t.title,reference:sourceLabel(c,t)})
  }
  for(const e of ordered(c,'exhibits')){
    if(e.bundle)choices.push({section:'Exhibit index',text:[e.number,e.title].filter(Boolean).join(' · '),reference:sourceLabel(c,e)})
  }
  return choices
}

export async function protectBrief(value){
  if(!value.items.length)throw Error('Choose at least one item.')
  if(value.items.length>500||new TextEncoder().encode(JSON.stringify(value)).length>1024*1024)
    throw Error('Choose fewer items. A mobile brief holds up to 500 items and 1 MB of text.')
  const key=encode(crypto.getRandomValues(new Uint8Array(32)))
  const ciphertext=await seal(key,'hearing-brief',value)
  return {key,file:new Blob(['JURIVA-HEARING-1\n',ciphertext],{type:'text/plain'})}
}

async function download(file){
  const name='Juriva hearing.txt'
  if(native)return exportCopy(file,name)
  const a=document.createElement('a')
  const url=URL.createObjectURL(file)
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  return true
}

export function mobileBrief(c,modal,demo){
  const options=briefOptions(c)
  if(!options.length)throw Error('Add a non-private note or a hearing checklist item first.')
  const header={title:c.title,number:c.number||'',court:c.court||'',hearing:scheduleText(c),fictional:!!(demo||c.sample)}
  const details=[header.number,header.court,header.hearing].filter(Boolean).join(' · ')
  const route=location.hash
  modal('Mobile hearing brief',`<div class="mobile-brief">
    <strong>${esc(header.title)}</strong><p>${esc(details||'Hearing date pending')}</p>
    <p>The heading above and the items you select will be in an encrypted offline copy. No original files or private notes. Offline copies cannot be recalled.</p>
    <div class="brief-picks">${options.map((r,i)=>`<label>
      <input type="checkbox" name="pick${i}"><span><small>${esc(r.section)}</small>${esc(r.text)}${r.reference?`<small>${esc(r.reference)}</small>`:''}</span></label>`).join('')}</div>
    <p data-count role="status"></p></div>`,'Save encrypted copy',async data=>{
    const live=()=>box.isConnected&&dialog.open&&location.hash===route
    const items=options.filter((_,i)=>data['pick'+i])
    const saved={...header,items,created:new Date().toISOString()}
    const {file,key}=await protectBrief(saved)
    if(!live()||!await download(file)||!live())return
    modal('Unlock your brief',`<p>Open the encrypted text file in Juriva Brief Reader. Keep the key separate. Anyone with both can read this snapshot.</p>
      <label>Access key<input type="password" autocomplete="off" readonly data-brief-key></label>
      <button type="button" data-reveal>Show key</button>
      <p>Keep this key before closing. Juriva does not save it. If you lose it, export a new copy.</p>`,'Done',()=>dialog.close())
    const input=dialog.querySelector('[data-brief-key]'),show=dialog.querySelector('[data-reveal]')
    input.value=key
    const hide=()=>{input.type='password';show.textContent='Show key'}
    show.onclick=()=>{
      if(input.type==='text')hide()
      else{input.type='text';input.select();show.textContent='Hide key'}
    }
    window.addEventListener('blur',hide)
    dialog.addEventListener('close',()=>{
      window.removeEventListener('blur',hide)
      input.value=''
    },{once:true})
  })
  const dialog=document.querySelector('dialog[open]')
  const box=dialog.querySelector('.mobile-brief')
  const refresh=()=>{
    const count=box.querySelectorAll(':checked').length
    box.querySelector('[data-count]').textContent=count+' of '+options.length+' selected'
    dialog.querySelector('[type=submit]').disabled=count===0
  }
  box.onchange=refresh
  refresh()
}
