import {defaults,readTiming,timingFields,eventTimes,wallTime,quietAt} from './reminder-time.js'
import {diaryRows,shift} from './diary.js'
import {reminderSettings,saveReminderSettings} from './store.js'

const initial={...defaults,enabled:true,outcomes:true}
let settings=initial

export async function loadReminders(){
  const saved=await reminderSettings()
  const p=saved.timing
  settings=p?{...readTiming(p),enabled:p.enabled===true,outcomes:p.outcomes===true}:initial
  return saved
}

function nextReminder(cases,p,now){
  const day=wallTime(now,p.zone).slice(0,10)
  let next
  for(const {item,kind,date,c} of diaryRows(cases,day,shift(day,30),false)){
    const at=eventTimes(item,p).alarms.find(ms=>ms>now)
    if(at===undefined||next&&at>=next.at)continue
    next={at,title:c.confidential?'Private case':c.title,kind}
  }
  if(!next)return 'No advance reminders for entries in the next 30 days.'
  const [d,t]=wallTime(next.at,p.zone).split('T')
  return ['Next alert',d,t+(p.zone==='ist'?' IST':' device time'),next.kind==='task'?'Task':'Hearing',next.title].join(' · ')
}

export async function configureReminders(modal,notify,cases){
  const snapshot=await loadReminders()
  const checkbox=(key,label)=>`<label class="row"><input type="checkbox" name="${key}" ${settings[key]?'checked':''}>${label}</label>`
  modal('Diary reminders',
    checkbox('enabled','Show reminders while Juriva is open and visible')+
    checkbox('outcomes','Remind me to record hearing outcomes')+
    timingFields(settings)+'<output data-next-alert aria-live="polite"></output>'+
    '<small>Applies to upcoming hearings and open tasks. For alerts while Juriva is closed, set up Mac Calendar separately under Practice → Court & filing in each case.</small>',
    'Save reminders',async data=>{
      const timing=data.enabled?{...readTiming(data),enabled:true,outcomes:!!data.outcomes}:{...settings,enabled:false}
      await saveReminderSettings({...snapshot,timing})
      settings=timing
      document.querySelector('dialog[open]')?.close()
      notify(timing.enabled?'Diary reminders saved':'Diary reminders paused')
    })
  const form=document.querySelector('dialog[open] [name="morning"]').form
  function preview(){
    form.querySelector('#error').textContent=''
    const enabled=form.elements.enabled.checked
    for(const field of form.querySelectorAll('input:not([name="enabled"]),select'))field.disabled=!enabled
    const output=form.querySelector('[data-next-alert]')
    try{
      output.textContent=enabled?nextReminder(cases,readTiming(Object.fromEntries(new FormData(form))),Date.now()):'In-app reminders paused'
    }catch{output.textContent='Check the alert times to preview your next reminder.'}
  }
  form.oninput=preview
  form.onchange=preview
  preview()
}

// Multiple missed stages collapse to the most recent one. A moved listing
// receives a fresh identity, and an outcome is never a new hearing alert.
export function dueReminders(cases,p,now){
  if(!p.enabled||quietAt(now,p))return []
  const today=wallTime(now,p.zone).slice(0,10)
  const oldest=shift(today,-7),tomorrow=shift(today,1),week=shift(today,7)
  const due=[]
  for(const {kind,c,item,date,time,clash} of diaryRows(cases,oldest,week,false)){
    const isTask=kind==='task'
    if(isTask&&date<today||date>tomorrow&&!item.limitation?.alerts)continue
    const {start,alarms}=eventTimes(item,p)
    if(!Number.isFinite(start))continue
    const key=[kind,c.id,isTask?item.id:'',date,time]
    const title=c.confidential?'Private case':String(c.title).slice(0,48)
    if(!isTask&&(date<today||now>=start&&(time||p.outcomes))){
      if(p.outcomes)due.push({id:JSON.stringify([...key,'outcome']),text:'Record hearing outcome · '+title})
      continue
    }
    const stage=alarms.filter(ms=>ms<=now).at(-1)
    if(stage===undefined)continue
    const label=item.limitation?.alerts?'Limitation date':isTask?'Task':clash?'Hearing conflict':'Hearing'
    due.push({id:JSON.stringify([...key,stage]),text:[label,title,date===today?'Today':date===tomorrow?'Tomorrow':date,time||'All day'].join(' · ')})
  }
  return due
}

export function remind(getCases,notify){
  let seen=new Set()
  function check(){
    if(document.hidden||document.documentElement.hidden||document.querySelector('dialog[open]')||document.querySelector('#status')?.textContent)return
    const now=Date.now()
    if(!settings.enabled||quietAt(now,settings))return
    const due=dueReminders(getCases(),settings,now)
    const pending=due.filter(r=>!seen.has(r.id))
    seen=new Set(due.map(r=>r.id))
    if(pending.length)notify(pending.length===1?pending[0].text:pending.length+' reminders · Open Court diary')
  }
  setTimeout(check,1500)
  setInterval(check,30000)
  window.addEventListener('focus',check)
  document.addEventListener('visibilitychange',check)
}
