import {identity,vault} from './session.js'
import {invoke} from './native.js'
import {esc,top} from './desk.js'
import {items,link} from './matter-data.js'
import {dateLabel} from './model.js'
import {wallTime} from './reminder-time.js'
import {labels} from './delivery.js'
import {confirmBox} from './firm.js'

const names={email:'Email',whatsapp:'WhatsApp'}
const fallbackStates=['failed','rejected','bounced','canceled','unconfirmed']
const other=channel=>channel==='email'?'whatsapp':'email'
const option=(value,text)=>`<option value="${esc(value)}">${esc(text)}</option>`
const address=(channel,row)=>row.to?(channel==='email'?'':'+')+row.to:''
const missing=channel=>channel==='email'?'Add an email address in Parties.':'Add a phone number with + and country code in Parties.'

export function mountClientReminders(host,cases,modal){
  host.innerHTML=top('Client reminders','<a class="cause-link" href="#diary">← Court diary</a>')+`<div class="practice-body">
    <div class="cause-bar"><div><h1>Client reminders</h1><small>Upcoming hearings · India time (IST)</small></div>
      <label class="cause-tick"><input type="checkbox" data-private>Include private cases</label></div>
    <div data-fields class="notice-fields"><label>Hearing<select data-hearing></select></label>
      <label>Recipient<select data-recipient></select></label></div>
    <div class="cause-buttons" data-links></div>
    <div role="status" aria-live="polite"></div>
    <div data-notice></div></div>`
  const $=selector=>host.querySelector(selector)
  const hearing=$('[data-hearing]'),recipient=$('[data-recipient]'),notice=$('[data-notice]'),status=$('[role=status]')
  let generation=0,busy=false
  function list(){
    const now=wallTime(Date.now(),'ist')
    const rows=cases.filter(c=>!c.archived&&!c.expiresAt&&c.date&&(!c.confidential||$('[data-private]').checked)
      &&(c.date+'T'+(c.time||'23:59'))>=now).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
    hearing.innerHTML=option('',rows.length?'Choose a hearing':'No upcoming hearings')+
      rows.map(c=>option(c.id,[dateLabel(c.date),c.time||'Time pending',c.title].join(' · '))).join('')
    hearing.disabled=!rows.length
    choose()
  }
  function choose(){
    const c=cases.find(x=>x.id===hearing.value)
    const people=c?items(c,'people').filter(p=>['Client','Represented party'].includes(p.role)):[]
    recipient.innerHTML=option('',c&&!people.length?'No clients in Parties':'Choose a recipient')+
      people.map(p=>option(p.id,p.title+' · '+p.role)).join('')
    recipient.disabled=!people.length
    $('[data-links]').innerHTML=c?`<a class="cause-link" href="${esc(link(c,'people'))}">Manage parties →</a>`:''
    recipient.onchange=()=>load(c,people.find(p=>p.id===recipient.value))
    recipient.onchange()
  }
  async function load(c,p,note=''){
    const ticket=++generation
    status.textContent=note
    notice.replaceChildren()
    if(!p){
      status.textContent=c?'Only clients and represented parties can receive a reminder.':'Select a hearing and a client to review the exact message before sending.'
      return
    }
    const scope={cid:c.id,pid:p.id,revision:c.revision,reminder:true}
    let view
    try{view=await vault('reminder_review',scope)}
    catch(e){if(ticket===generation)status.textContent=e.message;return}
    if(ticket!==generation||!host.isConnected)return
    const pending=view.email.pending||view.whatsapp.pending
    function controls(channel){
      const row=view[channel],prior=view[other(channel)].status
      const issue=!row.to?missing(channel):!row.from?(channel==='email'?'Configure a sender in Contacts.':'Connect WhatsApp Business first.'):''
      const canSend=view.upcoming&&!pending&&!issue&&(!prior||fallbackStates.includes(prior))&&(!row.status||row.retry)
      const label=row.retry?'Review retry':prior?'Review fallback':'Review '+names[channel]
      return `<div class="notice-option"><div><strong>${names[channel]}</strong>
          <small>${esc(address(channel,row))}${row.from?' · From '+esc(row.from):''}</small>
          ${issue?`<small>${issue}</small>`:''}
          ${row.status?`<small data-result="${channel}">${esc(labels[row.status]||row.status)} · ${esc(new Date(row.created*1000).toLocaleString('en-IN'))}${row.same?'':' · Previous details'}</small>`:''}
          </div><div class="cause-buttons">
          ${row.check?'<button data-refresh>Check delivery</button>':''}
          ${!row.from?`<a class="cause-link" href="${channel==='email'?'#contacts':'#connections//whatsapp'}">Set up →</a>`:''}
          ${canSend?`<button data-review="${channel}">${label}</button>`:''}
          </div></div>`
    }
    notice.innerHTML=`<section class="cause-group"><h2>Message preview</h2><div class="notice-message">${esc(view.body)}</div></section>
      ${pending?'<p class="cause-warning">A request may still be in progress. Wait 20 seconds, then <button data-reload>Refresh status</button></p>':''}
      <section class="cause-group"><h2>Delivery to ${esc(p.title)}</h2>${controls('email')}${controls('whatsapp')}</section>
      <p><small>${view.upcoming?'Each send needs your approval. Provider acceptance does not confirm delivery.':'This hearing time has passed.'}</small></p>`
    async function submit(data){
      if(busy||generation!==ticket||!host.isConnected)return
      busy=host.inert=true
      let feedback=''
      status.textContent=data.action==='check'?'Checking delivery…':'Sending…'
      try{
        const result=await invoke('hearing_mail',{token:identity.token,data:{...scope,...data}})
        feedback=labels[result.status]||'Review the latest status below.'
      }catch(e){feedback=e.message}
      finally{busy=host.inert=false}
      if(host.isConnected&&ticket===generation)await load(c,p,feedback)
    }
    const reload=$('[data-reload]')
    if(reload)reload.onclick=()=>load(c,p)
    const refresh=$('[data-refresh]')
    if(refresh)refresh.onclick=()=>submit({channel:'email',request:view.email.request,action:'check'})
    for(const button of notice.querySelectorAll('[data-review]')){
      button.onclick=()=>{
        const channel=button.dataset.review,row=view[channel],prior=view[other(channel)].status
        const tick=(name,text)=>`<label class="permission"><input type="checkbox" name="${name}" required>${text}</label>`
        modal('Review '+names[channel],`<strong>${esc(p.title)} · ${esc(address(channel,row))}</strong>
          <p>From ${esc(row.from)} via ${channel==='email'?'Resend':'WhatsApp Business'}</p>
          ${row.senderId?`<small>Business phone ID · ${esc(row.senderId)}</small>`:''}
          <div class="notice-message">${esc(view.body)}</div>
          ${row.retry?'<p>Retry with the same request ID and unchanged message. Check the sender first.</p>':''}
          ${prior?tick('fallback','I checked the previous '+names[other(channel)]+' attempt and approve using another channel. An unconfirmed message could still arrive.'):''}
          ${channel==='whatsapp'?tick('consent','The client opted in to WhatsApp and this conversation is eligible for a text message.'):''}
          ${confirmBox('Send this reminder now to the recipient above')}`,'Send reminder',async data=>{
            if(!data.confirmed||prior&&!data.fallback||channel==='whatsapp'&&!data.consent)return
            document.querySelector('dialog').close()
            await submit({action:'send',channel,confirmed:true,subject:view.subject,body:view.body,
              request:row.request,to:row.to,from:row.from,connection:row.connection,
              consent:!!data.consent,retry:!!row.retry,fallback:!!data.fallback,previous:prior})
          })
      }
    }
  }
  $('[data-private]').onchange=list
  hearing.onchange=choose
  list()
}
