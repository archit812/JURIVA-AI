import {esc} from './desk-text.js'
import {shift} from './diary.js'

export const defaults={zone:'ist',before:'18:00',morning:'08:00',lead:30,quietStart:'22:00',quietEnd:'07:00'}
const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
const pad=n=>String(n).padStart(2,'0')
const stamp=(day,time,zone)=>Date.parse(day+'T'+time+(zone==='ist'?'+05:30':''))
export function wallTime(ms,zone){
  if(zone==='ist')return new Date(ms+330*60000).toISOString().slice(0,16)
  const d=new Date(ms)
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')+'T'+pad(d.getHours())+':'+pad(d.getMinutes())
}
export function quietAt(ms,p){
  if(!p.quietStart)return false
  const t=wallTime(ms,p.zone).slice(11)
  return p.quietStart<p.quietEnd?t>=p.quietStart&&t<p.quietEnd:t>=p.quietStart||t<p.quietEnd
}

export function timingFields(p){
  const time=(key,label)=>`<label>${label}<input type="time" name="${key}" value="${esc(p[key])}"></label>`
  return `<label>Time zone<select name="zone"><option value="ist">India (IST)</option><option value="local" ${p.zone==='local'?'selected':''}>Device time</option></select></label>
    <div class="pair">${time('before','Day before')}${time('morning','On the day')}</div>
    <label>Minutes before a timed entry<input type="number" min="1" max="1440" step="1" name="lead" value="${esc(p.lead||'')}"></label>
    <div class="pair">${time('quietStart','Quiet from')}${time('quietEnd','Quiet until')}</div>
    <small>Clear a time to skip that alert. Clear both quiet times to allow alerts at any hour. Quiet alerts move to the end of quiet hours or, for early starts, just before quiet hours begin.</small>`
}
export function readTiming({zone,before,morning,lead,quietStart,quietEnd}){
  if(!['local','ist'].includes(zone)||[before,morning,quietStart,quietEnd].some(t=>t!==''&&!validTime(t)))
    throw Error('Check the time zone and alert times.')
  if(!!quietStart!==!!quietEnd||quietStart&&quietStart===quietEnd)throw Error('Choose two different quiet times or clear both.')
  if(lead!==''&&(!Number.isInteger(+lead)||+lead<1||+lead>1440))throw Error('Choose 1 to 1,440 minutes or leave the field empty.')
  if(!before&&!morning&&!lead)throw Error('Choose at least one reminder time.')
  return {zone,before,morning,lead:lead?+lead:'',quietStart,quietEnd}
}

export function eventTimes(row,p){
  const {date,time}=row
  const at=(day,t)=>stamp(day,t,p.zone)
  const start=at(date,time||(p.morning>'09:00'?p.morning:'09:00'))
  const times=new Set()
  function add(ms){
    if(!Number.isFinite(ms)||time&&ms>start)return
    if(quietAt(ms,p)){
      const wall=wallTime(ms,p.zone)
      const d=wall.slice(0,10),t=wall.slice(11)
      const end=at(t<p.quietEnd?d:shift(d,1),p.quietEnd)
      const begin=at(t>=p.quietStart?d:shift(d,-1),p.quietStart)
      ms=end<=start?end:begin-60000
    }
    if(ms<=start&&!quietAt(ms,p))times.add(ms)
  }
  if(row.limitation?.alerts){
    for(const days of [7,3,1])add(at(shift(date,-days),p.morning||p.before||'08:00'))
    return {start,alarms:[...times].sort((a,b)=>a-b)}
  }
  if(p.before)add(at(shift(date,-1),p.before))
  if(p.morning)add(at(date,p.morning))
  if(time&&p.lead)add(start-p.lead*60000)
  return {start,alarms:[...times].sort((a,b)=>a-b)}
}
