import {today,dateLabel} from './model.js'
import {change,items,normalize} from './matter-data.js'
import {field,select,pair} from './matter-forms.js'
import {calculate,calendar,dates,rules} from './limitation.js'
export {calculate}

const checkbox=(key,name,on)=>`<label class="row"><input type="checkbox" name="${key}" ${on?'checked':''}>${name}</label>`
const values=form=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
const nameKey=r=>normalize(r.title)+'@'+r.date
const duplicate=()=>Error('This deadline already exists in the case.')
const usesCalendar=p=>p.roll||p.unit==='working'

function parameters(data,c){
  const {start,first,days,unit,rule,basis,copyFrom,copyTo}=data
  const p={start,first,days:String(Number(days)),unit,rule,basis,copyFrom,copyTo,roll:!!data.roll,weekends:!!data.weekends,
    sundays:!!data.sundays,alerts:!!data.alerts,extra:''}
  if(usesCalendar(p)){
    const supplied=dates(data.holidays),saved=new Set(dates(c.holidays))
    if([...saved].some(d=>!supplied.includes(d)))throw Error('Change saved court closures in Court holidays.')
    p.extra=supplied.filter(d=>!saved.has(d)).join(', ')
  }
  return p
}
function run(p,c){
  const overrides=usesCalendar(p)?{holidays:[c.holidays,p.extra].filter(Boolean).join(', '),openings:c.openings}:{}
  const result=calculate({...p,...overrides})
  const reminder=p.alerts?'7 days, 3 days and 1 day before':'Standard diary timing'
  return {...result,audit:result.audit+'\nReminders · '+reminder}
}

function revised(t,calc){
  const prior=t.date===calc.result?'':(t.dateHistory?t.dateHistory+'\n':'')+today()+' · '+t.date+' → '+calc.result
  return {...t,date:calc.result,detail:calc.audit,updated:Date.now(),...(prior?{dateHistory:prior}:{})}
}

// Preserve task-specific additional closure dates. A case calendar revision
// never changes a completed deadline or a legacy task with no reviewed inputs.
export function revision(c,holidays,openings){
  const next={...c,...calendar(holidays,openings)}
  const changed=[],seen=new Map()
  let manual=0
  const tasks=items(c,'tasks').map(t=>{
    if(t.done||t.category!=='Limitation date')return t
    if(!t.limitation){manual++;return t}
    if(!usesCalendar(t.limitation))return t
    const result=run(t.limitation,next)
    if(result.audit===t.detail&&result.result===t.date)return t
    if(result.result!==t.date)changed.push(t.title+' · '+t.date+' → '+result.result)
    return revised(t,result)
  })
  for(const t of tasks){
    if(t.done||t.category!=='Limitation date')continue
    const k=nameKey(t)
    if(seen.has(k)&&seen.get(k)!==t.id&&changed.length)throw duplicate()
    seen.set(k,t.id)
  }
  return {record:{...next,register:{...next.register,tasks}},changed,manual}
}

export function editCalendar(c,modal,save){
  let shown
  const fields=field('holidays','Court closures · YYYY-MM-DD',c.holidays,'textarea','placeholder="2028-01-26, 2028-03-01"')+
    field('openings','Special working dates · YYYY-MM-DD',c.openings,'textarea')+
    '<p>Use the official calendar for this court. Separate dates with commas or new lines. Working dates override weekly closures.</p>'+
    '<div class="deadline-preview" aria-live="polite"></div><div data-review hidden>'+
    checkbox('confirmDates','I reviewed the revised dates and reminders.',false)+'</div>'
  modal('Court holidays',fields,'Save holidays',data=>{
    const {record,changed}=revision(c,data.holidays,data.openings)
    if(changed.length&&(!data.confirmDates||shown!==JSON.stringify(changed)))throw Error('Review the changed deadlines before saving.')
    return save(record)
  })
  const form=document.querySelector('dialog[open] form')
  function review(){
    const check=form.elements.confirmDates,out=form.querySelector('.deadline-preview')
    const panel=form.querySelector('[data-review]')
    check.checked=false
    shown=''
    panel.hidden=true
    form.querySelector('#error').textContent=''
    try{
      const {changed,manual}=revision(c,form.elements.holidays.value,form.elements.openings.value)
      shown=JSON.stringify(changed)
      panel.hidden=!changed.length
      out.textContent=[changed.length?'Deadlines that will move':'No calculated deadlines move.',...changed,
        manual&&'Review manually · '+manual+' open limitation dates without saved calculation inputs.'].filter(Boolean).join('\n')
    }catch(e){out.textContent=e.message}
    check.required=!panel.hidden
  }
  form.oninput=e=>{if(e.target.name!=='confirmDates')review()}
  review()
}

