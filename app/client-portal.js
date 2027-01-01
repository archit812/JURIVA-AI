import {requestView,requestAction} from './document-requests.js'
import {encode,decode,seal,unseal,attachment} from './exchange.js'
import {select} from './matter-forms.js'
import {native,invoke} from './native.js'
import {describe,today} from './model.js'
import {items} from './matter-data.js'
import {esc} from './desk-text.js'
import {getFile} from './store.js'

export function portalView(c,cases,{group,button,line}){
  return requestView(c,{group,button,line})+group('Updates & approvals',`<p>Create an encrypted page with the recipient’s name, message and optional document. Share the access key separately. Anyone with both can open the page and reply. Verify the sender independently before accepting a reply.</p>
    ${c.archived?'':button('create','New request')}`)+
    group('Requests & responses',(c.exchanges||[]).map(r=>line(r.recipient+' · '+r.kind,
      [r.date,r.message,r.name,r.reply&&[r.reply.date,r.reply.decision,r.reply.note,r.reply.name].filter(Boolean).join(' · '),r.closed&&'Closed without reply'].filter(Boolean).join('\n'),
      c.archived||r.reply||r.closed?'':button('export','Save page',r.id)+button('key','Access key',r.id)+button('import','Review response',r.id)+button('close','Close',r.id))).join('')||'<p>No requests yet.</p>')
}
async function download(payload){
  if(native)return invoke('portal_page',{payload})
  const [page,script]=await Promise.all(['./client.html','./exchange.js'].map(async path=>{
    const res=await fetch(path)
    if(!res.ok)throw Error('Portal template unavailable.')
    return res.text()
  }))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([page.replace('/*EXCHANGE*/',()=>script).replace('PAYLOAD',()=>payload)],{type:'text/html'}))
  link.download='Juriva client.html'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
export async function portalAction(key,id,ctx){
  if(key.startsWith('docs-'))return requestAction(key,id,ctx,download)
  const {c,modal,save,required,close,host,notify}=ctx
  if(c.archived)throw Error('Restore the case first.')
  const rows=c.exchanges||[]
  if(key==='create'){
    const contacts=items(c,'people').filter(p=>['Client','Represented party'].includes(p.role))
    if(!contacts.length)throw Error('Add a client in Parties first.')
    return modal('New request',select('recipient','Recipient','',contacts.map(p=>[p.id,p.title]))+
      select('kind','Purpose','Case update',['Case update','Approval'])+
      required('message','Message','','textarea')+select('document','Optional attachment','',[['','None'],...c.docs.filter(d=>d.size<=5242880&&/\.(pdf|png|jpe?g|txt)$/i.test(d.name)).map(d=>[d.id,d.name])])+
      '<p>Save the page after creating this request. Send the key through a different channel.</p>','Create request',data=>{
        const recipient=contacts.find(p=>p.id===data.recipient)?.title
        if(!recipient||!data.message)throw Error('Check the recipient and message.')
        const row={...data,id:crypto.randomUUID(),date:today(),recipient,name:c.docs.find(d=>d.id===data.document)?.name||'',key:encode(crypto.getRandomValues(new Uint8Array(32)))}
        return save({...c,exchanges:[row,...rows]})
      })
  }
  const r=rows.find(x=>x.id===id)
  if(!r?.key||r.reply||r.closed)throw Error('Request is no longer open.')
  if(key==='key')return modal('Access key',`<pre class="work-preview">${esc(r.key)}</pre><p>Share separately with ${esc(r.recipient)}.</p>`,'Done',close)
  if(key==='export'){
    const {kind,recipient,message}=r
    const blob=r.document&&await getFile(c.id,r.document)
    if(r.document&&!blob)throw Error('Attachment unavailable. Create a new request.')
    const file=blob?await attachment(new File([blob],r.name)):null
    const payload=await seal(r.key,'request',{id,kind,recipient,message,file})
    if(host.isConnected&&await download(payload))notify('Client page saved')
    return
  }
  function finish(fields,doc,file){
    const exchanges=rows.map(x=>x===r?{...r,key:'',...fields}:x)
    return save({...c,exchanges,docs:doc?[...c.docs,doc]:c.docs},doc?[[doc.id,file]]:[])
  }
  if(key==='close')return modal('Close request?','<p>This stops response imports. It cannot revoke a page already shared.</p>','Close request',()=>finish({closed:true}))
  if(key==='import'){
    modal('Review response','<label>Encrypted response<input type="file" accept=".txt" required></label><p>Verify the sender. An approval here is not a digital signature.</p><pre class="work-preview"></pre>','Accept response',()=>{
      if(!review)throw Error('Choose a valid response and review it first.')
      return finish(...review)
    })
    let review,version=0
    const form=document.querySelector('dialog[open] form')
    const input=form.querySelector('[type=file]'),preview=form.querySelector('pre')
    input.onchange=async()=>{
      const current=++version
      review=null
      preview.textContent='Checking…'
      try{
        const text=input.files[0]
        if(!text||text.size>10*1024*1024)throw Error('Choose a response up to 10 MB.')
        const {decision,note,file}=await unseal(r.key,'reply/'+r.id,(await text.text()).trim())
        if(version!==current)return
        if(!['Acknowledged','Changes requested',...(r.kind==='Approval'?['Approved']:[])].includes(decision)||typeof note!=='string'||note.length>4000)
          throw Error('Invalid response.')
        let doc,upload
        if(file){
          if(typeof file.name!=='string'||file.name.length>180||/[\\/:\u0000-\u001f\u202a-\u202e]/.test(file.name))throw Error('Invalid attachment name.')
          upload=new File([decode(file.data)],file.name)
          await attachment(upload)
          doc=describe(upload)
        }
        if(version!==current)return
        preview.textContent=[decision,note,doc?.name].filter(Boolean).join('\n')
        review=[{reply:{decision,note,name:doc?.name||'',date:today()}},doc,upload]
      }catch(e){if(version===current)preview.textContent=e.message}
    }
  }
}
