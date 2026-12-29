import {getFile,encode} from './store.js'
import {native,invoke} from './native.js'
import {esc,amount} from './desk-text.js'

// Keep the raw extraction transient. Approved OCR corrections come from the current case revision.
export const unclearRegions=row=>(row.regions||[]).filter(box=>box[6]<90)
export const needsReview=row=>!row.text.trim()||!!row.uncertain||row.confidence<90||!!row.handwriting||unclearRegions(row).length>0
const cache=new Map()
let folder
export function clearPages(id){
  if(folder!==id){folder=id;cache.clear()}
}
async function extract(c,d){
  const blob=await getFile(c.id,d.id)
  if(!blob)throw Error('File unavailable in this case.')
  const ext=d.name.split('.').pop().toLowerCase()
  if(ext==='txt')return [{text:await blob.text()}]
  const image=/^(png|jpe?g)$/.test(ext)
  if(!native&&!image)throw Error('Open the Mac app to read this format.')
  if(native){
    try{
      const data=await invoke('case_pages',new Uint8Array(await blob.arrayBuffer()),{headers:{'x-format':ext,'x-layout':'1'}})
      return data.map(row=>typeof row==='string'?{text:row}:row)
    }catch(e){if(!image)throw e}
  }
  return [{text:'',unreadable:true}]
}
export async function layout(c,d){
  clearPages(c.id)
  if(!cache.has(d.id)){
    if(cache.size>=24)cache.delete(cache.keys().next().value)
    cache.set(d.id,extract(c,d).catch(e=>{if(folder===c.id)cache.delete(d.id);throw e}))
  }
  const rows=await cache.get(d.id)
  const marked=new Set((c.notes||[]).filter(n=>n.source===d.id&&n.handwriting).map(n=>Number(n.page)))
  return rows.map((row,k)=>{
    const scan=d.scans?.[k+1]?.text?d.scans[k+1]:row
    return marked.has(k+1)?{...scan,handwriting:true}:scan
  })
}
export async function pages(c,d){return (await layout(c,d)).map(row=>row.text)}

export async function original(c,d,page){
  const file=await getFile(c.id,d.id)
  if(!file)throw Error('Original unavailable.')
  if(/\.pdf$/i.test(d.name)){
    const image=await invoke('page_image',new Uint8Array(await file.arrayBuffer()),{headers:{'x-page':String(page)}})
    return 'data:image/png;base64,'+image
  }
  const {body}=await encode([d.id,file])
  return 'data:image/'+(/\.png$/i.test(d.name)?'png':'jpeg')+';base64,'+body
}

export const languages={eng:'English',hin:'Hindi',ben:'Bengali',guj:'Gujarati',mar:'Marathi',tam:'Tamil',tel:'Telugu'}
export async function recognize(src,lang,signal){
  if(!Object.hasOwn(languages,lang))throw Error('Select an OCR language.')
  const img=new Image()
  img.src=src
  await img.decode()
  signal.throwIfAborted()
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,3200/Math.max(img.width,img.height))
  canvas.width=Math.max(1,Math.round(img.width*scale))
  canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve))
  if(!blob)throw Error('Could not render the page for OCR.')
  const asset=async name=>{
    const response=await fetch('./ocr/'+name,{signal})
    if(!response.ok)throw Error('The offline OCR pack is missing. Rebuild with npm ci and serve.py --prepare.')
    return response.arrayBuffer()
  }
  const [code,model,png]=await Promise.all([asset('worker.js'),asset(lang+'.bin'),blob.arrayBuffer()])
  signal.throwIfAborted()
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  let worker,timer,cancel
  try{
    worker=new Worker(url)
    return await new Promise((resolve,reject)=>{
      cancel=()=>reject(Error('Recognition stopped.'))
      signal.addEventListener('abort',cancel,{once:true})
      timer=setTimeout(cancel,90000)
      worker.onerror=()=>reject(Error('Could not start offline OCR.'))
      worker.onmessage=({data})=>data?resolve(data):reject(Error('No readable words. Check the image and language.'))
      worker.postMessage({model,png,lang},[model,png])
    })
  }finally{
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}

