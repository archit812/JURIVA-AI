import {today,dateLabel,matches,sourceLabel} from './model.js'
import {courtId} from './ecourts.js'

// Optional collections keep earlier local cases readable without a rewrite.
export const groups = {
  people: ['Parties', 'party', 'users'],
  events: ['Chronology', 'event', 'clock'],
  exhibits: ['Exhibits', 'exhibit', 'files'],
  tasks: ['Tasks', 'task', 'check'],
  hearings: ['Hearings', 'hearing', 'cal'],
  closures: ['Closure', 'closure', 'history']
}
export const kinds=['Civil','Commercial','Criminal','Writ','Family','Advisory','Moot','Other']
export const items=(c,key)=>c.register?.[key]||[]
export const pending=c=>items(c,'tasks').filter(t=>!t.done)
export const dueSoon=t=>t.date>=today()&&t.date<today(7)
export const late=t=>!t.done&&t.date&&(t.date<today()||
  (t.date===today()&&t.time&&t.time<new Date().toTimeString().slice(0,5)))
const deadlineOrder=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'').localeCompare(b.time||'')
export const clientWork=c=>pending(c).filter(t=>t.category==='Client response').length
export const link=(c,key)=>'#case/'+c.id+'/file/'+key
export const ordered=(c,key)=>{
  const rows=items(c,key).slice()
  if(key==='tasks')return rows.sort((a,b)=>Number(!!a.done)-Number(!!b.done)||deadlineOrder(a,b))
  if(key==='events')return rows.sort((a,b)=>a.date.localeCompare(b.date))
  if(key==='hearings'||key==='closures')return rows.sort((a,b)=>b.date.localeCompare(a.date))
  if(key==='exhibits')return rows.sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true}))
  return rows
}
export const listingKeys=['date','time','bench','room','purpose','itemNumber']
export const listing=c=>Object.fromEntries(listingKeys.map(k=>[k,c[k]||'']))
export const scheduleText=c=>[dateLabel(c.date),c.time,c.room&&'Courtroom '+c.room,c.bench,c.itemNumber&&"Item "+c.itemNumber,c.purpose].filter(Boolean).join(' · ')
export function change(c,key,item,remove=false){
  const all=items(c,key)
  const rows=remove?all.filter(r=>r.id!==item.id):all.some(r=>r.id===item.id)?all.map(r=>r.id===item.id?item:r):[item,...all]
  const next={...c,register:{...c.register,[key]:rows}}
  if(key==='people'&&c.clientPartyId===item.id){
    if(remove||!['Client','Represented party'].includes(item.role))delete next.clientPartyId
    else next.client=item.title
  }
  return next
}
export function references(c,id){
  if(c.documentRequests?.some(r=>r.items.some(x=>x.digital?.doc===id)))return true
  if(c.specialistEntries?.some(r=>r.source===id))return true
  if(c.specialistReviews?.some(r=>Object.values(r.clips).some(x=>x.source===id)))return true
  if(c.preparation?.some(r=>r.source===id))return true
  return Object.keys(groups).some(key=>items(c,key).some(r=>[r.source,r.pleading,r.certifiedFile].includes(id)||r.responses?.some(x=>x.pleading===id)))
}
export function sourceInfo(c,r){
  return [sourceLabel(c,r),r.pleading&&'Pleading · '+sourceLabel(c,{source:r.pleading}),
    r.certifiedFile&&'Certified copy · '+sourceLabel(c,{source:r.certifiedFile})].filter(Boolean)
}
export const normalize=v=>(v||'').replace(/\s+/g,'').toLowerCase()
export function duplicate(cases,data,id){
  const cnr=courtId(data.cnr)
  return cases.find(c=>c.id!==id && (
    (normalize(data.number)&&normalize(c.number)===normalize(data.number)&&normalize(c.court)===normalize(data.court))||
    (cnr&&courtId(c.cnr)===cnr)))
}

// Contact details stay local. Never include them in search, AI context or print.
export function summary(c,key,r){
  const date=v=>v?dateLabel(v):''
  const title=r.title
  const parts={
    people:[title,r.role,r.representative,r.counsel,r.authority,r.service,r.method,date(r.served),date(r.filed)],
    events:[date(r.date),title,r.position,r.detail],
    exhibits:[r.number,title,r.form,r.witness,r.status,r.position,r.issue,r.respondent,r.reason,date(r.decision),...(r.responses||[]).map(x=>[x.party,x.position,x.reason,x.issue,date(x.decision),sourceLabel(c,{source:x.pleading})].filter(Boolean).join(' · '))],
    tasks:[r.done?'Completed':'Open',title,r.category,date(r.date),r.time,r.owner,r.detail],
    hearings:[scheduleText(r),title,r.detail],
    closures:[date(r.date),title,r.detail]
  }
  return [...parts[key],...sourceInfo(c,r)].filter(Boolean).join(' · ')
}
export function registryMatches(c,key,q){
  return ordered(c,key).filter(r=>matches(q,summary(c,key,r),r.date,r.filed,r.served,r.received,r.tendered,r.inspected,r.certified))
}
export function contextRows(c){
  return Object.keys(groups).flatMap(key=>ordered(c,key).map(r=>({
    label:groups[key][0]+' · '+r.title,
    text:summary(c,key,r),
    kind:({events:'Key facts',exhibits:'Research',people:'details',hearings:'Last hearing',tasks:'Documents to carry',closures:'details'})[key]
  })))
}
export function tasksFor(cases,filter='open'){
  return cases.filter(c=>!c.archived).flatMap(c=>items(c,'tasks').map(t=>({c,t})))
    .filter(({t})=>filter==='completed'?t.done:!t.done&&(
      filter==='open'||filter==='late'&&late(t)||filter==='week'&&dueSoon(t)||filter==='client'&&t.category==='Client response'))
    .sort((a,b)=>deadlineOrder(a.t,b.t))
}
