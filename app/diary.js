import {esc} from './desk-text.js'
import {today,dateLabel} from './model.js'
import {items,pending,link} from './matter-data.js'
import {icon} from './icons.js'

const dateOf=d=>new Date(d+'T12:00:00Z')
const iso=d=>d.toISOString().slice(0,10)
export function shift(day,n){
  const date=dateOf(day)
  date.setUTCDate(date.getUTCDate()+n)
  return iso(date)
}
export function monthStep(day,n){
  const first=dateOf(day.slice(0,7)+'-01')
  first.setUTCMonth(first.getUTCMonth()+n+1,0)
  first.setUTCDate(Math.min(first.getUTCDate(),Number(day.slice(-2))))
  return iso(first)
}

// A historical outcome can share a date with a live listing. Only live
// listings occupy a slot. Tasks, all-day rows and outcomes never collide.
export function diaryRows(cases,from='',until='9999-12-31',history=true){
  const rows=[],slots=new Map()
  function add(c,item,kind){
    if(!item.date||item.date<from||item.date>until||!/^\d{4}-\d{2}-\d{2}$/.test(item.date))return
    const row={c,item,kind,date:item.date,time:item.time||'',clash:false}
    if(kind==='hearing'&&row.time){
      const key=row.date+'T'+row.time
      const other=slots.get(key)
      if(other)other.clash=row.clash=true
      slots.set(key,row)
    }
    rows.push(row)
  }
  for(const c of cases){
    if(c.archived)continue
    add(c,c,'hearing')
    for(const task of pending(c))add(c,task,'task')
    if(history)for(const hearing of items(c,'hearings'))add(c,hearing,'history')
  }
  return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.c.title.localeCompare(b.c.title))
}

const state={mode:'Week',date:'',filter:'all'}
const calendarTitle=(d,opts)=>dateOf(d).toLocaleDateString('en-IN',{...opts,timeZone:'UTC'})
const weekday=d=>calendarTitle(d,{weekday:'short',day:'numeric'})
function card({kind,c,item,time,clash},compact=false){
  const task=kind==='task',history=kind==='history'
  const href=task?link(c,'tasks'):history?link(c,'hearings'):'#case/'+c.id
  const detail=task?c.title:[history&&item.title,c.court,item.room&&'Room '+item.room,item.bench,item.itemNumber&&"Item "+item.itemNumber,item.purpose].filter(Boolean).join(' · ')
  const label=task?item.category||'Task':history?'Recorded':'Hearing'
  return `<a class="${kind}${task?' due-event':''}" href="${esc(href)}">
    <em>${esc(time||'All day')} · ${esc(label)}</em><span>${esc(task?item.title:c.title)}</span>
    ${detail&&(!compact||history)?'<small>'+esc(compact?item.title:detail)+'</small>':''}${clash?'<small class="clash">Same-time hearing</small>':''}</a>`
}
const jump=(d,name)=>`<button type="button" data-day="${esc(d)}" aria-label="Open ${dateLabel(d)}">${name}</button>`
function grid(start,days,byDate,month='',dashboard=false){
  const headings=month?'<div class="month-head">'+'Mon Tue Wed Thu Fri Sat Sun'.split(' ').map(s=>'<span>'+s+'</span>').join('')+'</div>':''
  const current=today()
  const cells=Array.from({length:days},(_,i)=>{
    const d=shift(start,i),entries=byDate.get(d)||[]
    const limit=month?2:4
    const title=month?Number(d.slice(-2)):weekday(d)
    const links=entries.map(row=>card(row,!!month))
    const hidden=entries.slice(limit)
    const more=hidden.length?`<details><summary>${hidden.length} more${hidden.some(r=>r.clash)?' · Time conflict':''}</summary>${links.slice(limit).join('')}</details>`:''
    return `<div data-date="${d}" class="${month&&!d.startsWith(month)?'outside':''}" ${current===d?'aria-current="date"':''}>
      <strong>${dashboard?title:jump(d,title)}</strong>${links.slice(0,limit).join('')}${more}</div>`
  })
  return headings+'<div class="days">'+cells.join('')+'</div>'
}
function grouped(rows){
  const groups=new Map()
  for(const row of rows){
    if(!groups.has(row.date))groups.set(row.date,[])
    groups.get(row.date).push(row)
  }
  return groups
}

export function dashboardWeek(cases,start,action){
  const rows=diaryRows(cases,start,shift(start,6),false)
  return `<section class="block"><div class="row"><h2>Hearings & deadlines</h2><div class="week">${dateLabel(start)} – ${dateLabel(shift(start,6))}
    ${action('week','arrow-left','Previous week','icon','-7')}${action('week','cal','Today','','0')}${action('week','arrow-right','Next week','icon','7')}</div></div>
    ${grid(start,7,grouped(rows),'',true)}</section>`
}

