import {deadline} from './deadline.js'
import {clientMessage} from './hearing-outcome.js'
import {linkPerson} from './client-link.js'
import {parseStatus,verifyMatch} from './ecourts.js'
import {mailSettings,watchMail} from './delivery.js'
import {esc,top} from './desk.js'
import {identity} from './session.js'
import {demoMode} from './store.js'
import {native,invoke} from './native.js'
import {today,dateLabel} from './model.js'
import {scheduleText,items,link,change,tasksFor} from './matter-data.js'
import {field,pair,select,editEntry} from './matter-forms.js'

const $=s=>document.querySelector(s)
export const tool=(key,label,c={},r={})=>`<button type="button" class="flat" data-practice="${key}" data-cid="${esc(c.id)}" data-row="${esc(r.id)}">${esc(label)}</button>`
export const shareButton=()=>identity&&!demoMode?tool('share','Share case'):''
export function team(c,cases){
  const names=[...new Set(cases.filter(x=>!x.confidential&&x.team).map(x=>x.team))]
  return pair(field('team','Assigned team',c?.team,'text','list="teams"')+`<datalist id="teams">${names.map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>`,field('members','Team members',c?.members))
}
export function recent(c){
  const events=[...(c.activity||[])]
  return `<details class="recent-work"><summary>Recent activity${c.team?' · '+esc(c.team):''}</summary>
    ${c.members?`<p>Team · ${esc(c.members)}</p>`:''}
    ${events.slice(0,12).map(x=>`<p>${esc(x.label)} <small>${esc(new Date(x.at).toLocaleString('en-IN'))}</small></p>`).join('')||'<p>New edits will appear here.</p>'}</details>`
}
const needsOutcome=c=>!c.archived&&c.date&&(c.date<today()||c.date===today()&&(!c.time||c.time<=new Date().toTimeString().slice(0,5)))
export const prompt=c=>needsOutcome(c)?`<div class="next-listing"><span>Hearing on ${dateLabel(c.date)} · Update the outcome when ready</span>${tool('outcome','Update hearing',c)}</div>`:''
export function daily(live){
  const scans=live.flatMap(c=>c.docs.filter(d=>d.scan).map(d=>({c,d}))).sort((a,b)=>b.d.scan-a.d.scan).slice(0,6)
  const limits=tasksFor(live).filter(({t})=>t.category==='Limitation date')
  const due=live.filter(needsOutcome)
  return `<section class="block day-tools">
    <div class="row"><h2>Daily review</h2><div class="day-actions">${live.length?tool('limit','Add limitation')+tool('calculate','Calculate deadline')+tool('scan','Scan document'):''}<a href="#tools">All tools →</a></div></div>
    ${due.map(c=>`<div class="row"><a href="${link(c,'hearings')}">${esc(c.title)} · ${dateLabel(c.date)}</a>${tool('outcome','Update hearing',c)}</div>`).join('')}
    <h3>Limitation dates</h3>
    ${limits.map(({c,t})=>`<a href="${link(c,'tasks')}">${esc(c.title)} · ${esc(t.title)} · ${dateLabel(t.date)}</a>`).join('')||'<p>No open limitation dates.</p>'}
    <h3>Recent scans</h3>
    ${scans.map(({c,d})=>`<a href="#case/${c.id}/documents">${esc(d.name)} · ${esc(c.title)}</a>`).join('')||'<p>No scans filed yet.</p>'}
  </section>`
}
export function alerts(cases,origin){
  const visible=cases.filter(c=>!c.archived&&(origin?origin==='/'+c.id:!c.confidential))
  const week=today(6)
  const entries=visible.filter(c=>c.date&&c.date<=week&&(c.date>=today()||needsOutcome(c)))
    .map(c=>({c,label:needsOutcome(c)?'Record hearing outcome':'Hearing',url:link(c,'hearings'),date:c.date,time:c.time}))
  for(const {c,t} of tasksFor(visible)){
    if(t.date&&t.date<=week)entries.push({c,label:t.title,url:link(c,'tasks'),date:t.date,time:t.time})
  }
  entries.sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
  return `<a href="#tools${origin}">← All tools</a><h1>Notifications</h1>
    <section class="block agenda"><h2>Pending and next seven days</h2>
      ${entries.map(r=>`<a href="${r.url}"><span>${esc(r.label)}<em>${esc(r.c.title)}</em></span><span>${dateLabel(r.date)} ${esc(r.time)}</span></a>`).join('')||'<p>No pending hearings or tasks in this period.</p>'}
    </section>`
}
export function remind(getCases,notify){
  let seen=new Set()
  function check(){
    if(document.hidden||$('dialog[open]')||$('#status')?.textContent)return
    const now=Date.now(),rows=getCases().filter(c=>!c.archived)
    const pending=[],current=new Set()
    function add(key,label){
      current.add(key)
      if(!seen.has(key)){seen.add(key);pending.push(label)}
    }
    for(const c of rows){
      if(!c.date)continue
      const delta=Date.parse(c.date+'T'+(c.time||'09:00'))-now
      const id=JSON.stringify(['listing',c.id,c.date,c.time])
      if(c.date===today()&&(!c.time||delta>0&&delta<=1800000))add(id,'Hearing · '+c.title+' · '+(c.time||'All day'))
      if(needsOutcome(c)&&c.date>=today(-7))add('post'+id,'Record hearing outcome · '+c.title)
    }
    for(const {c,t} of tasksFor(rows)){
      if(t.date!==today())continue
      const minutes=t.time?(Date.parse(t.date+'T'+t.time)-now)/60000:0
      if(minutes<=30)add(JSON.stringify(['task',c.id,t.id,t.date,t.time]),(t.time?'Due '+t.time:'Due today')+' · '+t.title)
    }
    // Keep only currently due alerts. Reinstating a cancelled slot can alert again.
    seen=current
    if(pending.length)notify(pending.length===1?pending[0]:pending.length+' reminders · Open Court diary')
  }
  setTimeout(check,1500)
  setInterval(check,30000)
  window.addEventListener('focus',check)
}
export function directory(cases){
  const rows=cases.filter(c=>!c.confidential&&!c.archived).flatMap(c=>items(c,'people').map(p=>({c,p})))
    .sort((a,b)=>a.p.title.localeCompare(b.p.title))
  return top('Contacts',identity&&!demoMode?tool('sender','Email settings'):'')+`<div class="practice-body"><h1>Contacts</h1>
    <input id="find-contact" type="search" placeholder="Find by name, role or case" aria-label="Find contact">
    <section class="block">${rows.map(({c,p})=>`<article class="contact-line" data-match="${esc([p.title,p.role,c.title].join(' '))}">
      <div><strong>${esc(p.title)}</strong><p>${esc(p.role)}${p.contactId?' · Linked':''} · <a href="${link(c,'people')}">${esc(c.title)}</a></p></div>
      <div><a href="#practice/${esc(c.id)}/clients">Client history</a> ${tool('client','Updates & receipts',c,p)}${tool('reuse','Link to case',c,p)}</div></article>`).join('')}
      <p id="empty-contacts" ${rows.length?'hidden':''}>No matching contacts. Add parties inside a case.</p></section>
      <p>Private and archived folders stay out of this directory.</p></div>`
}
export function filterContacts(q){
  const rows=[...document.querySelectorAll('.contact-line')]
  for(const row of rows)row.hidden=!row.dataset.match.toLowerCase().includes(q.toLowerCase().trim())
  $('#empty-contacts').hidden=rows.some(r=>!r.hidden)
}

