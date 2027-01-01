import {dateLabel,sourceLabel,today} from './model.js'
import {ordered,scheduleText,pending} from './matter-data.js'

const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
  .replace(/\b(?:versus|vs|v)\b|बनाम/g,'v')
const examples='Try “Open Sharma versus Kapoor” or “Prepare a brief for Sharma versus Kapoor”.'
const destinations=new Map([
  ['firm workspace','firm'],['connections','connections'],['dashboard','dashboard'],['moot court','moot'],['all tools','tools'],['archived cases','archive'],
  ['cases','cases'],['case folders','cases'],['my cases','cases'],['court diary','diary'],['calendar','diary'],
  ['tasks','tasks'],['my tasks','tasks'],['contacts','contacts'],['billing','billing'],['general chat','assistant'],
  ['बिलिंग','billing'],['कोर्ट डायरी','diary'],['केस','cases']
])

const sections=[
  ['Specialist review','specialist',['specialist','specialist review','practice area']],
  ['Documents','documents',['documents','files','दस्तावेज','डॉक्यूमेंट्स']],
  ['Research','research',['research','saved research','रिसर्च']],
  ['Drafting','drafts',['drafts','drafting','ड्राफ्ट']],
  ['Case chat','chat',['case chat','chat']],
  ['Hearing history','file/hearings',['hearings','hearing history','सुनवाई']],
  ['Parties','file/people',['parties','people']],
  ['Exhibits','file/exhibits',['exhibits','evidence','सबूत']],
  ['Chronology','file/events',['chronology','timeline']],
  ['Tasks','file/tasks',['case tasks','tasks','टास्क']],
  ['Preparation','prepare',['preparation','case preparation']],
  ['Arguments','prepare/argument',['saved arguments']],
  ['Time & fees','finance',['fees','ledger','invoices','billing','balance','outstanding balance','बकाया']],
  ['Court & filing','court',['filing','court filing','court holidays']],
  ['Clients','clients',['appointments','clients']],
  ['Client portal','exchange',['client portal']]
]
function scopedCommand(input,raw){
  const task=raw.trim().match(/^(?:please\s+)?(?:add|create)\s+(?:a\s+)?task[\s:]+(.+?)(?:\s+for case\s+(.+))?$/i)
  if(task){
    const title=task[1].trim()
    if(!title||title.length>240)throw Error('Use a task title of up to 240 characters.')
    return {kind:'task',title,query:clean(task[2])}
  }
  const action=input.replace(/^(?:open|show|view|go to|check) (?:the )?/,'').replace(/ (?:खोलो|खोलें|दिखाओ|kholo|dikhao)$/,'')
  const [name,query]=action.split(/ (?:for|in|of) (?:case )?(.+)/)
  const copies=/^(?:(?:which|what) (?:client )?(documents|originals|paper originals|digital copies) (?:are |are still )?(?:missing|outstanding|pending)|(?:missing|outstanding|pending) (?:client )?(documents|originals|paper originals|digital copies))$/.exec(name)
  if(copies){
    const type=copies[1]||copies[2]
    return {kind:'section',section:'exchange',label:'Outstanding requests',copies:type.includes('originals')?'originals':type==='digital copies'?'digital':'all',query:['this case','current case'].includes(query)?'':query||''}
  }
  const match=sections.find(([,path,aliases])=>aliases.includes(name))
  if(match){
    const [label,section]=match
    return {kind:'section',section,label,query:['this case','current case'].includes(query)?'':query||''}
  }
  const update=action.match(/^(?:(?:prepare|create|draft|write) (?:a )?)?client update(?: for (?:case )?(.+))?$/)
  if(update)return {kind:'update',query:update[1]==='this case'?'':update[1]||''}
}

