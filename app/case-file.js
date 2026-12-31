import {deadline} from './deadline.js'
import {outcomeActions} from './hearing-outcome.js'
import {esc,top} from './desk.js'
import {icon} from './icons.js'
import {dateLabel,matches} from './model.js'
import {groups,items,ordered,pending,registryMatches,summary,sourceInfo,scheduleText,change,link,tasksFor,late} from './matter-data.js'
import {editEntry,schedule} from './matter-forms.js'
import {tool,responseText} from './practice-tools.js'
import {jump,readSource} from './court-file.js'

const keys=Object.keys(groups)
const button=(act,label,key='',id='',glyph='',cls='')=>`<button type="button" class="${cls}" data-entry="${act}" data-group="${key}" data-ref="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}">${glyph?icon(glyph):''}${cls.includes('icon')?'':esc(label)}</button>`
const lines=values=>values.filter(Boolean).map(esc).join(' · ')
const dated=(name,date)=>date?name+' '+dateLabel(date):''
const caption=(title,value)=>value?`<div><dt>${esc(title)}</dt><dd>${esc(value)}</dd></div>`:''
const titleFor=(key,r)=>key==='exhibits'?r.number+'  ·  '+r.title:r.title
const amount=(c,key)=>key==='tasks'?pending(c).length:items(c,key).length
const section=()=>location.hash.split('/')[3]
const tab=()=>keys.includes(section())?section():'people'
export function shortcuts(c){
  return `<section class="case-shortcuts"><div>${keys.map(k=>`<a href="${link(c,k)}">${icon(groups[k][2])}<span>${groups[k][0]}</span><b>${amount(c,k)||'–'}</b></a>`).join('')}</div></section>`
}
export function navigation(c){
  return `<div class="register-tabs">${keys.map(k=>`<a href="${link(c,k)}" ${tab()===k?'aria-current="page"':''}>${groups[k][0]} <b>${amount(c,k)}</b></a>`).join('')}</div>`
}

