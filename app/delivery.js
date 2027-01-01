import {identity,vault} from './session.js'
import {invoke} from './native.js'
import {esc} from './desk.js'
import {field} from './matter-forms.js'

export async function mailSettings(modal,notify){
  const current=await vault('mail_settings')
  if(location.hash!=='#contacts')return
  modal('Email settings',`<p>Optional · Send through Resend and check delivery in Updates & receipts. Use a verified sender and a key with send and read access. Only confirmed messages leave Juriva.</p>
    ${field('sender','Sender address',current||'','email','required autocomplete="off"')}
    ${field('apiKey','Resend API key','','password','required autocomplete="new-password"')}
    <p>Stored in this account’s encrypted vault on this Mac. Excluded from exports and case sharing.</p>
    ${current?'<button type="button" class="flat" id="forget-mail">Disconnect sender</button>':''}`,'Save sender',async data=>{
      await vault('mail_config',data)
      document.querySelector('dialog').close()
      notify('Sender saved. Delivery is checked after sending.')
    })
  const remove=document.querySelector('#forget-mail')
  if(remove)remove.onclick=async()=>{
    try{
      await vault('mail_remove')
      document.querySelector('dialog').close()
      notify('Sender disconnected')
    }catch(e){notify(e.message)}
  }
}
const waiting=['accepted','sent','delivery_delayed','scheduled','queued']
export const labels={accepted:'Accepted by provider',sent:'Sent · awaiting delivery',delivered:'Delivered to mail server',
  opened:'Open event reported',clicked:'Click event reported',bounced:'Bounced',failed:'Delivery failed',
  suppressed:'Suppressed',delivery_delayed:'Delayed',unconfirmed:'Delivery unconfirmed',queued:'Queued',
  rejected:'Rejected · check sender and recipient',complained:'Complaint received',canceled:'Cancelled',scheduled:'Scheduled'}

export function watchMail(root,c,person,hearing){
  const dialog=root.closest('dialog')
  const params={cid:c.id,pid:person.id}
  if(hearing)Object.assign(params,{hearing:hearing.id,revision:c.revision})
  const input=dialog.querySelector('[name=message]')
  const recipient=(person.email||'').trim().toLowerCase()
  const active=()=>dialog.open&&root.isConnected
  let sender='',messages=[],draft=null,busy=false,timer,attempt=0
  const history=()=>vault('mail_history',params)
  const automatic=()=>messages.find(m=>waiting.includes(m.status)&&m.from===sender)
  const stamp=t=>new Date(t*1000).toLocaleString('en-IN')
  function render(note=''){
    if(!active())return
    clearTimeout(timer)
    const oldest=messages.find(m=>m.status==='unconfirmed'&&m.to===recipient&&m.from===sender&&Date.now()/1000-m.created<23*3600)
    root.innerHTML=`<h3>Delivery</h3>
      ${!sender?'<p>Connect Resend in Contacts → Email settings to track delivery.</p>':
      !recipient?'<p>Add the recipient’s email in Parties first.</p>':
      draft?`<div class="delivery-review"><p>From ${esc(sender)}<br>To ${esc(draft.to)}</p>
        <strong>${esc(draft.subject)}</strong><div class="copy">${esc(draft.body)}</div>
        <p>Send this text and the addresses to Resend? No attachments are included.</p>
        <button type="button" class="primary" data-mail="send">Confirm and send</button>
        <button type="button" data-mail="cancel">Back</button></div>`:
      hearing&&messages.length?`<p>This hearing already has a delivery record for this client. Use Updates &amp; receipts for a separate correction.</p>
        ${oldest?'<button type="button" data-mail="retry">Review unconfirmed retry</button>':''}`:
      `<button type="button" data-mail="review">Review email</button>
        ${oldest?'<button type="button" data-mail="retry">Review unconfirmed retry</button>':''}`}
      ${messages.length?`<p>Provider delivery and client acknowledgement are recorded separately.</p>
        ${messages.map((m,index)=>`<div class="delivery-item"><span>${esc(labels[m.status]||m.status)}<small>${esc(stamp(m.created))} · ${m.to===recipient?'Current address':'Previous address'}</small></span>
        ${m.provider&&m.from===sender?`<button type="button" class="flat" data-mail="check" data-index="${index}">Refresh</button>`:''}</div>`).join('')}`:''}
      <p class="delivery-feedback">${esc(note)}</p>`
    if(!draft&&automatic()&&attempt<10)timer=setTimeout(()=>update('check',automatic()),Math.min(30000,2500*2**attempt))
  }
  async function update(action,message){
    if(!active()||busy||!message)return
    busy=true
    clearTimeout(timer)
    root.querySelectorAll('button').forEach(b=>b.disabled=true)
    let info=action==='send'?'Sending…':'Checking delivery…'
    root.querySelector('.delivery-feedback').textContent=info
    try{
      const data={...params,action,request:message.request}
      if(action==='send')Object.assign(data,message,{confirmed:true})
      await invoke('hearing_mail',{token:identity.token,data})
      info=''
    }catch(e){info=e.message}
    try{messages=await history()}catch(e){info=e.message}
    if(action==='send'){draft=null;attempt=0;input.readOnly=false}
    else attempt++
    busy=false
    render(info)
  }
  root.onclick=event=>{
    const b=event.target.closest('[data-mail]')
    if(!b||busy)return
    const act=b.dataset.mail
    if(act==='check')return update('check',messages[Number(b.dataset.index)])
    if(act==='send')return update('send',draft)
    if(act==='cancel')draft=null
    if(act==='review'){
      if(!input.value.trim())return render('Write a message first.')
      draft={to:recipient,from:sender,subject:'Hearing update · '+(c.number||c.title),body:input.value.trim(),request:hearing?undefined:crypto.randomUUID()}
    }
    if(act==='retry'){
      const m=messages.find(m=>m.status==='unconfirmed'&&m.to===recipient&&m.from===sender)
      if(m)draft={retry:true,to:m.to,from:m.from,subject:m.subject,body:m.body,request:m.request}
    }
    input.readOnly=!!draft
    render()
  }
  dialog.addEventListener('close',()=>clearTimeout(timer),{once:true})
  Promise.all([vault('mail_settings'),history()]).then(([from,rows])=>{
    sender=from;messages=rows;render()
  }).catch(e=>render(e.message))
}