// The recognizer supplies text only. All destinations and operations come from
// this allowlist. Never interpret case data or dictated text as instructions.
export function command(text){
  const input=clean(text).replace(/^(?:hey )?juriva /,'').replace(/^please /,'')
  if(!input)throw Error('Speak or type a command first.')
  if(/\b(send|email|message|share|upload|delete|pay|whatsapp|submit|publish|export|remove|forward|file|cancel)\b|भेज|हटाओ|मिटाओ/.test(input))
    throw Error('Voice cannot send, delete or submit anything. Review the case and use the separate action there.')
  const target=destinations.get(input.replace(/^(?:open|show|go to) /,'').replace(/ (?:खोलो|खोलें)$/,''))
  if(target)return {route:target}
  const scoped=scopedCommand(input,text)
  if(scoped)return scoped
  const combine=/\b(?:last|previous) hearing\b/.test(input)&&/\barguments?\b/.test(input)
  const kind=combine||/\bbrief\b|ब्रीफ/.test(input)?'brief':
    /\barguments?\b|दलील/.test(input)?'arguments':
    /\b(last|previous) hearing\b|पिछली सुनवाई/.test(input)?'last':
    /\bnext (?:hearing|date)\b|अगली (?:सुनवाई|तारीख)/.test(input)?'next':'open'
  const lookup=/^(?:open|find|search(?: for)?|show|go to) (?:case )?(.+)$/.exec(input)
  let query=''
  if(kind==='open'){
    const hindi=/^(.+?) (?:खोलो|खोलें|खोजो|ढूंढो)$/.exec(input)
    if(!lookup&&!hindi)throw Error(examples)
    query=(lookup||hindi)[1]
  }else if(lookup&&!/^(?:my |the |a |an )?(?:last hearing|next hearing|previous hearing|brief|arguments?)(?: |$)/.test(lookup[1])){
    query=lookup[1].split(/ (?:and |then )?(?:summari[sz]e|prepare|create|make|draft|print|show|give|review|last hearing|next hearing|brief|arguments?)\b/)[0]
  }else{
    query=input.match(/(?:brief|arguments?|hearing|date) (?:for|in|of) (?:case )?(.+)$/)?.[1]||
      input.match(/^(.+?) (?:की|का|के लिए) (?:अगली|पिछली|ब्रीफ|दलील)/)?.[1]||''
  }
  query=query.replace(/ (?:and|then|please)$/,'').trim()
  // Only known case-neutral wording can inherit the open matter. An unparsed
  // case name must never silently fall back to another client's folder.
  if(!query){
    const rest=input.replace(/\b(?:summari[sz]e|prepare|create|make|show|give|review|draft|print|a|an|the|this|my|current|case|next|last|previous|hearing|date|tomorrow|s|arguments?|printable|brief|and|then|please|client|update|write)\b/g,'')
      .replace(/अगली|पिछली|सुनवाई|तारीख|ब्रीफ|दलील|बनाओ|दिखाओ|बताओ|का|सारांश/g,'').trim()
    if(rest)throw Error(examples)
  }
  if(/^(?:this|current|the current|this case|current case|the current case)$/.test(query))query=''
  if(!query&&kind==='open'&&!/ (?:this|current) case$/.test(input))throw Error(examples)
  const withUpdate=kind==='brief'&&/\b(?:and |then )?(?:draft|prepare|write|create) (?:a )?client update$/.test(input)
  return {kind,query,withUpdate,tomorrow:/\btomorrow\b/.test(input)}
}

export function findMatters(cases,plan,focused){
  if(!plan.query&&focused&&!focused.archived)return [focused]
  const visible=cases.filter(c=>!c.archived&&!c.confidential)
  if(!plan.query)return visible
  const matches=c=>[c.title,c.number,c.cnr,c.client].map(clean)
  return visible.filter(c=>matches(c).some(v=>v.includes(plan.query)))
    .sort((a,b)=>Number(matches(b).includes(plan.query))-Number(matches(a).includes(plan.query)))
}

export function outline(c,plan){
  const notes=section=>c.notes.filter(n=>n.section===section&&n.text).map(n=>
    [n.text,n.source&&(sourceLabel(c,n)||'Check missing source')].filter(Boolean).join('\n')).join('\n\n')
  const last=ordered(c,'hearings').filter(h=>h.date<=today()).sort((a,b)=>b.date.localeCompare(a.date)||(b.time||'').localeCompare(a.time||''))[0]
  const hearing=last?[scheduleText(last),last.title,last.detail,last.source&&(sourceLabel(c,last)||'Check missing order')].filter(Boolean).join('\n'):
    notes('Last hearing')||'No past hearing recorded.'
  if(plan.kind==='update'){
    const greeting=c.client?'Dear '+c.client+',':'Hello,'
    return {title:('Client update · '+c.title).slice(0,180),text:[
      greeting,c.title,last?'Hearing on '+dateLabel(last.date)+' · '+last.title:'No prior hearing outcome recorded.',
      c.date?'Next hearing · '+scheduleText(c):'The next hearing date is pending.','Please confirm receipt.'
    ].join('\n\n')}
  }
  const argumentsList=(c.preparation||[]).filter(r=>r.kind==='argument').map(r=>
    [r.title,r.position,r.oral,r.counter&&'Counterargument · '+r.counter,r.reply&&'Reply · '+r.reply].filter(Boolean).join('\n'))
  const points=[...argumentsList,notes('Arguments'),...pending(c).filter(t=>t.category==='Argument').map(t=>t.title)].filter(Boolean)
  const next=c.date?scheduleText(c):'No next hearing scheduled.'
  const blocks={last:['Last hearing',hearing],next:['Next hearing',next],
    arguments:['Arguments',points.join('\n\n')||'No saved arguments. Add your submissions before use.']}
  const sections=plan.kind==='brief'?[['Case summary',notes('Case summary')],blocks.last,blocks.next,
    ['Key facts',notes('Key facts')],blocks.arguments,['Likely objections',notes('Likely objections')],['Documents to carry',notes('Documents to carry')]]:[blocks[plan.kind]]
  const title=plan.kind==='brief'?'Hearing brief':blocks[plan.kind][0]
  const text=[[c.title,c.number,c.court].filter(Boolean).join(' · '),
    plan.tomorrow?'Preparation for '+dateLabel(today(1))+(c.date!==today(1)?' · No matching listing. Verify the date.':''):'',
    ...sections.filter(([,value])=>value).map(([label,body])=>label+'\n'+body)].filter(Boolean).join('\n\n')
  if(text.length>100000)throw Error('This brief exceeds the draft limit. Choose a smaller section.')
  return {title:(title+' · '+c.title).slice(0,180),text}
}