export function diary(cases){
  const {mode,date,filter}=state,anchor=date||today()
  const month=mode==='Month',agenda=mode==='Agenda'
  const first=anchor.slice(0,7)+'-01'
  const start=month?shift(first,-((dateOf(first).getUTCDay()+6)%7)):anchor
  const days=month?Math.ceil((dateOf(monthStep(first,1))-dateOf(start))/604800000)*7:mode==='Day'?1:agenda?30:7
  const last=shift(start,days-1)
  const period=month?calendarTitle(anchor,{month:'long',year:'numeric'}):days===1?calendarTitle(anchor,{dateStyle:'full'}):dateLabel(start)+' – '+dateLabel(last)
  const all=diaryRows(cases,start,last)
  const clashes=all.filter(r=>r.clash).length
  const rows=all.filter(r=>filter==='all'||r.kind===filter||filter==='conflict'&&r.clash)
  const byDate=grouped(rows)
  const interval=agenda?'30 days':mode.toLowerCase()
  const filters={all:'All entries',hearing:'Hearings',task:'Deadlines & tasks',history:'Recorded hearings',conflict:'Conflicts'}
  const list=()=>[...byDate].map(([d,entries])=>`<section>${agenda?jump(d,calendarTitle(d,{dateStyle:'full'})):''}${entries.map(r=>card(r)).join('')}</section>`).join('')
  return `<section class="block court-diary" data-view="${mode}">
    <div class="diary-tools"><div class="diary-modes" role="group" aria-label="Diary view">
    ${['Day','Week','Month','Agenda'].map(m=>`<button type="button" data-mode="${m}" aria-pressed="${mode===m}">${m}</button>`).join('')}</div>
    <a class="cause-link" href="#cause-list/${anchor}">Daily cause list →</a>
    <select aria-label="Filter diary" data-filter>${Object.entries(filters).map(([key,text])=>`<option value="${key}" ${filter===key?'selected':''}>${text}</option>`).join('')}</select></div>
    <div class="diary-tools"><h2 aria-live="polite">${period}</h2><div class="diary-jump">
      <input type="date" aria-label="Go to date" min="1001-01-01" max="9998-12-31" value="${anchor}">
      <button type="button" data-step="-1" aria-label="Previous ${interval}">${icon('arrow-left')}</button>
      <button type="button" data-step="0">Today</button>
      <button type="button" data-step="1" aria-label="Next ${interval}">${icon('arrow-right')}</button></div></div>
    ${clashes?`<button type="button" class="clash-summary" data-conflicts>${clashes} hearings with time conflicts · ${filter==='conflict'?'Show all entries':'Review conflicts'}</button>`:''}
    ${month||mode==='Week'?grid(start,days,byDate,month?anchor.slice(0,7):''):'<div class="diary-list">'+list()+'</div>'}
    ${rows.length?'':'<p class="hint">No matching entries for this period.</p>'}</section>`
}

export function bindDiary(host,cases){
  const refresh=selector=>{
    host.outerHTML=diary(cases)
    const next=document.querySelector('.court-diary')
    bindDiary(next,cases)
    next.querySelector(selector)?.focus({preventScroll:true})
  }
  host.onchange=e=>{
    if(e.target.matches('[data-filter]')){
      state.filter=e.target.value
      refresh('[data-filter]')
    }else if(e.target.type==='date'&&e.target.value&&e.target.validity.valid){
      state.date=e.target.value
      refresh('input')
    }
  }
  host.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const {mode,day,step}=b.dataset
    if(day){state.date=day;state.mode='Day'}
    else if(mode)state.mode=mode
    else if(step!==undefined){
      const d=state.date||today(),n=Number(step)
      const target=state.mode==='Month'?monthStep(d,n):shift(d,n*({Day:1,Week:7,Agenda:30}[state.mode]))
      if(target<'1001-01-01'||target>'9998-12-31')return
      state.date=n?target:''
    }else if(b.hasAttribute('data-conflicts'))state.filter=state.filter==='conflict'?'all':'conflict'
    else return
    refresh(step===undefined?'[aria-pressed=true]':'[data-step="'+step+'"]')
  }
}

export function bindSlotWarning(form,cases){
  const warning=form.querySelector('[data-slot]')
  if(!warning)return
  const fields=form.elements
  // Item numbers belong to the dated list. Don't silently reuse the old
  // number when rescheduling via Edit case or Schedule hearing.
  if(!fields.next_date&&fields.itemNumber?.value){
    const original=fields.date.value,item=fields.itemNumber
    let edited=false
    item.addEventListener('input',()=>{edited=true})
    fields.date.addEventListener('change',()=>{
      if(!edited)item.value=fields.date.value===original?item.defaultValue:''
    })
  }
  function check(){
    const date=(fields.next_date||fields.date).value,time=(fields.next_time||fields.time).value
    const count=date&&time&&!fields.keepListing?.checked?
      cases.filter(c=>!c.archived&&c.id!==warning.dataset.slot&&c.date===date&&c.time===time).length:0
    warning.hidden=!count
    warning.textContent=count?'Another hearing is scheduled at this time. Check Court diary before confirming.':''
  }
  form.addEventListener('input',check)
  form.addEventListener('change',check)
  check()
}
