import {identity} from './session.js'
import {invoke} from './native.js'
import {briefOptions} from './mobile-brief.js'
import {esc} from './desk-text.js'
import {seal,unseal,decode} from './exchange.js'
import {scheduleText} from './matter-data.js'
import {original} from './document-engine.js'
import {field,select,pair} from './matter-forms.js'

const request=data=>invoke('mobile_device',{token:identity.token,data})
const runtime=()=>document.querySelector('dialog[open]')
const fresh=(root)=>root.isConnected&&!!runtime()

async function pageImage(src){
  const image=new Image()
  image.src=src
  await image.decode()
  const ratio=Math.min(1,2048/Math.max(image.width,image.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(image.width*ratio)
  canvas.height=Math.round(image.height*ratio)
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  return canvas.toDataURL('image/jpeg',0.89)
}

function publish(c,version,call,modal,finish){
  const choices=briefOptions(c)
  const docs=c.docs.filter(d=>/\.(pdf|png|jpe?g)$/i.test(d.name))
  const header={title:c.title,court:c.court||'',number:c.number||'',hearing:scheduleText(c),fictional:!!c.sample}
  let page=null,job=0
  modal('Send a case update',`<div class="mobile-brief"><strong>${esc(c.title)}</strong>
    <p>${esc([header.number,header.court,header.hearing].filter(Boolean).join(' · '))}</p>
    <p>Replace this device’s brief with the heading, selected text and optional page below. An offline copy can remain on the device.</p>
    <div class="brief-picks">${choices.map((r,i)=>`<label><input name="p${i}" type="checkbox"><span><small>${esc(r.section)}</small>${esc(r.text)}<small>${esc(r.reference)}</small></span></label>`).join('')}</div></div>`+
    pair(select('doc','Optional file','',[['','None'],...docs.map(d=>[d.id,d.name])]),field('page','Page',1,'number','min="1" max="99999"'))+
    '<div data-page></div><label class="row"><input type="checkbox" name="checked" required>I reviewed the selection and destination.</label>',
    'Send encrypted update',async data=>{
      const items=choices.filter((_,i)=>data['p'+i])
      if((page||data.doc)&&(!page||page.id!==data.doc||page.index!==data.page))throw Error('Wait for a valid page preview.')
      if(!data.checked||(!items.length&&!page))throw Error('Choose at least one item or page.')
      const base=version
      const content={...header,items,version:base+1,created:new Date().toISOString(),page:page?{image:page.image,label:page.label}:null}
      const payload=await seal(await call('content_key'),'brief/'+call.id+'/'+(base+1),content)
      if(payload.length>6*1024*1024)throw Error('Update exceeds 6 MB. Choose less material.')
      if(!fresh(form))return
      const result=await call('publish',{payload,base})
      if(result.version!==base+1)throw Error('Refresh to check the latest version.')
      await finish('Update saved · version '+result.version+(result.notification?' · notification '+result.notification:''))
    })
  const form=runtime().querySelector('form'),box=form.querySelector('[data-page]')
  form.addEventListener('input',async e=>{
    const {doc,page:input}=form.elements
    if(e.target.name!=='checked')form.elements.namedItem('checked').checked=false
    if(![input,doc].includes(e.target))return
    const ticket=++job
    page=null
    box.replaceChildren()
    if(!doc.value)return
    const d=docs.find(r=>r.id===doc.value)
    if(e.target===doc)input.value=1
    const index=input.value
    if(!index||!input.validity.valid||(!/\.pdf$/i.test(d.name)&&index!=='1')){box.textContent='Check the page number.';return}
    box.textContent='Preparing preview…'
    try{
      const image=await pageImage(await original(c,d,Number(index)))
      if(ticket!==job||!fresh(form))return
      page={id:d.id,index,image,label:d.name+' · p. '+index}
      box.innerHTML=`<img class="device-page" alt="Page preview" src="${image}">`
      form.elements.namedItem('checked').checked=false
    }catch{if(ticket===job)box.textContent='Could not open this page. Check the file and page number.'}
  })
}

export function mountDevices(root,{cases,modal,run,notify,save,refresh},send=request){
  if(send===request&&!identity)return
  const panel=document.createElement('div')
  root.prepend(panel)
  const button=(host,label,fn)=>{
    const b=document.createElement('button')
    b.type='button'
    b.textContent=label
    b.onclick=()=>run(fn)
    host.append(b)
  }
  const finish=async text=>{
    if(!panel.isConnected)return
    runtime()?.close()
    notify(text)
    await list()
  }
  async function pairDevice(){
    const live=cases().filter(c=>!c.archived)
    if(!live.length)throw Error('Create an active case first.')
    modal('Pair a device',select('cid','Allow access to one case','',live.map(c=>[c.id,c.title+' · '+(c.number||c.court||'')]))+
      field('label','Device name','','text','required')+
      '<p>Use your organisation’s configured relay. Keep the QR private. The phone must show a confirmation code before you approve it.</p><label class="row"><input type="checkbox" name="checked" required>Pair this device with the selected case.</label>',
      'Create pairing code',async({cid,label,checked})=>{
        if(!checked||!live.some(c=>c.id===cid)||!label)throw Error('Confirm the case and device.')
        const form=runtime().querySelector('form')
        const {default:qr}=await import('./vendor/qr.js')
        let result
        try{result=await send({op:'create',cid,label,confirmed:true})}finally{await list()}
        if(!fresh(form))return
        const image=await qr.toDataURL(JSON.stringify(result),{width:340,margin:4})
        if(!fresh(form))return
        modal('Scan with Juriva',`<img class="device-page" alt="One-time pairing QR" src="${image}"><p>${esc(label)} · ${esc(result.origin)}</p>
          <p>Expires after five minutes. Scan only with your own device. Enter the six digits shown there.</p>`+codeField,
          'Approve device',async({code})=>{
            await send({op:'approve',id:result.id,code})
            await finish('Paired. Choose Device status to send an update.')
          })
        const dialog=runtime(),img=dialog.querySelector('img')
        const timer=setTimeout(()=>{if(img.isConnected)dialog.close()},300000)
        dialog.addEventListener('close',()=>{clearTimeout(timer);img.remove()},{once:true})
      })
  }
  const codeField='<label>Confirmation code<input name="code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6" autocomplete="one-time-code"></label>'
  async function review(c,call,item){
    const {payload}=await call('receive',{item})
    const file=await unseal(await call('content_key'),'scan/'+call.id+'/'+item,payload)
    if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(file.image)||!Number.isSafeInteger(file.version))throw Error('Invalid scan.')
    const image=await pageImage(file.image)
    const existing=c.docs.find(d=>d.id===item)
    if(!panel.isConnected)return
    modal('Review mobile scan',`<p>${esc(c.title)} · ${esc(c.number||c.court)} · from version ${file.version}</p>
      <img class="device-page" alt="Incoming scan" src="${image}">
      ${existing?'<p>Already imported. Clear the relay copy.</p>':field('name','File name','Scan '+item.slice(0,8),'text','required')}`,
      existing?'Clear relay copy':'Import to this case',async data=>{
        if(!existing){
          if(!data.name||data.name.length>165||/[\\/:]/.test(data.name))throw Error('Check the file name.')
          const name=data.name+'.jpg'
          if(c.docs.some(d=>d.name.toLowerCase()===name.toLowerCase()))throw Error('That file name already exists.')
          const blob=new Blob([decode(image.split(',')[1])],{type:'image/jpeg'})
          await save({...c,docs:[{id:item,name,size:blob.size,scan:Date.now()},...c.docs]},[[item,blob]])
          await refresh()
        }
        try{await call('ack',{item})}catch{return finish('Imported locally. Refresh to clear the relay copy.')}
        return finish('Scan imported and relay copy cleared')
      })
  }
  async function list(){
    const devices=await send({op:'list'})
    if(!panel.isConnected)return
    panel.innerHTML='<h3>Paired devices</h3><p>Share selected material with one phone or tablet at a time. Revoke devices before removing this account.</p>'
    button(panel,'Pair device',pairDevice)
    for(const d of devices){
      const c=cases().find(c=>c.id===d.cid)
      const call=(op,extra)=>send({id:d.id,cid:d.cid,op,...extra})
      call.id=d.id
      const row=document.createElement('section')
      row.innerHTML=`<p><strong>${esc(d.label)}</strong> · ${esc(c?.title||'Unavailable case')} · ${esc(d.origin)}</p>`
      panel.append(row)
      const detail=document.createElement('div')
      button(row,'Device status',async()=>{
        const state=await call('status')
        detail.replaceChildren()
        if(state.gone){detail.textContent='Expired or removed. Choose Revoke to forget this link.';return}
        if(!state.approved){
          detail.textContent=state.claimed?'Waiting for confirmation.':'Waiting for a scan.'
          if(state.claimed)button(detail,'Confirm code',()=>modal('Check device',codeField,'Approve device',async({code})=>{
            await call('approve',{code});await finish('Device paired')
          }))
          return
        }
        detail.textContent='Approved · version '+state.version+' · '+state.items.length+' incoming'
        if(!c||c.archived)return
        button(detail,'Send update',()=>publish(c,state.version,call,modal,finish))
        for(const item of state.items)button(detail,'Review scan '+item.slice(0,6),()=>review(c,call,item))
      })
      button(row,'Revoke',()=>modal('Revoke device',`<p>Remove ${esc(d.label)} and delete outstanding scans and snapshots from the relay? Offline copies may remain until the device reconnects.</p>`,'Revoke device',async()=>{
        if(!(await call('revoke')).revoked)throw Error('Revocation unconfirmed. Try again.')
        await finish('Revoked')
      }))
      row.append(detail)
    }
  }
  list().catch(e=>{panel.textContent=e.message})
}
