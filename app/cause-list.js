import {esc,amount} from './desk-text.js'
import {top} from './desk.js'
import {today,dateLabel} from './model.js'
import {diaryRows,shift} from './diary.js'
import {items,listing,scheduleText,link} from './matter-data.js'
import {recordOutcome} from './hearing-outcome.js'
import {native,invoke} from './native.js'

const compare=new Intl.Collator('en-IN',{numeric:true,sensitivity:'base'}).compare
const valid=day=>/^\d{4}-\d\d-\d\d$/.test(day)&&day>='1001-01-01'&&day<='9999-12-31'&&
  Number.isFinite(Date.parse(day+'T12:00Z'))&&shift(day,0)===day
const venue=c=>[c.court||'Court unassigned',c.room&&'Room '+c.room,c.bench].filter(Boolean).join(' · ')
const lead=c=>c.owner||'Unassigned lead'
const parties=c=>[...new Set([c.client,...items(c,'people').filter(p=>['Client','Represented party','Opposing party'].includes(p.role)).map(p=>p.title)].filter(Boolean))].join(' · ')
const warnings=({c,clash})=>{
  const missing=['court','room','bench','itemNumber','time','number'].filter(k=>!c[k]).map(k=>({itemNumber:'item',number:'case number'})[k]||k)
  return [clash&&'Same-time hearing',missing.length&&'Missing '+missing.join(', ')].filter(Boolean).join(' · ')
}
function groups(rows,byLead){
  const keys=byLead?['owner','court','room','bench']:['court','room','bench']
  const order=[...keys,'itemNumber','time','title']
  const sorted=rows.slice().sort(({c:a},{c:b})=>{
    for(const k of order){
      const diff=Number(!a[k])-Number(!b[k])||compare(a[k]||'',b[k]||'')
      if(diff)return diff
    }
    return 0
  })
  const result=new Map()
  for(const row of sorted){
    const c=row.c,key=JSON.stringify(keys.map(k=>c[k]||''))
    if(!result.has(key))result.set(key,{name:byLead?lead(c)+' · '+venue(c):venue(c),rows:[]})
    result.get(key).rows.push(row)
  }
  return [...result.values()]
}

// Keep an explicit print allowlist. No register notes, orders or contact details.
function paper(day,sections){
  return `<section class="cause-paper"><h1>Daily cause list · ${dateLabel(day)}</h1>
    <p>Juriva · Personal diary · Check against the court list</p>
    ${sections.map(({name,rows})=>`<table><thead><tr><th colspan="4">${esc(name)} · ${dateLabel(day)}</th></tr>
      <tr><th>Item / time</th><th>Case & parties</th><th>Purpose / lead</th><th>Next date / notes</th></tr></thead>
      <tbody>${rows.map(({c})=>`<tr><td>${esc(c.itemNumber||'—')}<br>${esc(c.time||'—')}</td>
        <td><strong>${esc(c.title)}</strong><br>${esc(c.number)}<br>${esc(parties(c))}</td>
        <td>${esc(c.purpose)}<br>${esc(c.owner)}</td><td></td></tr>`).join('')}</tbody></table>`).join('')}</section>`
}
function matter(row){
  const {c}=row
  return `<div class="cause-matter">
    <div>Item ${esc(c.itemNumber||'—')}<small>${esc(c.time||'Untimed')}</small></div>
    <div><a href="#case/${esc(c.id)}">${esc(c.title)}</a><small>${esc([c.number,parties(c)].filter(Boolean).join(' · '))}</small>
    <small class="cause-warning">${esc(warnings(row))}</small></div>
    <div>${esc(c.purpose||'Purpose pending')}<small>${esc(lead(c))}</small></div></div>`
}
function edit(row,day){
  return `<form class="cause-edit" autocomplete="off">${matter(row)}
    <div class="cause-fields">
      <label>Outcome<select name="title"><option value="">Outstanding</option>
        <option>Adjourned</option><option>Heard</option><option>Order passed</option><option>Reserved</option><option>Not reached</option><option>Other</option>
      </select></label>
      <label>Next date<input type="date" min="${day}" max="9999-12-31" name="next_date"></label>
      <label>Time<input type="time" name="next_time"></label>
      <div class="cause-buttons">${[[1,day===today()?'Tomorrow':'+1 day'],[7,'+7 days'],[30,'+30 days']].map(([n,title])=>
        `<button type="button" data-offset="${n}" ${valid(shift(day,n))?'':'disabled'}>${title}</button>`).join('')}</div>
    </div>
    <div class="cause-fields"><label>Order or notes<input name="detail" maxlength="2000" placeholder="Optional"></label>
      <label class="cause-tick"><input type="checkbox" name="pending">No next date</label>
    </div>
    <details><summary>Next listing details</summary><div class="cause-fields">
      ${[['room','Courtroom'],['bench','Bench'],['itemNumber','Item number'],['purpose','Purpose']].map(([key,label])=>
        `<label>${label}<input name="next_${key}" maxlength="180"></label>`).join('')}
    </div></details></form>`
}