const rules=[
  ['FIR',/\b(first information report|f\.?i\.?r\.?)\b|प्रथम सूचना रिपोर्ट/i],
  ['Charge sheet',/\bcharge[- ]?sheet\b|आरोप पत्र/i],
  ['Judgment',/\bjudg[e]?ment\b|निर्णय/i],
  ['Court order',/\b(?:court order|interim order|it is ordered)\b|^\s*order\s*$|आदेश/im],
  ['Contract',/\b(agreement|contract|deed)\b|अनुबंध/i],
  ['Receipt',/\b(receipt|paid in full)\b|रसीद/i],
  ['Pleading',/\b(plaint|petition|pleading|written statement|affidavit)\b/i],
  ['Invoice',/\binvoice\b/i]
]
export const types=[...rules.map(([name])=>name),'Other']
export function classify(d,text){
  const detect=s=>rules.find(([,pattern])=>pattern.test(s))?.[0]
  return d.kind||detect(text.slice(0,900))||detect(d.name.replaceAll('_',' '))||'Other'
}

export function tables(text){
  const groups=[]
  let group=[],delimiter
  const end=()=>{if(group.length>1)groups.push(group);group=[]}
  for(const line of text.split(/\r?\n/)){
    const s=line.trim().replace(/^\||\|$/g,'')
    if(/^[\s|:-]+$/.test(s))continue
    const next=s.includes('|')?'|':s.includes('\t')?'\t':'space'
    if(next!==delimiter)end()
    delimiter=next
    const parts=s.split(next==='space'?/\s{2,}/:next).map(v=>v.trim())
    if(parts.length<2||parts.length>32||parts.length!==group[0]?.length)end()
    if(parts.length>=2&&parts.length<=32)group.push(parts)
  }
  end()
  return groups
}

export function indexFiles(c,commit){
  const dialog=document.querySelector('dialog')
  dialog.classList.add('writing')
  dialog.innerHTML='<div class="row"><h2 id="dialog-title">Document index</h2><button data-action="close">Close</button></div><p id="index-status">Checking documents on this device…</p><form id="index-files"><div></div><p id="error" role="alert"></p></form>'
  dialog.showModal()
  const form=dialog.querySelector('form'),status=dialog.querySelector('#index-status')
  const seen=new Map(),docs=[]
  async function build(){
    for(const [i,d] of c.docs.entries()){
      if(!form.isConnected||!dialog.open)return
      status.textContent='Indexing '+(i+1)+' of '+c.docs.length+'…'
      let digest='',rows=[],error=''
      try{
        const file=await getFile(c.id,d.id)
        const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
        digest=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
        if(!form.isConnected||!dialog.open)return
        rows=await layout(c,d)
      }catch(e){error=e.message}
      const duplicate=digest&&seen.get(digest)
      if(digest&&!duplicate)seen.set(digest,d.name)
      const kind=classify(d,rows[0]?.text||'')
      const info=[amount(rows.length,'page'),amount(rows.filter(needsReview).length,'page')+' to check',error].filter(Boolean)
      docs.push({...d,kind,pageCount:rows.length})
      form.firstElementChild.insertAdjacentHTML('beforeend','<fieldset><legend>'+esc(d.name)+'</legend><p>'+esc(info.join(' · '))+'</p>'+
        (duplicate?'<strong>Identical file · '+esc(duplicate)+'</strong>':'')+
        (c.archived?'<p>'+esc(kind)+'</p>':'<div class="index-controls"><select aria-label="Document type">'+types.map(t=>'<option '+(kind===t?'selected':'')+'>'+t+'</option>').join('')+'</select><input aria-label="File name" required maxlength="240" value="'+esc(d.name)+'"><button type="button">Suggest name</button></div>')+'</fieldset>')
      const entry=form.firstElementChild.lastElementChild
      if(!c.archived)entry.querySelector('button').onclick=()=>{
        entry.querySelector('input').value=entry.querySelector('select').value+' '+String(i+1).padStart(2,'0')+'.'+d.name.split('.').pop()
      }
    }
    status.textContent='Check suggested types and names. Identical files are kept separately.'
    if(!c.archived)form.insertAdjacentHTML('beforeend','<button class="primary" type="submit">Save index</button>')
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(docs.length!==c.docs.length)return
    const names=new Set()
    try{
      const next=docs.map((d,i)=>{
        const entry=form.querySelectorAll('fieldset')[i]
        const name=entry.querySelector('input').value.trim(),key=name.toLowerCase()
        if(!name.includes('.')||!name.split('.')[0]||/[\\/\x00-\x1f]/.test(name)||key.split('.').pop()!==d.name.toLowerCase().split('.').pop())throw Error('Use a file name with the original extension.')
        if(names.has(key))throw Error('Give each file a different name.')
        names.add(key)
        return {...d,originalName:d.originalName||d.name,name,kind:entry.querySelector('select').value}
      })
      await commit({...c,docs:next})
    }catch(e){form.querySelector('#error').textContent=e.message}
  }
  build().catch(e=>{status.textContent=e.message})
}