export const lookup=()=>`<details class="record-more"><summary>Look up on eCourts</summary>
  <p>Search by CNR or case number and complete the official CAPTCHA. Review the returned fields here before saving. You can also paste the case status or enter details manually.</p>
  ${native?tool('portal','Open eCourts'):'<p>Live lookup is available on Mac.</p>'}
  <textarea id="court-text" rows="3" placeholder="Paste eCourts case status" aria-label="eCourts result"></textarea>
  ${tool('parse','Review result')}<div id="court-preview"></div></details>`
function preview(){
  const box=$('#court-preview')
  box.replaceChildren()
  const raw=$('#court-text').value
  const data=parseStatus(raw)
  const form=box.closest('form').elements
  const check=()=>verifyMatch(data,{cnr:form.cnr.value,number:form.number.value})
  check()
  $('#court-text').oninput=()=>box.replaceChildren()
  const labels={cnr:'CNR',number:'Number',stage:'Stage',date:'Next hearing',bench:'Bench',court:'Court'}
  const fields=Object.entries(data).filter(([,v])=>v)
  const before=Object.fromEntries(fields.map(([key])=>[key,form[key].value]))
  const dateChange=data.date&&form.date.value!==data.date
  const time=form.time.value
  box.innerHTML=fields.map(([k,v])=>{
    const previous=before[k]&&before[k]!==v?`<small>Currently ${esc(before[k])}</small>`:''
    return `<label class="row"><input type="checkbox" data-apply="${k}" checked>
      <span>${labels[k]} · ${esc(v)}${previous}</span></label>`
  }).join('')+(dateChange&&time?`<p>Applying the new date clears the previous hearing time of ${esc(time)}.</p>`:'')+
    '<button type="button">Apply selected fields</button>'
  $('#error').textContent=''
  box.querySelector('button').onclick=()=>{
    try{check()}catch(e){$('#error').textContent=e.message;return}
    if($('#court-text').value!==raw)return
    const selected=[...box.querySelectorAll('input:checked')].map(input=>input.dataset.apply)
    if(!selected.length){$('#error').textContent='Select a field to apply.';return}
    if(selected.some(k=>form[k].value!==before[k])||(dateChange&&selected.includes('date')&&form.time.value!==time)){
      $('#error').textContent='The form changed. Review the result again before applying it.'
      return
    }
    for(const k of selected){
      if(k==='date'&&form.date.value!==data.date)form.time.value=''
      form[k].value=data[k]
    }
    box.replaceChildren()
    box.closest('details').open=false
    $('#error').textContent='Review the listing, time and courtroom before saving.'
  }
}

