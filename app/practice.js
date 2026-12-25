import {daily} from './practice-tools.js'
import {tasksFor,late,link} from './matter-data.js'
import {esc,top} from './desk.js'
import {dateLabel,today,sortByDate} from './model.js'
import * as billing from './billing.js'
export {totals} from './billing.js'
let week=0
function schedule(cases,action){
  const tasks=tasksFor(cases)
  const days=Array.from({length:7},(_,n)=>today(week+n))
  const title=d=>new Date(d+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric'})
  const events=new Map(days.map(d=>[d,[]]))
  for(const c of cases)events.get(c.date)?.push({c,time:c.time||''})
  for(const {c,t} of tasks)events.get(t.date)?.push({c,t,time:t.time||''})
  function day(d){
    const entries=events.get(d).sort((a,b)=>a.time.localeCompare(b.time))
    const hearings=new Map()
    for(const {t,time} of entries)if(!t&&time)hearings.set(time,(hearings.get(time)||0)+1)
    const rows=entries.map(({c,t,time})=>{
      const clash=!t&&hearings.get(time)>1
      const when=esc(time||'All day')
      if(t)return `<a class="due-event" href="${link(c,'tasks')}"><em>${esc(t.category)} · ${when}</em>${esc(t.title)}<small>${esc(c.title)}</small></a>`
      return `<a href="#case/${c.id}"><em>${when}</em>${esc(c.title)}${clash?'<small class="clash">Same-time hearing</small>':''}</a>`
    })
    const conflicts=entries.slice(4).some(({t,time})=>!t&&hearings.get(time)>1)
    const more=rows.length>4?`<details><summary>${rows.length-4} more${conflicts?' · Time conflict':''}</summary>${rows.slice(4).join('')}</details>`:''
    return `<div><strong>${title(d)}</strong>${rows.slice(0,4).join('')}${more}</div>`
  }
  return `<section class="block"><div class="row"><h2>Hearings & deadlines</h2><div class="week">${dateLabel(days[0])} – ${dateLabel(days[6])}
    ${action('week','arrow-left','Previous week','icon','-7')}${action('week','cal','Today','','0')}${action('week','arrow-right','Next week','icon','7')}</div></div>
    <div class="days">${days.map(day).join('')}</div></section>`
}
export function agenda(cases,label='Upcoming hearings'){
  return `<section class="block agenda"><h2>${label}</h2>${cases.map(c=>`<a href="#case/${c.id}"><span>${esc(c.title)}<em>${esc(c.court)}</em></span><span>${dateLabel(c.date)}<em>${esc(c.time)}</em></span></a>`).join('')||'<p>No hearings scheduled</p>'}</section>`
}
function deadlines(cases,all=false){
  const list=tasksFor(cases).filter(({t})=>t.date)
  if(!list.length)return ''
  return `<section class="block agenda"><div class="row"><h2>Task deadlines</h2><a href="#tasks">All tasks</a></div>${(all?list:list.slice(0,8)).map(({c,t})=>`<a href="${link(c,'tasks')}"><span>${esc(t.title)}<em>${esc(c.title)}</em></span><span class="${late(t)?'late':''}">${dateLabel(t.date)} ${esc(t.time)}</span></a>`).join('')}</section>`
}
export function page(view,cases,action,id){
  const live=cases.filter(c=>!c.archived).sort(sortByDate)
  const scheduled=live.filter(c=>c.date>=today())
  if(view==='billing')return billing.page(cases,action,id)
  if(view==='diary')return top('Court diary',action('create','plus','New case','primary'))+`<div class="practice-body">${schedule(live,action)}${daily(live)}${deadlines(live,true)}${agenda(live.filter(c=>c.date),'All hearing dates')}</div>`
  const bars=[['Active',live.length],['Next 7 days',scheduled.filter(c=>c.date<today(7)).length],['Pinned',live.filter(c=>c.pinned).length]]
  return top('Dashboard',action('create','plus','New case','primary'))+`<div class="practice-body"><div class="row"><h1>Practice overview</h1><p>${dateLabel(today())}</p></div>
    ${billing.totals(cases)}<div class="practice-cols"><section class="block"><h2>Cases</h2><div class="bars">${bars.map(([name,n])=>`<div><meter min="0" max="${live.length||1}" value="${n}"></meter><strong>${n}</strong>${name}</div>`).join('')}</div></section>${agenda(scheduled.slice(0,4))}</div>${schedule(live,action)}${daily(live)}${deadlines(live)}</div>`
}
export function handle(key,id,cases,selected,modal,update,notify){
  if(key==='week'){week=+id?week+Number(id):0;return update()}
  if(key==='desk-pin'){
    const c=cases.find(c=>c.id===id)
    return update({...c,pinned:!c.pinned})
  }
  return billing.handle(key,id,cases,selected,modal,update,notify)
}