function row(c,key,r){
  const meta={
    people:[r.role,c.clientPartyId===r.id&&'Primary client',r.counsel&&'Counsel · '+r.counsel,r.service],
    events:[dateLabel(r.date),r.position],
    exhibits:[r.form,r.position,r.bundle?'In hearing index':''],
    tasks:[r.done?'Completed':late(r)?'Overdue':'Open',dated('Due',r.date),r.time,r.category,r.owner,r.bundle?'In checklist':''],
    hearings:[scheduleText(r)],
    closures:[dateLabel(r.date),r.informed?'Client informed':'Client update pending']
  }[key]
  let more=''
  if(key==='people'){
    const contact=[r.phone,r.email].filter(Boolean)
    more=caption('Representative',r.representative)+caption('Authorization',r.authority)+caption('Filing',dated('Filed',r.filed))+
      caption('Service',[r.method,dated('On',r.served)].filter(Boolean).join(' · '))
    if(contact.length)more+=`<div><dt>Contact</dt><dd>${button('contact','Reveal contact',key,r.id,'','flat')}</dd></div>`
  }
  if(key==='exhibits'){
    more=caption('Proof witness',r.witness)+caption('Paper copy',r.status)+
      caption('History',[dated('Received',r.received),dated('Filed',r.filed),dated('Tendered',r.tendered),dated('Inspected',r.inspected),dated('Certified',r.certified)].filter(Boolean).join(' · '))+
      caption('Response',[r.respondent,r.reason,dated('Recorded',r.decision)].filter(Boolean).join(' · '))+caption('Issues',r.issue)
  }
  if(key==='closures')more=caption('Originals',r.originals)+caption('Listing at closure',r.previousListing)
  const sources=['source','pleading','certifiedFile'].filter(k=>r[k])
  return `<article class="file-row ${key==='tasks'&&r.done?'finished':''}">
    <div class="file-heading">
      ${key==='tasks'&&!c.archived?button('toggle',r.done?'Reopen task':'Complete task',key,r.id,r.done?'check':'','task-check icon'):''}
      <div><h3>${esc(titleFor(key,r))}</h3><p class="${key==='tasks'&&late(r)?'late':''}">${lines(meta)}</p></div>
      ${c.archived||key==='closures'?'':button('edit','Edit '+groups[key][1],key,r.id,'pen','icon flat')+button('remove','Remove '+groups[key][1],key,r.id,'trash','icon flat')}
    </div>
    ${r.detail?`<div class="copy">${esc(r.detail)}</div>`:''}
    ${key==='tasks'&&r.dateHistory?`<details><summary>Date changes</summary><div class="copy">${esc(r.dateHistory)}</div></details>`:''}
    ${key==='tasks'&&r.limitation&&!c.archived&&!r.done?button('recalculate','Recalculate deadline',key,r.id):''}
    ${more?`<dl>${more}</dl>`:''}
    ${key==='hearings'?outcomeActions(c,r):''}
    ${key==='people'&&!c.archived?tool('client','Updates & receipts',c,r):''}
    ${key==='exhibits'?(r.responses||[]).map(x=>`<div class="file-response">${esc(responseText(x))}
       ${x.pleading?jump(x.pleading,1,'View pleading'):''}
       ${c.archived?'':`<button class="flat" data-practice="response" data-cid="${c.id}" data-row="${r.id}" data-response="${esc(x.id)}">Edit response</button>`}</div>`).join('')+(!c.archived?tool('response','Add response',c,r):''):''}
    ${sourceInfo(c,r).map((name,n)=>button('read-'+sources[n],name,key,r.id,'doc','source-link')).join('')}
  </article>`
}
const hints={
  people:'Record who you represent, opposing parties, counsel and service details.',
  events:'Build a dated account of events. Link a document and mark disputed facts.',
  exhibits:'Number your exhibits and track originals, witnesses and admissions.',
  tasks:'Track deadlines, questions and documents to carry to court.',
  hearings:'After court, record the outcome and schedule the next hearing.',
  closures:'Record the final order, return of originals and client communication.'
}
function group(c,key,rows,searching=false){
  const name=groups[key][1]
  const primary=key==='closures'?'Close matter':key==='hearings'?'Record hearing':'Add '+name
  return `<section class="file-section">
    <div class="row"><h2>${groups[key][0]}</h2>${searching?`<a href="${link(c,key)}">View all →</a>`:c.archived?'':button('add',primary,key,'','plus')}</div>
    ${key==='hearings'&&!searching&&!c.closed?`<div class="next-listing"><div><strong>Next hearing</strong><p>${esc(scheduleText(c))}</p></div>${c.archived?'':button('schedule',c.date?'Edit listing':'Schedule')}</div>`:''}
    ${rows.map(r=>row(c,key,r)).join('')||`<p class="hint">${c.archived?'No entries recorded.':hints[key]}</p>`}
  </section>`
}
export function fill(c,query,overview){
  const target=document.querySelector('#register')
  if(!target)return
  const q=query.trim()
  if(!q){
    target.innerHTML=overview?shortcuts(c):group(c,tab(),ordered(c,tab()))
    return
  }
  const result=keys.map(k=>{
    const rows=registryMatches(c,k,q)
    return rows.length?group(c,k,rows,true):''
  }).join('')
  const metadata=[c.title,c.client,c.cnr,c.number,c.court,c.kind,c.stage,c.owner,c.bench,c.room,c.purpose].filter(v=>v&&matches(q,v))
  const chats=c.chat.filter(turn=>matches(q,turn.question,turn.answer))
  target.innerHTML=(metadata.length?`<p class="record-match">${lines(metadata)}</p>`:'')+result+
    (overview&&chats.length?`<a class="record-match" href="#case/${c.id}/chat">${chats.length} matching exchanges in case chat →</a>`:'')||
    (overview?'':'<p class="hint">No matching case file entries.</p>')
}
export function brief(c){
  const tasks=ordered(c,'tasks').filter(t=>t.bundle&&!t.done)
  const exhibits=ordered(c,'exhibits').filter(e=>e.bundle)
  const section=(title,key,rows)=>rows.length?`<section><h3>${title}</h3>${rows.map(r=>`<div class="copy">${key==='tasks'?'☐ ':''}${esc(summary(c,key,r))}</div>`).join('')}</section>`:''
  return section('Hearing checklist','tasks',tasks)+section('Exhibit index','exhibits',exhibits)
}

