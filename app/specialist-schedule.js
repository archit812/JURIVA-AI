import {calculate} from './deadline.js'
import {field,select,pair} from './matter-forms.js'
import {pending,change} from './matter-data.js'
import {today} from './model.js'

// Each line is relative to the same event. Reuse the reviewed civil-day rules.
export function milestones(data){
  const lines=data.lines.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  if(!data.basis||!lines.length||lines.length>24)throw Error('Enter the basis and 1–24 milestones.')
  const seen=new Set()
  return lines.map(line=>{
    const match=line.match(/^(\d{1,5})\s+(.{1,240})$/u)
    if(!match)throw Error('Start each line with calendar days followed by a task name.')
    const [,days,name]=match,title=name.trim()
    if(!title)throw Error('Enter a task name.')
    const {result:date,audit}=calculate({...data,days})
    const key=date+' '+title.toLowerCase()
    if(seen.has(key))throw Error('A milestone is listed twice.')
    seen.add(key)
    return {date,title,detail:audit}
  }).sort((a,b)=>a.date.localeCompare(b.date))
}
export function addTasks(c,tasks){
  let next=c
  for(const t of tasks){
    if(pending(next).some(r=>r.title.toLowerCase()===t.title.toLowerCase()&&r.date===t.date))
      throw Error('Already scheduled · '+t.title+'. No tasks added.')
    next=change(next,'tasks',{...t,id:crypto.randomUUID(),category:'Follow-up',updated:Date.now(),bundle:false})
  }
  return next
}
export function schedule(c,area,modal,save){
  let shown
  modal('Build schedule',pair(field('start',area==='insolvency'?'IBC commencement':'Starting date',today(),'date','required'),
    select('first','Starting day','exclude',[['exclude','Exclude'],['include','Include']]))+
    field('basis','Verified rule, order or other basis','','text','required')+
    '<p>One line per milestone. Count calendar days from the same start each time. Check the applicable rule and any extensions.</p>'+
    field('lines','Days and task name','','textarea','required placeholder="7 Review evidence&#10;21 Prepare response"')+
    '<label class="row"><input name="roll" type="checkbox">Move a closed final day forward</label>'+
    '<label class="row"><input name="weekends" type="checkbox">Count weekends as closed</label>'+
    field('holidays','Other closure dates · YYYY-MM-DD',c.holidays||'','textarea')+
    '<div class="plan-preview" role="status"></div><label class="row"><input type="checkbox" name="confirmed" required>I checked the dates and counting rules.</label>',
    'Add to tasks',data=>{
      const rows=milestones(data)
      if(!data.confirmed||shown!==JSON.stringify(rows))throw Error('Check the updated schedule first.')
      return save(addTasks(c,rows))
    })
  const form=document.querySelector('dialog[open] form')
  const refresh=()=>{
    const {confirmed,weekends,holidays,roll}=form.elements
    confirmed.checked=false
    weekends.disabled=holidays.disabled=!roll.checked
    const node=form.querySelector('.plan-preview')
    shown=''
    try{
      const rows=milestones(Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()])))
      node.textContent=rows.map(r=>r.date+' · '+r.title+'\n'+r.detail).join('\n\n')
      shown=JSON.stringify(rows)
    }catch(e){node.textContent=e.message}
    confirmed.disabled=!shown
  }
  form.addEventListener('input',e=>{if(e.target.name!=='confirmed')refresh()})
  refresh()
}