function prepare(c,form){
  const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
  if(!Object.values(data).some(Boolean))return null
  if(!data.title)throw Error('Select a hearing outcome.')
  if(data.title==='Other'&&!data.detail)throw Error('Describe the outcome in the notes.')
  if(!data.pending&&!valid(data.next_date))throw Error('Enter a next date or choose “No next date”.')
  if(data.next_date===c.date&&(!data.next_time||!c.time))throw Error('A same-day relisting needs both hearing times.')
  const next=recordOutcome(c,{},{
    ...listing(c),...data,detail:data.detail||'',source:'',page:''
  })
  return {...next,activity:[{label:'Hearing recorded · '+data.title,at:Date.now()},...(c.activity||[])].slice(0,50)}
}

function reviewRows(records,cases){
  const changes=new Map(records.map(c=>[c.id,c]))
  const clashes=new Set(diaryRows(cases.map(c=>changes.get(c.id)||c),'','9999-12-31',false).filter(r=>r.clash).map(r=>r.c.id))
  return records.map(c=>{
    const h=items(c,'hearings')[0]
    return `<div class="cause-review"><strong>${esc(c.title)}</strong> · ${esc(c.number)} · ${esc(c.court)}
      <p>${esc(scheduleText(h))} → ${esc(h.title)}${h.detail?' · '+esc(h.detail):''}</p>
      <b>${c.date?'Next · '+esc(scheduleText(c)):'No next date · clear current listing'}</b>
      ${clashes.has(c.id)?'<small class="cause-warning">Same-time hearing on the new date</small>':''}</div>`
  }).join('')
}