export function deadline(cases,modal,save,existing){
  const live=cases.filter(c=>!c.archived)
  if(!live.length)throw Error('Open an active case first.')
  const p=existing?.limitation||{}
  const fields='<div class="deadline-fields">'+select('caseId','Case',live[0].id,live.map(c=>[c.id,c.title]))+
    field('title','Deadline name',existing?.title,'text','required')+
    select('rule','Proceeding',p.rule||'manual',[['manual','Manual period'],...rules.map(r=>[r.id,r.article+' · '+r.label])])+
    '<p data-rule hidden></p>'+
    pair(field('start','Starting date',p.start||today(),'date','required'),
      select('first','Starting day',p.first||'exclude',[['exclude','Exclude starting day'],['include','Include starting day']]))+
    pair(field('days','Period',p.days,'number','min="1" max="36500" required'),
      select('unit','Count by',p.unit||'days',[['days','Calendar days'],['working','Working days'],['months','Months'],['years','Years']]))+
    field('basis','Rule or reason for this period',p.basis,'text','required')+
    `<details class="record-more" ${p.copyFrom?'open':''}><summary>Certified-copy exclusion</summary>
      <p>Enter only the eligible interval you confirmed, including both endpoints. Check Section 12 where applicable. Do not include preparation before the copy application.</p>
      ${pair(field('copyFrom','First excluded date',p.copyFrom,'date'),field('copyTo','Last excluded date',p.copyTo,'date'))}</details>`+
    checkbox('roll','Move a closed final day forward',p.roll)+
    '<div class="date-options" hidden>'+checkbox('weekends','Treat Saturdays and Sundays as closed',p.weekends)+
    checkbox('sundays','Close Sundays only',p.sundays)+
    field('holidays','Case closures and extra closed dates · YYYY-MM-DD','','textarea')+
    '<p data-working></p></div></div>'+
    '<section class="deadline-check"><h3>Review date</h3><p>Check the governing law, trigger, exclusions and actual court calendar. Special or local rules may change the result.</p>'+
    '<div class="deadline-preview" aria-live="polite"></div>'+
    checkbox('alerts','Remind me 7 days, 3 days and 1 day before',p.alerts??true)+
    '<p>Uses your diary time and quiet hours. Enable Mac Calendar separately for alerts while Juriva is closed.</p>'+
    '<label class="row"><input type="checkbox" name="reviewed" required>I checked the inputs, assumptions and date.</label></section>'
  let shown=''
  function proposal(data){
    const c=live.find(x=>x.id===data.caseId)
    if(!c)throw Error('Choose an active case.')
    const params=parameters(data,c)
    const result=run(params,c)
    return {c,params,result,key:JSON.stringify([c.id,data.title,params,result])}
  }
  modal(existing?'Recalculate limitation date':'Calculate limitation date',fields,'Save deadline',data=>{
    if(!data.reviewed||!data.title||!data.basis)throw Error('Check the name, basis and review box.')
    const {c,params,result,key}=proposal(data)
    if(key!==shown)throw Error('Review the latest calculation before saving.')
    const task={...existing,id:existing?.id||crypto.randomUUID(),title:data.title,category:'Limitation date',
      date:existing?.date||result.result,limitation:params,bundle:existing?.bundle||false,done:false}
    const next=revised(task,result)
    if(items(c,'tasks').some(r=>r.id!==task.id&&r.category==='Limitation date'&&!r.done&&nameKey(r)===nameKey(next)))throw duplicate()
    return save(change(c,'tasks',next))
  })
  const form=document.querySelector('dialog[open] form'),el=form.elements
  const preview=form.querySelector('.deadline-preview')
  function loadCalendar(){
    const c=live.find(c=>c.id===el.caseId.value)
    el.holidays.value=[c.holidays,p.extra].filter(Boolean).join(', ')
    form.querySelector('[data-working]').textContent='Special working dates · '+(c.openings||'None recorded')
  }
  function syncRule(changed){
    const rule=rules.find(r=>r.id===el.rule.value)
    const hint=form.querySelector('[data-rule]')
    hint.hidden=!rule
    if(rule){
      hint.textContent='India · Limitation Act, 1963 · Article '+rule.article+'. Start from the decree or order date. Verify applicability, including Sections 4, 12 and 29.'
      el.days.value=rule.days
      el.first.value='exclude'
      el.unit.value='days'
      if(changed){
        el.basis.value='Limitation Act, 1963 · Article '+rule.article
        el.roll.checked=true
      }
    }else if(changed){
      el.days.value=el.basis.value=''
    }
    el.days.readOnly=!!rule
    for(const select of [el.unit,el.first])for(const opt of select.options)opt.disabled=!!rule&&!opt.selected
  }
  function refresh(e){
    if(e?.target===el.reviewed)return
    if(e?.target===el.rule)syncRule(true)
    if(e?.target===el.caseId)loadCalendar()
    if(e?.target===el.weekends&&el.weekends.checked)el.sundays.checked=false
    if(e?.target===el.sundays&&el.sundays.checked)el.weekends.checked=false
    const show=el.roll.checked||el.unit.value==='working'
    form.querySelector('.date-options').hidden=!show
    el.weekends.disabled=el.sundays.disabled=el.holidays.disabled=!show
    el.reviewed.checked=false
    form.querySelector('#error').textContent=''
    shown=''
    try{
      const input=values(form)
      if(!input.start||!input.days)preview.textContent='Enter the period to preview the date.'
      else{
        const {result,key}=proposal(input)
        preview.textContent=dateLabel(result.result)+'\n'+result.audit
        shown=key
      }
    }catch(e){preview.textContent=e.message}
    el.reviewed.disabled=!shown
  }
  loadCalendar()
  syncRule(false)
  form.oninput=form.onchange=refresh
  refresh()
}
