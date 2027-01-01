import {encode,seal,unseal} from './exchange.js'
import {invoke} from './native.js'
import {identity} from './session.js'
import {esc} from './desk-text.js'
import {today} from './model.js'
import {confirmBox} from './firm.js'

const roles=['client','staff']
const access=(r,role)=>role==='staff'?r.online.staff.key:r.key
const staffCopy=r=>({id:r.id,label:r.online.staff.label,items:r.items.filter(x=>x.mode!=='digital')
  .map(x=>({id:x.id,title:x.title,mode:'original',paper:x.paper&&{date:x.paper.date}}))})
const received=(r,role,ticket)=>role==='staff'?r.items.some(x=>x.paper?.ticket===ticket):r.responses.some(x=>x.id===ticket)
const timestamp=sec=>esc(new Date(sec*1000).toLocaleString())
const action=(op,text,role,ticket='')=>`<button type="button" data-portal="${op}" data-role="${role}" data-ticket="${esc(ticket)}">${text}</button>`

export async function onlineRequest(ctx,r,client,update,clientCopy,reviewUploads){
  const {c,modal,close,host,notify,run}=ctx
  const {token,email}=identity
  const call=(op,role,extra={},revision=c.revision)=>invoke('document_portal',{token,
    data:{cid:c.id,revision,op,scope:r.id,role,confirmed:true,...extra}})
  let origin
  try{origin=(await call('status','client')).origin}
  catch(e){
    if(!host.isConnected||!e.message.includes('Online portal unavailable'))throw e
    return modal('Connect your practice portal',`<p>${esc(e.message)}</p>
      <p>Until setup is complete, choose Save client page, share its key separately and use Review uploads for the reply.</p>`,'Done',close)
  }
  if(!host.isConnected)return
  if(r.online&&origin!==r.online.origin)throw Error('Reconnect to the original portal to manage this request.')
  const online=r.online||{origin}
  const active=roles.filter(role=>online[role])
  const phone=client?.phone?.replace(/[ ()-]/g,'')
  const sync=async(row,role,revision)=>{
    const snapshot=await seal(access(row,role),'online/'+role,role==='staff'?staffCopy(row):clientCopy(row))
    const result=await call('sync',role,{snapshot},revision)
    // A previous save may have succeeded while its acknowledgement was offline.
    for(const entry of result.history){
      if(entry.state==='pending'&&received(row,role,entry.ticket)){
        await call('accept',role,{ticket:entry.ticket},revision)
        entry.state='accepted'
      }
    }
    return result
  }
  const saveReview=async(patch,files)=>{
    await update(patch,files)
    try{
      await Promise.all(active.map(role=>sync({...r,...patch},role,c.revision+1)))
    }catch{notify('Saved locally. Reopen Online portal to finish syncing receipts.')}
  }
  const present=(role,row,result)=>{
    const help=result.registered?'Existing account. Use the current password.':'One-time invitation · expires in 24 hours. Previous unused invitations have been replaced.'
    const state={accepted:'SMS accepted by provider. Delivery unconfirmed.',rejected:'SMS rejected.',unconfigured:'SMS unavailable.',unconfirmed:'Delivery unconfirmed. Check before resending.'}
    modal(role==='staff'?'Staff access':'Client access',`<strong>${esc(state[result.sms]||'Private link')}</strong>
      <pre class="work-preview" data-url>${esc(result.url)}</pre><p>${help}</p>
      <p>Share this key separately with ${esc(role==='staff'?row.online.staff.label:row.recipient)}.</p>
      <pre class="work-preview" data-key>${esc(access(row,role))}</pre>`,'Done',close)
  }
  function enable(role){
    const staff=role==='staff'
    const content=staff?'<label>Staff name<input required name="label" maxlength="100"></label><p>This account can see the paper checklist and submit physical receipts for your review. It cannot see uploads or client notes.</p>':
      `<p>Publish the checklist, instructions and receipt details for ${esc(r.recipient)}. Uploaded files need your approval before entering the case.</p>`
    const copy=staff?r.items.filter(x=>x.mode!=='digital'):r.items
    modal(staff?'Delegate originals':'Enable client access',content+`<p>${esc(copy.map(x=>x.title).join(' · '))}</p>
      <p>Encrypted on this Mac. Each sync renews access for 30 days at ${esc(origin)}. Revoke to remove pending submissions.</p>`+
      confirmBox('I reviewed the shared items and have permission to invite this person'),'Create invitation',async data=>{
        if(!data.confirmed||staff&&!data.label)throw Error('Check the recipient and confirm permission.')
        const next={...online,[role]:staff?{label:data.label,key:encode(crypto.getRandomValues(new Uint8Array(32)))}:true}
        const row={...r,online:next}
        await update({online:next})
        try{
          await sync(row,role,c.revision+1)
          const result=await call('invite',role,{},c.revision+1)
          if(identity?.token===token&&location.hash===path)present(role,row,result)
        }catch(e){notify('Saved locally. Reopen Online portal to retry. '+e.message)}
      })
  }
  async function review(role,ticket){
    const {body}=await call('fetch',role,{ticket})
    if(!host.isConnected)return
    if(role==='client')return reviewUploads(c,r,modal,saveReview,{ticket,file:new File([body],'submission.txt')})
    const reply=await unseal(online.staff.key,'originals/'+r.id,body)
    if(!host.isConnected)return
    const receipts=new Map()
    if(reply.id!==ticket||!Array.isArray(reply.originals)||!reply.originals.length||reply.originals.length>12)
      throw Error('Invalid staff submission.')
    for(const entry of reply.originals){
      const item=r.items.find(x=>x.id===entry?.id)
      if(!item||item.mode==='digital'||item.paper||receipts.has(item.id)||typeof entry.reference!=='string'||
        !entry.reference.trim()||entry.reference.length>160)throw Error('Invalid or already recorded original.')
      receipts.set(item.id,{reference:entry.reference.trim(),date:today(),by:email,confirmed:true,delegate:online.staff.label,ticket})
    }
    const items=r.items.map(x=>receipts.has(x.id)?{...x,paper:receipts.get(x.id)}:x)
    modal('Review originals',`<p>Submitted by ${esc(online.staff.label)} · Confirmed on ${today()}</p>`+
      items.filter(x=>receipts.has(x.id)).map(x=>`<strong>${esc(x.title)}</strong><p>${esc(x.paper.reference)}</p>`).join('')+
      confirmBox('I verified physical receipt and the storage references'),'Accept originals',data=>{
        if(!data.confirmed)throw Error('Verify the originals first.')
        return saveReview({items})
      })
  }
  const path=location.hash
  async function handle({portal:op,role,ticket}){
    if(!host.isConnected)return
    if(op==='enable')return enable(role)
    if(op==='revoke')return modal('Revoke '+role+' access?',`<p>Deletes this account, receipt history and any unreviewed submissions. Saved case records and offline copies remain.</p>`,'Revoke access',async()=>{
      await call('revoke',role)
      const next={...online}
      delete next[role]
      await update({online:roles.some(x=>next[x])?next:undefined})
    })
    if(op==='review')return review(role,ticket)
    if(op==='reject')return modal('Decline submission?','<p>This removes the pending files or receipts and marks the submission declined.</p>','Decline submission',async()=>{
      await call('reject',role,{ticket})
      close()
      notify('Submission declined')
    })
    if(op==='invite'){
      const result=await call('invite',role)
      if(host.isConnected)present(role,r,result)
    }
    if(op==='sms')return modal('Send SMS?',`<strong>${esc(r.recipient)} · ${esc(phone)}</strong>
      <p>Send a private portal link through Twilio. The message excludes the access key and document titles. This replaces unused links. Messaging charges may apply.</p>`+
      confirmBox('I checked this number and have consent to send this SMS'),'Send SMS',async data=>{
        if(!data.confirmed)throw Error('Confirm SMS permission first.')
        const result=await call('sms',role,{phone,consent:true})
        if(host.isConnected)present(role,r,result)
      })
  }
  const sections=[]
  for(const role of roles){
    const staff=role==='staff'
    if(!online[role]){
      if(client&&(!staff||r.items.some(x=>x.mode!=='digital'&&!x.paper)))sections.push(action('enable',staff?'Delegate originals':'Enable client access',role))
      continue
    }
    const label=staff?online.staff.label:r.recipient
    let html=`<strong>${staff?'Staff':'Client'} · ${esc(label)}</strong>`
    if(client){
      try{
        const result=await sync(r,role,c.revision)
        html+=`<p>${result.registered?'Registered':'Awaiting sign-up'} · Expires ${timestamp(result.expires)}</p>`+
          action('invite',result.registered?'Show sign-in link':'Replace invitation',role)
        if(!staff)html+=/^\+[1-9]\d{6,14}$/.test(phone)?action('sms','Send SMS',role):'<p>Add a phone number with + and country code in Parties for SMS.</p>'
        for(const entry of result.history){
          html+=`<p>${esc(entry.ticket.slice(0,8))} · ${timestamp(entry.submitted)} · ${esc(entry.state)}</p>`
          if(entry.state==='pending')html+=action('review','Review '+(staff?'originals':'uploads'),role,entry.ticket)+action('reject','Decline',role,entry.ticket)
        }
      }catch(e){html+=`<p>${esc(e.message)}</p>`}
    }else html+='<p>Recipient changed. Revoke this account.</p>'
    sections.push(html+action('revoke','Revoke '+role,role))
  }
  if(!host.isConnected)return
  modal('Online portal',`<p>${esc(origin)} · Open this panel to sync saved receipts and check for submissions.</p>${sections.join('<hr>')}`,'Done',close)
  for(const btn of document.querySelectorAll('dialog[open] [data-portal]'))btn.onclick=()=>run(()=>handle(btn.dataset))
}
