import {today,dateLabel} from './model.js'
import {change} from './matter-data.js'
import {field,select,pair} from './matter-forms.js'

function parseDay(value){
  const date=new Date(value+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)
    throw Error('Enter valid dates in YYYY-MM-DD format.')
  return date
}
function key(date){
  if(date.getUTCFullYear()>9999)throw Error('The calculated date is out of range.')
  return date.toISOString().slice(0,10)
}

// Count civil days, independent of local DST. No court rule is inferred.
export function calculate(data){
  const date=parseDay(data.start)
  const count=Number(data.days)
  if(!Number.isInteger(count)||count<1||count>36500)throw Error('Enter 1 to 36,500 whole days.')
  const holidays=new Set((data.holidays||'').split(/[\s,]+/).filter(Boolean).map(day=>key(parseDay(day))))
  const include=data.first==='include'
  const closed=d=>(data.weekends&&[0,6].includes(d.getUTCDay()))||holidays.has(key(d))
  const advance=()=>date.setUTCDate(date.getUTCDate()+1)
  date.setUTCDate(date.getUTCDate()+count-(include?1:0))
  const initial=key(date)
  const skipped=[]
  if(data.roll)while(closed(date)){
    skipped.push(key(date))
    advance()
  }
  const result=key(date)
  const audit=[
    'Start · '+data.start+' ('+(include?'included':'excluded')+')',
    'Period · '+count+(count===1?' calendar day':' calendar days'),
    'Unadjusted date · '+initial,
    data.roll?'Move a closed final day forward. Weekends '+(data.weekends?'excluded':'allowed')+'.':'No final-day adjustment.',
    data.roll&&'Entered closure dates · '+([...holidays].sort().join(', ')||'None'),
    skipped.length&&'Skipped · '+skipped.join(', '),
    'Proposed date · '+result,
    data.basis&&'Basis · '+data.basis
  ].filter(Boolean).join('\n')
  return {result,audit}
}

export function deadline(cases,modal,save){
  const live=cases.filter(c=>!c.archived)
  if(!live.length)throw Error('Open an active case first.')
  const fields='<div class="deadline-fields">'+select('caseId','Case',live[0].id,live.map(c=>[c.id,c.title]))+
    field('title','Deadline name','','text','required')+
    pair(field('start','Starting date',today(),'date','required'),field('days','Calendar days','','number','min="1" max="36500" required'))+
    select('first','Starting day','exclude',[['exclude','Exclude starting day'],['include','Include starting day']])+
    field('basis','Rule or reason for this period','','text','required')+
    '<label class="row"><input type="checkbox" name="roll">Move a closed final day forward</label>'+
    '<div class="date-options" hidden><label class="row"><input type="checkbox" name="weekends">Treat Saturdays and Sundays as closed</label>'+
    field('holidays','Court closures · YYYY-MM-DD, separated by commas','','textarea','placeholder="2027-01-01, 2027-01-02"')+'</div>'+
    '</div><section class="deadline-check"><h3>Review date</h3><p>Enter the period and closures yourself. Check the governing rules and court calendar. This calculation cannot determine a legal deadline.</p>'+
    '<div class="deadline-preview" aria-live="polite"></div>'+
    '<label class="row"><input type="checkbox" name="reviewed" required>I checked the inputs, assumptions and date.</label></section>'
  modal('Calculate limitation date',fields,'Save deadline',data=>{
    const c=live.find(x=>x.id===data.caseId)
    if(!c||!data.reviewed||!data.title||!data.basis)throw Error('Check the case, deadline name, basis and review box.')
    const {result,audit}=calculate(data)
    if(audit!==shown)throw Error('Review the latest calculation before saving.')
    if(c.register?.tasks?.some(r=>r.category==='Limitation date'&&r.title===data.title&&r.date===result&&!r.done))
      throw Error('This deadline already exists in the case.')
    return save(change(c,'tasks',{id:crypto.randomUUID(),title:data.title,category:'Limitation date',date:result,
      detail:audit,bundle:false,updated:Date.now()}))
  })
  const form=document.querySelector('dialog[open] form')
  const preview=form.querySelector('.deadline-preview')
  let shown=''
  const refresh=()=>{
    const {roll,weekends,holidays,reviewed}=form.elements
    form.querySelector('.date-options').hidden=!roll.checked
    weekends.disabled=holidays.disabled=!roll.checked
    reviewed.checked=false
    shown=''
    reviewed.disabled=true
    try{
      const input=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
      if(!input.start||!input.days){preview.textContent='Enter the period to preview the date.';return}
      const {result,audit}=calculate(input)
      shown=audit
      preview.textContent=dateLabel(result)+'\n'+audit
    }catch(e){preview.textContent=e.message}
    reviewed.disabled=!shown
  }
  const loadHolidays=()=>{form.elements.holidays.value=live.find(c=>c.id===form.elements.caseId.value)?.holidays||''}
  loadHolidays()
  form.elements.caseId.addEventListener('change',()=>{loadHolidays();refresh()})
  form.addEventListener('input',e=>{if(e.target.name!=='reviewed')refresh()})
  refresh()
}