export function mountCauseList(host,cases,initial,save){
  let day=valid(initial)?initial:today(),privateToo=false,byLead=false
  const excluded=new Set()
  const find=selector=>host.querySelector(selector)
  function show(message=''){
    if(message)host.scrollIntoView()
    const eligible=cases.filter(c=>!c.archived&&(privateToo||!c.confidential))
    const courts=[...new Set(eligible.map(c=>c.court||''))].sort(compare)
    const chosen=eligible.filter(c=>!excluded.has(c.court||''))
    const visible=new Set(chosen)
    const daily=diaryRows(eligible,day,day).filter(r=>visible.has(r.c))
    const rows=daily.filter(r=>r.kind==='hearing')
    const done=daily.filter(r=>r.kind==='history')
    const sections=groups(rows,byLead)
    const count=rows.length
    const subtitle=amount(count,'hearing')+' outstanding · '+done.length+' recorded'
    const heading=top('Daily cause list','<div class="cause-buttons"><a class="cause-link" href="#court-updates">Court updates</a><a class="cause-link" href="#diary">← Court diary</a></div>')
    host.innerHTML=`<div class="no-print">${heading}<div class="practice-body">
      <div class="cause-bar"><div><h1>${dateLabel(day)}</h1><small>${subtitle}</small></div>
        <div class="cause-buttons"><button data-print ${count?'':'disabled'}>Print / Save PDF</button>
        <button data-edit class="primary" ${count?'':'disabled'}>Update hearings</button></div></div>
      <div class="cause-buttons"><input aria-label="List date" type="date" value="${day}" min="1001-01-01" max="9999-12-31">
        <button data-day="0">Today</button><button data-day="1">Tomorrow</button>
        <select aria-label="Group hearings"><option>By court</option><option ${byLead?'selected':''}>By case lead</option></select>
        <details class="cause-courts"><summary>Courts · ${courts.filter(x=>!excluded.has(x)).length}/${courts.length}</summary>
          <div>${courts.map((court,i)=>`<label class="cause-tick"><input type="checkbox" data-court="${i}" ${excluded.has(court)?'':'checked'}>${esc(court||'Court unassigned')}</label>`).join('')}
          <button data-all>Show all courts</button></div></details>
        <label class="cause-tick"><input type="checkbox" data-private ${privateToo?'checked':''}>Include private cases in list & print</label>
      </div>
      <small>From your diary. Verify against the official court list. ${privateToo?'Private cases will also print.':''}</small>
      <div role="status">${esc(message)}</div>
      ${sections.map(({name,rows})=>`<section class="cause-group"><h2>${esc(name)}</h2>${rows.map(matter).join('')}</section>`).join('')||'<p>No outstanding hearings for this date and selection.</p>'}
      ${done.length?`<details><summary>Recorded hearings · ${done.length}</summary>${done.map(({c,item})=>`<p><a href="${esc(link(c,'hearings'))}">${esc(c.title)}</a> · ${esc(item.title)} · ${esc(item.time)}</p>`).join('')}</details>`:''}
      </div></div>${paper(day,sections)}`
    function go(date){
      if(valid(date)){
        day=date
        history.replaceState(null,'','#cause-list/'+day)
      }
      show()
    }
    find('[type=date]').onchange=e=>go(e.target.value)
    for(const b of host.querySelectorAll('[data-day]'))b.onclick=()=>go(today(Number(b.dataset.day)))
    find('select').onchange=e=>{byLead=!!e.target.selectedIndex;show()}
    find('[data-private]').onchange=e=>{privateToo=e.target.checked;show()}
    find('[data-all]').onclick=()=>{excluded.clear();show()}
    for(const box of host.querySelectorAll('[data-court]'))box.onchange=()=>{
      const key=courts[Number(box.dataset.court)]
      if(box.checked)excluded.delete(key)
      else excluded.add(key)
      show()
      find('.cause-courts').open=true
      find('[data-court="'+box.dataset.court+'"]').focus()
    }
    find('[data-print]').onclick=async()=>{
      try{if(native)await invoke('print_brief');else window.print()}
      catch(e){find('[role=status]').textContent=e.message||'Print unavailable.'}
    }
    find('[data-edit]').onclick=()=>begin(sections)
  }

  function begin(sections){
    const rows=sections.flatMap(s=>s.rows)
    host.innerHTML=`<div class="no-print">${top('Update hearings')}<div class="practice-body">
      <div class="cause-bar"><div><h1>${dateLabel(day)}</h1><small data-progress></small></div>
        <div class="cause-buttons"><button data-back>Cancel</button><button class="primary" data-review>Review updates</button></div></div>
      <div role="alert"></div>
      <div data-forms><p>Leave untouched hearings outstanding. Shortcuts count calendar days from the listed date. Enter the new listing details if known.</p>
        ${sections.map(({name,rows})=>`<section class="cause-group"><h2>${esc(name)}</h2>${rows.map(r=>edit(r,day)).join('')}</section>`).join('')}</div>
      <section data-summary hidden></section>
      </div></div>`
    const forms=[...host.querySelectorAll('form')]
    const alert=find('[role=alert]'),review=find('[data-review]'),back=find('[data-back]')
    const summary=find('[data-summary]'),editor=find('[data-forms]')
    let changes=null,saving=false
    const count=()=>forms.filter(f=>f.elements.title.value).length
    function progress(){
      const n=count()
      find('[data-progress]').textContent=n+' selected · '+(rows.length-n)+' outstanding in this list'
    }
    progress()
    for(const form of forms){
      form.onsubmit=e=>e.preventDefault()
      form.oninput=()=>{alert.textContent='';progress()}
      const pending=form.elements.pending
      pending.onchange=()=>{
        for(const el of form.querySelectorAll('[name^="next_"],button[data-offset]')){
          el.disabled=pending.checked||!!(el.dataset.offset&&!valid(shift(day,Number(el.dataset.offset))))
        }
      }
      for(const b of form.querySelectorAll('[data-offset]'))b.onclick=()=>{
        form.elements.next_date.value=shift(day,Number(b.dataset.offset))
        alert.textContent=''
      }
    }
    const dirty=()=>forms.some(f=>[...new FormData(f).values()].some(Boolean))
    host.canLeave=()=>!saving&&(!dirty()||confirm('Discard unsaved hearing updates?'))
    function mode(records){
      editor.before(alert)
      changes=records
      editor.hidden=!!changes
      summary.hidden=!changes
      back.textContent=changes?'Edit updates':'Cancel'
      review.textContent=changes?'Save '+amount(changes.length,'hearing'):'Review updates'
      alert.textContent=''
      // Move confirmation below the changes so a double-click on Review
      // cannot also commit a batch without seeing the affected cases.
      if(changes){
        summary.innerHTML='<p>Check the new dates and outcomes. Saving replaces each selected listing and updates enabled reminders. No messages will be sent.</p>'+reviewRows(changes,cases)
        summary.append(alert,review)
      }else{
        back.after(review)
        summary.replaceChildren()
      }
      host.scrollIntoView()
      ;(changes?back:review).focus({preventScroll:true})
    }
    back.onclick=()=>{
      if(changes)return mode(null)
      if(host.canLeave()){delete host.canLeave;show()}
    }
    review.onclick=async()=>{
      if(saving)return
      if(!changes){
        editor.before(alert)
        const records=[]
        for(const [i,form] of forms.entries()){
          if(!form.reportValidity())return
          try{
            const record=prepare(rows[i].c,form)
            if(record)records.push(record)
          }catch(e){
            alert.textContent=rows[i].c.title+' · '+e.message
            form.prepend(alert)
            form.scrollIntoView({block:'center'})
            return
          }
        }
        if(!records.length){alert.textContent='Choose at least one outcome to review.';host.scrollIntoView();return}
        return mode(records)
      }
      saving=review.disabled=back.disabled=true
      let result
      try{result=await save(changes)}
      catch(e){
        saving=review.disabled=back.disabled=false
        alert.textContent='No hearings saved. '+(e.message||'Check storage and retry.')
        return
      }
      delete host.canLeave
      cases=result.cases
      if(host.isConnected)show(amount(changes.length,'hearing')+' saved.'+(result.failed?' Calendar sync failed for '+amount(result.failed,'case')+'. Retry in Practice.':''))
    }
  }
  show()
}