export function responseText(r){
  return [r.party,r.position,r.reason,r.issue,r.decision].filter(Boolean).join(' · ')
}
function response(c,r,modal,commit,id){
  const all=r.responses||[]
  const existing=all.find(x=>x.id===id)||{}
  modal('Exhibit '+esc(r.number)+' · Party response',
    field('party','Party',existing.party,'text','required')+
    pair(select('position','Position',existing.position,['Admitted','Denied','Partly admitted','Disputed']),field('decision','Recorded on',existing.decision||today(),'date'))+
    field('reason','Reason',existing.reason,'textarea')+field('issue','Issues',existing.issue)+
    select('pleading','Linked pleading',existing.pleading,[['','None'],...c.docs.map(d=>[d.id,d.name])])+
    (id?'<label class="row"><input name="remove" type="checkbox">Remove this response</label>':''),
    'Save response',data=>{
      if(!data.party)throw Error('Enter the party name.')
      const responses=all.filter(x=>x.id!==id)
      if(!data.remove)responses.push({...data,id:id||crypto.randomUUID()})
      return commit(change(c,'exhibits',{...r,responses,updated:Date.now()}))
    })
}
function client(c,r,modal,commit,hearing){
  const receipts=(c.invoices||[]).filter(i=>i.paid)
  const maxDate=`max="${today()}"`
  const money=i=>(i.paise/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
  const message=hearing?clientMessage(c,hearing,r):`Dear ${r.title},\n\nCase: ${c.title}\nCourt: ${c.court||'Pending'}\nNext hearing: ${c.date?scheduleText(c):'Pending'}\n\nPlease confirm receipt.`
  modal(hearing?'Review hearing update':'Updates & receipts',`<p>${esc(r.title)} · ${esc(c.title)}</p>
    ${field('message','Hearing update',message,'textarea')}
    <div class="row">${native?tool('compose','Open email draft',c,r):''}${tool('copy','Copy update')}</div>
    ${identity&&!demoMode?'<section class="delivery" id="delivery" aria-live="polite"></section>':''}
    ${pair(field('sent','Update sent on',r.sent,'date',maxDate),field('ack','Client acknowledged',r.ack,'date',maxDate))}
    <p>Record actual dates after sending and receiving confirmation.</p>
    <h3>Paid invoices for this case</h3>
    ${receipts.map(i=>`<div class="row"><span>${esc(i.title)} · ${money(i)}</span>${native?tool('receipt','Save receipt',c,i):''}</div>`).join('')||'<p>No payments recorded.</p>'}`,
    'Save dates',({sent,ack})=>{
      const now=today()
      if(sent>now||ack>now)throw Error('Sent and acknowledgement dates cannot be in the future.')
      if(ack&&(!sent||ack<sent))throw Error('Check the sent and acknowledgement dates.')
      return commit(change(c,'people',{...r,sent,ack,updated:Date.now()}))
    })
  if($('#delivery'))watchMail($('#delivery'),c,r,hearing)
}

export async function handle(b,cases,current,{modal,commit,saveFiles,notify}){
  const {practice:key,cid,row}=b.dataset
  const live=cases.filter(c=>!c.archived)
  const c=cid?cases.find(x=>x.id===cid):current
  const person=c&&items(c,'people').find(x=>x.id===row)
  const choices=live.map(x=>[x.id,x.title])
  if(key==='sender')return mailSettings(modal,notify)
  if(key==='portal'){
    const box=$('#court-text')
    const result=await invoke('court_portal')
    if(!result||!box.isConnected||!$('dialog[open]'))return
    box.value=result
    return preview()
  }
  if(key==='parse')return preview()
  if(key==='share'||key==='offline-copy'){
    if(!identity||demoMode||!c)return
    return modal(key==='share'?'Share encrypted case':'Save encrypted offline copy',`<p>Creates a separate .juriva copy of <strong>${esc(c.title)}</strong>, including all files, private notes, contacts, chats, saved contract reviews, translations and billing. Restore it through Security & backups. Keep the password separately. Changes won’t sync.</p>
      ${field('password','File password','','password','required minlength="12" maxlength="128" autocomplete="new-password"')}
      ${field('confirm','Confirm password','','password','required autocomplete="new-password"')}`,'Save encrypted copy',async data=>{
        if(data.password!==data.confirm)throw Error('Passwords do not match.')
        const result=await invoke('transfer',{action:'share',cid:c.id,token:identity.token,password:data.password})
        if(result){$('dialog').close();notify('One encrypted case saved and verified')}
      })
  }
  if(key==='capture'){
    const input=$('#phone-scan')
    const result=await invoke('scan_document')
    if(!result||!input.isConnected||!$('dialog[open]'))return
    if(result==='large')throw Error('Use a scan under 25 MB.')
    const format=result.slice(0,3)
    const bytes=Uint8Array.from(atob(result.slice(3)),s=>s.charCodeAt(0))
    const files=new DataTransfer()
    for(const file of input.files)files.items.add(file)
    files.items.add(new File([bytes],'Scan '+Date.now()+'.'+format,{type:format==='pdf'?'application/pdf':'image/png'}))
    input.files=files.files
    return
  }
  if(key==='scan'){
    return modal('File phone scans',select('caseId','Case',c?.id||live[0].id,choices)+
      `${native?tool('capture','Import from iPhone or paste scan'):''}<label>Scans<input id="phone-scan" type="file" accept=".pdf,.jpg,.jpeg,.png" multiple required></label>
      <p>Select PDF or image scans from your Mac, AirDrop or iCloud Drive. Search the case to read scanned text locally.</p>`,'File scans',data=>{
        const target=live.find(x=>x.id===data.caseId)
        return saveFiles(target,Array.from($('#phone-scan').files),true)
      })
  }
  if(key==='calculate')return deadline(live,modal,commit)
  if(key==='limit'){
    editEntry(live[0],'tasks','',modal,commit,live)
    $('dialog [name=category]').value='Limitation date'
    $('dialog [name=date]').required=true
    return
  }
  if(key==='copy'){
    await navigator.clipboard.writeText($('dialog [name=message]').value)
    notify('Update copied')
    return
  }
  if(!c||c.archived)return
  if(key==='outcome')return editEntry(c,'hearings','',modal,commit)
  if(key==='response')return response(c,items(c,'exhibits').find(x=>x.id===row),modal,commit,b.dataset.response)
  if(key==='hearing-client'){
    const hearing=items(c,'hearings').find(h=>h.id===b.dataset.hearing)
    if(!hearing||!['Client','Represented party'].includes(person?.role))throw Error('Reopen the saved hearing.')
    return client(c,person,modal,commit,hearing)
  }
  if(key==='client')return client(c,person,modal,commit)
  if(key==='compose'){
    if(!person.email)throw Error('Add an email in Parties or copy the update.')
    return invoke('client_email',{recipient:person.email,subject:'Hearing update · '+(c.number||c.title),body:$('dialog [name=message]').value})
  }
  if(key==='receipt'){
    const invoice=c.invoices.find(x=>x.id===row&&x.paid)
    if(!invoice)return
    return invoke('export_pdf',{title:'Payment receipt',body:[c.title,c.client,invoice.title,'INR '+(invoice.paise/100).toFixed(2),'Reference '+invoice.id,invoice.paidAt?'Recorded '+new Date(invoice.paidAt).toLocaleDateString('en-IN'):'Paid · date not recorded'].join('\n')})
  }
  if(key==='reuse'){
    const targets=live.filter(x=>x.id!==c.id&&!x.confidential).map(x=>[x.id,x.title])
    if(!targets.length)throw Error('Create another active case first.')
    return modal('Link contact',`<p>Link ${esc(person.title)}. Name, phone and email edits will sync across linked active cases. Roles and service records stay separate.</p>`+select('caseId','Destination case','',targets),'Link contact',data=>{
      const target=live.find(x=>x.id===data.caseId)
      const {record,linked}=linkPerson(c,person,target)
      return commit(record,[],[],undefined,linked)
    })
  }
}

export function linkedEdits(current,previous,cases){
  const edits=new Map()
  for(const p of items(current,'people')){
    if(!p.contactId)continue
    const before=items(previous,'people').find(r=>r.id===p.id&&r.contactId===p.contactId)
    if(before&&['title','email','phone'].some(k=>before[k]!==p[k])){
      edits.set(p.contactId,{title:p.title,email:p.email||'',phone:p.phone||''})
    }
  }
  if(!edits.size)return []
  const linked=[]
  for(const c of cases){
    if(c.id===current.id||c.archived||c.confidential||!items(c,'people').some(p=>edits.has(p.contactId)))continue
    let next=c
    for(const p of items(c,'people')){
      if(edits.has(p.contactId))next=change(next,'people',{...p,...edits.get(p.contactId),updated:Date.now()})
    }
    linked.push({...next,activity:[{label:'Linked contact updated',at:Date.now()},...(c.activity||[])].slice(0,50)})
  }
  return linked
}