export function handle(button,c,modal,save){
  const {entry:act,group:key,ref:id}=button.dataset
  const record=items(c,key).find(r=>r.id===id)
  if(act==='contact'&&record){
    const node=button.parentNode
    const show=button.textContent==='Reveal contact'
    node.replaceChildren()
    if(show)node.append(document.createTextNode([record.phone,record.email].filter(Boolean).join(' · ')+' '))
    button.textContent=show?'Hide':'Reveal contact'
    button.setAttribute('aria-label',button.textContent)
    node.append(button)
    return
  }
  if(act.startsWith('read-')&&record)return readSource(c,record,act.slice(5))
  if(c.archived)throw Error('Restore this case before editing.')
  if(act==='schedule')return schedule(c,modal,save)
  if(act==='edit'||act==='add')return editEntry(c,key,id,modal,save)
  if(!record||key==='closures')return
  if(key==='tasks'&&record.limitation&&(act==='recalculate'||act==='toggle'&&record.done))return deadline([c],modal,save,record)
  if(act==='toggle')return save(change(c,key,{...record,done:!record.done,updated:Date.now()}))
  if(act==='remove'&&key==='hearings'&&c.invoices?.some(r=>r.hearingId===id))throw Error('A linked invoice must keep its hearing. Edit the hearing instead.')
  if(act==='remove')return modal('Remove '+groups[key][1]+'?',`<p>${esc(record.title)} will be removed from this case. Linked documents will stay in the folder.</p>`,'Remove',()=>save(change(c,key,record,true)))
}

const filters={open:'Open',late:'Overdue',week:'Next 7 days',client:'Waiting on client',completed:'Completed'}
export function queue(cases,filter,action){
  if(!Object.hasOwn(filters,filter))filter='open'
  const live=cases.filter(c=>!c.archived)
  const list=tasksFor(live,filter)
  const owners=[...new Set(list.map(({t})=>t.owner||''))].sort()
  const picker=owners.some(Boolean)?`<select id="task-owner" aria-label="Assigned to"><option value="">All assignees</option>${owners.map((name,index)=>`<option value="${index}">${esc(name||'Unassigned')}</option>`).join('')}</select>`:''
  return top('Tasks',live.length?action('queue-add','plus','Add task','primary'):'')+`<div class="practice-body">
    <h1>My tasks</h1>
    <div class="queue-filters">${Object.entries(filters).map(([k,name])=>`<a href="#tasks/${k}" ${k===filter?'aria-current="page"':''}>${name}</a>`).join('')}${picker}</div>
    <section class="block">${list.map(({c,t})=>`<div class="file-heading queue-item" data-owner="${owners.indexOf(t.owner||'')}">
      ${button('queue-toggle',t.done?'Reopen task':'Complete task',c.id,t.id,t.done?'check':'','task-check icon')}
      <div><a href="${link(c,'tasks')}">${esc(t.title)}</a><p>${lines([c.title,t.owner,t.category])}</p></div>
      <span class="${late(t)?'late':''}">${esc(t.date?[dateLabel(t.date),t.time].filter(Boolean).join(' · '):'No due date')}</span></div>`).join('')||
    `<p>${live.length?'No tasks in this view.':'Create a case folder to add your first task.'}</p>`}</section></div>`
}
export function queueAction(button,cases,modal,save){
  const live=cases.filter(c=>!c.archived)
  if(button.dataset.action==='queue-add')return editEntry(live[0],'tasks','',modal,save,live)
  const c=live.find(c=>c.id===button.dataset.group)
  const row=c&&items(c,'tasks').find(r=>r.id===button.dataset.ref)
  if(row?.done&&row.limitation)return deadline([c],modal,save,row)
  if(row)return save(change(c,'tasks',{...row,done:!row.done,updated:Date.now()}))
}
