import {daily} from './practice-tools.js'
import {tasksFor,late,link} from './matter-data.js'
import {esc,top} from './desk.js'
import {icon as i} from './icons.js'
import {dateLabel,today,sortByDate} from './model.js'
const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0})
const flows=rows=>rows.flatMap(c=>(c.invoices||[]).map(r=>({...r,c}))).sort((a,b)=>a.due.localeCompare(b.due))
const total=rows=>money(rows.reduce((n,r)=>n+r.paise,0))
export function totals(cases){
  const rows=flows(cases)
  const groups=[['Outstanding',rows.filter(r=>!r.paid)],['Overdue',rows.filter(r=>!r.paid&&r.due<today())],['Paid',rows.filter(r=>r.paid)]]
  return `<div class="totals">${groups.map(([label,data])=>`<a href="#billing"><span>${label}</span><strong>${total(data)}</strong></a>`).join('')}</div>`
}
let week=0
function schedule(cases,action){
  const tasks=tasksFor(cases)
  const days=Array.from({length:7},(_,n)=>today(week+n))
  const title=d=>new Date(d+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric'})
  return `<section class="block"><div class="row"><h2>Hearings & deadlines</h2><div class="week">${dateLabel(days[0])} – ${dateLabel(days[6])}
    ${action('week','arrow-left','Previous week','icon','-7')}${action('week','cal','Today','','0')}${action('week','arrow-right','Next week','icon','7')}</div></div>
    <div class="days">${days.map(d=>`<div><strong>${title(d)}</strong>${cases.filter(c=>c.date===d).map(c=>`<a href="#case/${c.id}"><em>${esc(c.time||'All day')}</em>${esc(c.title)}</a>`).join('')}${tasks.filter(({t})=>t.date===d).map(({c,t})=>`<a class="due-event" href="${link(c,'tasks')}"><em>${esc(t.category)} · ${esc(t.time||'All day')}</em>${esc(t.title)}</a>`).join('')}</div>`).join('')}</div></section>`
}
export function agenda(cases,label='Upcoming hearings'){
  return `<section class="block agenda"><h2>${label}</h2>${cases.map(c=>`<a href="#case/${c.id}"><span>${esc(c.title)}<em>${esc(c.court)}</em></span><span>${dateLabel(c.date)}<em>${esc(c.time)}</em></span></a>`).join('')||'<p>No hearings scheduled</p>'}</section>`
}
function deadlines(cases){
  const list=tasksFor(cases).filter(({t})=>t.date)
  if(!list.length)return ''
  return `<section class="block agenda"><div class="row"><h2>Task deadlines</h2><a href="#tasks">All tasks</a></div>${list.slice(0,8).map(({c,t})=>`<a href="${link(c,'tasks')}"><span>${esc(t.title)}<em>${esc(c.title)}</em></span><span class="${late(t)?'late':''}">${dateLabel(t.date)} ${esc(t.time)}</span></a>`).join('')}</section>`
}
export function page(view,cases,action,id){
  const live=cases.filter(c=>!c.archived).sort(sortByDate)
  const scheduled=live.filter(c=>c.date>=today())
  if(view==='billing'){
    const focus=cases.find(c=>c.id===id)
    const list=focus?[focus]:cases
    return top('Billing',live.length&&!focus?.archived?action('invoice','plus','Add invoice','primary'):'')+`<div class="practice-body">
      <div class="row"><h1>${focus?esc(focus.title):'Invoices'}</h1>${focus?'<a href="#billing">All invoices</a>':''}</div>
      ${totals(list)}
      <section class="block invoices">${flows(list).map(r=>`<div class="invoice"><a href="#case/${r.c.id}">${esc(r.c.title)}<em>${esc(r.title)}</em></a>
        <span>${esc(r.c.client)}</span><span>Due ${dateLabel(r.due)}</span><strong>${money(r.paise)}</strong>
        <span class="stage-dot" data-stage="${r.paid?'Paid':r.due<today()?'Overdue':'Open'}">${r.paid?'Paid':r.due<today()?'Overdue':'Pending'}</span>
        ${r.c.archived?'Archived':action('settle',r.paid?'history':'check',r.paid?'Mark unpaid':'Mark paid','',r.id)}</div>`).join('')||'<p>No invoices yet. Add an invoice to an active case to get started.</p>'}</section>
      <p>Invoices are saved locally. Juriva doesn’t send invoices or collect payments.</p></div>`
  }
  if(view==='diary')return top('Court diary',action('create','plus','New case','primary'))+`<div class="practice-body">${schedule(live,action)}${daily(live)}${deadlines(live)}${agenda(live.filter(c=>c.date),'All hearing dates')}</div>`
  const bars=[['Active',live.length],['Next 7 days',scheduled.filter(c=>c.date<today(7)).length],['Pinned',live.filter(c=>c.pinned).length]]
  return top('Dashboard',action('create','plus','New case','primary'))+`<div class="practice-body"><div class="row"><h1>Practice overview</h1><p>${dateLabel(today())}</p></div>
    ${totals(cases)}<div class="practice-cols"><section class="block"><h2>Cases</h2><div class="bars">${bars.map(([name,n])=>`<div><meter min="0" max="${live.length||1}" value="${n}"></meter><strong>${n}</strong>${name}</div>`).join('')}</div></section>${agenda(scheduled.slice(0,4))}</div>${schedule(live,action)}${daily(live)}${deadlines(live)}</div>`
}
export function handle(key,id,cases,selected,modal,update){
  if(key==='week'){week=+id?week+Number(id):0;return update()}
  if(key==='desk-pin'){
    const c=cases.find(c=>c.id===id)
    return update({...c,pinned:!c.pinned})
  }
  if(key==='settle'){
    const c=cases.find(c=>c.invoices?.some(r=>r.id===id))
    return update({...c,invoices:c.invoices.map(r=>r.id===id?{...r,paid:!r.paid,paidAt:r.paid?null:Date.now()}:r)})
  }
  modal('Add invoice',`<label>Case<select name="caseId" required>${cases.filter(c=>!c.archived).map(c=>`<option value="${c.id}" ${selected===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select></label>
  <label>Description<input name="title" required maxlength="160"></label><div class="pair"><label>Amount (₹)<input name="amount" type="number" min=".01" max="999999999" step=".01" required></label><label>Due date<input name="due" type="date" value="${today(7)}" required></label></div>`,'Save invoice',data=>{
    if(!data.title)throw Error('Enter an invoice description.')
    const c=cases.find(c=>c.id===data.caseId)
    const row={id:crypto.randomUUID(),title:data.title,paise:Math.round(Number(data.amount)*100),due:data.due,paid:false}
    return update({...c,invoices:[...(c.invoices||[]),row]})
  })
}
