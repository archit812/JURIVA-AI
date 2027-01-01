import {personal} from './recovery.js'
import {diary,dashboardWeek} from './diary.js'
import {daily} from './practice-tools.js'
import {tasksFor,late,link} from './matter-data.js'
import {esc,top} from './desk.js'
import {dateLabel,today,sortByDate} from './model.js'
import * as billing from './billing.js'
export {totals} from './billing.js'
let week=0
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
  if(view==='diary')return top('Court diary','<div class="diary-actions">'+(personal()?'<a class="cause-link" href="#client-reminders">Client reminders</a><a class="cause-link" href="#calendar-sync">Calendar sync</a>':'')+'<a class="cause-link" href="#court-updates">Court updates</a>'+action('reminders','bell','Reminders')+action('create','plus','New case','primary')+'</div>')+`<div class="practice-body">${diary(live)}${daily(live)}${deadlines(live,true)}${agenda(live.filter(c=>c.date),'All hearing dates')}</div>`
  const bars=[['Active',live.length],['Next 7 days',scheduled.filter(c=>c.date<today(7)).length],['Pinned',live.filter(c=>c.pinned).length]]
  return top('Dashboard',action('create','plus','New case','primary'))+`<div class="practice-body"><div class="row"><h1>Practice overview</h1><p>${dateLabel(today())}</p></div>
    ${billing.totals(cases)}<div class="practice-cols"><section class="block"><h2>Cases</h2><div class="bars">${bars.map(([name,n])=>`<div><meter min="0" max="${live.length||1}" value="${n}"></meter><strong>${n}</strong>${name}</div>`).join('')}</div></section>${agenda(scheduled.slice(0,4))}</div>${dashboardWeek(live,today(week),action)}${daily(live)}${deadlines(live)}</div>`
}
export function handle(key,id,cases,selected,modal,update,notify){
  if(key==='week'){week=+id?week+Number(id):0;return update()}
  if(key==='desk-pin'){
    const c=cases.find(c=>c.id===id)
    return update({...c,pinned:!c.pinned})
  }
  return billing.handle(key,id,cases,selected,modal,update,notify)
}
