import {contextRows} from './matter-data.js'
import {dateLabel,sourceLabel} from './model.js'
import {getFile} from './store.js'
import {invoke,native} from './native.js'

export const skills = [
  ['Hearing brief','gavel','Prepare a hearing brief with a factual summary, disputed issues, likely objections and a checklist.'],
  ['Case summary','doc-text','Summarise the case, separating the record from disputed facts and unresolved questions.'],
  ['Arguments','scale','Build an argument note with supporting evidence, counterarguments and possible replies.'],
  ['Draft notice','pen','Draft a notice for review. Leave placeholders for missing details, relief and any unconfirmed dates.'],
  ['Client update','chat','Write a concise update for the client covering progress, the next hearing and information we need.'],
  ['Chronology','clock','Build a chronological list of events with dates and sources. Flag uncertain dates separately.']
]
export function sources(c){
  const details=[c.title,c.number,c.court,c.stage,c.client&&'Client · '+c.client,
    c.date&&'Next hearing · '+dateLabel(c.date)+' '+(c.time||'')].filter(Boolean).join('\n')
  return [
    {label:'Case details',text:details,kind:'details'},
    ...c.notes.filter(n=>n.section!=='Private notes').map(n=>({
      note:true,label:[n.section,sourceLabel(c,n)].filter(Boolean).join(' · '),text:n.text,kind:n.section})),
    ...(c.research||[]).map(r=>({label:'Research · '+r.title,text:[r.source,r.text].filter(Boolean).join('\n'),kind:'Research'})),
    ...(c.drafts||[]).map(d=>({label:'Draft · '+d.title,text:d.text,kind:'Draft'})),
    ...contextRows(c),
    ...c.docs.map(d=>({label:d.name,file:d,kind:'File'}))
  ]
}
export async function readFile(c,d,mac){
  const blob=await getFile(c.id,d.id)
  if(!blob) throw Error('This file is no longer available.')
  let pages
  if(/\.txt$/i.test(d.name)) pages=[await blob.text()]
  else if(mac && /\.pdf$/i.test(d.name)) pages=await invoke('read_pdf',new Uint8Array(await blob.arrayBuffer()))
  else throw Error('Choose a TXT file or a text PDF on Mac.')
  const records=pages.map((s,k)=>({kind:'File',label:d.name+(pages.length>1||/\.pdf$/i.test(d.name)?' · p. '+(k+1):''),text:s.trim()})).filter(r=>r.text)
  if(!records.length)throw Error('No readable text found. Scans need OCR.')
  return {records,skipped:pages.length-records.length}
}
export function offline(skill,rows){
  const from=(kinds)=>rows.filter(r=>kinds.includes(r.kind)).map(r=>r.text+' [S'+r.id+']').join('\n\n')
  const info=from(['details'])
  const facts=from(['Case summary','Key facts','Last hearing'])
  const exhibits=from(['Research','File','Draft'])
  const args=from(['Arguments'])
  const objections=from(['Likely objections'])
  const checklist=from(['Documents to carry'])
  const check='[To confirm]'
  const section=(heading,copy)=>heading+'\n'+(copy||check)
  const entries={
    'Hearing brief':[info,section('Facts and procedural history',facts),section('Submissions',args),
      section('Likely objections',objections),section('Documents to carry',checklist),exhibits&&section('Supporting material',exhibits)],
    'Case summary':[info,section('Record',facts),section('Issues to review',[args,objections].filter(Boolean).join('\n\n')),exhibits],
    'Arguments':[info,section('Position',args),section('Support in the record',[facts,exhibits].filter(Boolean).join('\n\n')),
      section('Anticipated objections',objections),section('Proposed response','[Review the evidence and add a response]')],
    'Draft notice':['To [recipient and address]',info,'Dear [recipient],',section('Background for review',facts),
      section('Requested action','[Specify the relief and confirm the response period]'),'Yours faithfully,\n[Name and capacity]'],
    'Client update':['Dear [client],', 'Here is an update on your matter.',info,section('Current position',facts),
      section('Documents to prepare',checklist),'Kind regards,\n[Name]'],
    'Chronology':[info,section('Events to arrange by date',[facts,exhibits].filter(Boolean).join('\n\n'))]
  }
  const body=entries[skill].filter(Boolean).join('\n\n')
  return {title:skill,body,checks:['Review each entry and fill any placeholders. This template copies records without interpreting them.'],
    evidence:rows.filter(r=>body.includes('[S'+r.id+']')).map(r=>({id:r.id,quote:r.text.slice(0,220)}))}
}

export function numbered(rows){
  if(!rows.length)throw Error('Select at least one source.')
  if(rows.length>80 || rows.reduce((sum,r)=>sum+r.text.length+r.label.length,0)>60000)
    throw Error('Select fewer pages or records. The limit is 80 sources and 60,000 characters.')
  return rows.map(({label,text,kind},index)=>({id:index+1,label,text,kind}))
}
function checked(result,records){
  const valid=(s,max)=>typeof s==='string' && s.trim() && s.length<=max
  if(!valid(result?.title,180)||!valid(result.body,100000)||!Array.isArray(result.checks)||
     !result.checks.every(s=>valid(s,2000))||!Array.isArray(result.evidence))throw Error('Incomplete draft. Retry with a shorter task.')
  const normalize=s=>s.replace(/\s+/g,' ').trim()
  const supported=new Set()
  for(const item of result.evidence){
    const record=records.find(r=>r.id===item?.id)
    if(!record || !valid(item.quote,2000)||!normalize(record.text).includes(normalize(item.quote)))
      throw Error('A supporting quote could not be located in the selected records. Review the sources and retry.')
    supported.add(item.id)
  }
  for(const match of result.body.matchAll(/\[S(\d+)\]/g)){
    if(!supported.has(+match[1]))throw Error('A source reference has no matching excerpt. Review the sources and retry.')
  }
  if(!supported.size)result.checks.unshift('No supporting excerpts returned. Verify all factual claims before use.')
  return result
}

export async function execute(task,approved,step,progress,signal){
  const catalogue=approved.map(({id,label,kind})=>({id,label,kind}))
  const plan=await step('plan',task,JSON.stringify(catalogue))
  signal.throwIfAborted()
  if(![...skills.map(s=>s[0]),'Custom draft'].includes(plan?.skill)||!Array.isArray(plan.ids)||!plan.ids.length||
     !plan.ids.every(id=>approved.some(r=>r.id===id)))throw Error('Invalid source selection. No record text was sent.')
  const selected=approved.filter(r=>plan.ids.includes(r.id))
  progress(plan.skill,selected)
  signal.throwIfAborted()
  const result=await step('write',task,JSON.stringify({skill:plan.skill,sources:selected}))
  signal.throwIfAborted()
  return checked(result,selected)
}

export async function exportDraft(title,body,mac){
  if(!title.trim()||!body.trim()||title.length>180||body.length>100000)throw Error('Check title and draft length.')
  if(mac)return invoke('export_pdf',{title,body})
  const area=document.createElement('article')
  area.id='draft-print'
  const heading=document.createElement('h1')
  heading.textContent=title
  area.append('JURIVA   /   WORKING DRAFT',heading,body)
  document.body.append(area)
  document.body.classList.add('draft-printing')
  const clear=()=>{area.remove();document.body.classList.remove('draft-printing')}
  window.addEventListener('afterprint',clear,{once:true})
  try{if(native)await invoke('print_brief');else window.print()}catch(e){clear();throw e}
}
