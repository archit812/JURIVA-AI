import {indexFiles} from './document-engine.js'
import {openReview,citationLinks} from './document-review.js'
import {monitorLists} from './court-feed.js'
import {mountUpdates} from './court-updates.js'
import {syncCalendar} from './practice-court.js'
import {mountFirm} from './firm.js'
import {mountClientReminders} from './client-reminders.js'
import {mountCalendarSync} from './calendar-sync.js'
import {mountConnections} from './connections.js'
import {areaField,mountSpecialist,summary as areaSummary} from './specialist.js'
import {mountVoice} from './voice.js'
import {mountPractice} from './practice-hub.js'
import * as billing from './billing.js'
import {clientFields,bindClient} from './client-link.js'
import * as court from './court-file.js'
import * as practiceTools from './practice-tools.js'
import * as fileRegister from './case-file.js'
import {change as changeMatter,kinds,duplicate,references,pending,scheduleText,items} from './matter-data.js'
import {select,pair} from './matter-forms.js'
import {checkAtStartup} from './access.js'
import {mountPlans} from './plans.js'
import {mountSecurity} from './security.js'
import {autoBackup,workingCopy,workingCopies,personal,flushDrafts} from './recovery.js'
import {identity, signOut, vault} from './session.js'
import {mountAgent} from './agent.js'
import {exportDraft} from './agent-core.js'
import {chatStatus, reviewedChat, native, invoke, exportCopy} from './native.js'
import { research } from './research.js'
import {mountLaw} from './law-library.js'
import { startPreviews, demoHeader, compareColors } from './looks.js'
import { caseAnswer } from './case-chat.js'
import { tools, shortcuts, directory, preview, destination, toolPage, readingStyle } from './tools.js'
import { icon as i } from './icons.js'
import * as threads from './threads.js'
import {listDeleted,confirmDelete} from './trash.js'
import { demoMode, generalChat, saveGeneral, recycle, save as persist, allCases, getFile } from './store.js'
import {mountMoot} from './moot.js'
import {mobileBrief} from './mobile-brief.js'
import {mountPacket} from './court-packet.js'
import {preparation,checkPassages,handlePreparation} from './preparation.js'
import { sample, newCase, describe, sections, dateLabel, today, briefSections, sourceLabel, sortByDate, matches } from './model.js'

import {reviewAnswer,renderAnswer,adverseReference,adverseKeys,flagged} from './answer-review.js'
import { bindContext, records as contextRecords } from './ai-review.js'
import * as desk from './desk.js'
import {openSearch} from './workspace-search.js'
import * as hearingHome from './hearing-home.js'
import * as practice from './practice.js'
import {mountCauseList} from './cause-list.js'
import {bindDiary,bindSlotWarning} from './diary.js'
import {configureReminders,loadReminders} from './reminders.js'
if (demoMode && !desk.desktop) startPreviews()
if(desk.desktop)readingStyle()
const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
const action = (key, icon, text, cls = '', id = '') =>
  `<button type="button" class="${cls}" data-action="${key}" data-id="${id}" aria-label="${text}" title="${text}">${i(icon)}${cls.includes('icon') ? '' : text}</button>`
const details = c => [c.number,c.court,c.stage].filter(Boolean).map(esc).join(' · ')
const hearing = c => [dateLabel(c.date),esc(c.time)].filter(Boolean).join(' · ')
const search = placeholder => `<label class="search">${i('search')}<input type="search" placeholder="${placeholder}" aria-label="${placeholder}" id="search">${desk.desktop?'':'<kbd>⌘ K</kbd>'}</label>`
const route = () => location.hash.slice(1).split('/')
let cases = [], current, view, timeout, busy = false
async function moveCase(c,deleting){
  await flushDrafts()
  await recycle(deleting?'trash_case':'recover_case',c)
  if(c.calendarEnabled)await syncCalendar(deleting?{...c,archived:true}:c,c,notify)
  for(const t of threads.options(c))pendingMessages.delete(threads.key(c,t.id))
  cases=await allCases()
  dialog.close()
  location.hash=deleting?'#trash':'#case/'+c.id
  notify(deleting?'Moved to Recently deleted':'Case recovered')
}
// Both stores advance one revision. Keep a stale editor on its own revision.
async function saveWork(next,slot){
  const saved=await save(next,[],[],slot)
  const updated={...saved,revision:(next.revision||0)+1,updated:Date.now()}
  cases=cases.map(item=>item.id===next.id?updated:item)
  if(current?.id===next.id)current=updated
  return updated
}
function save(c,additions,removals,completed,linked=[]){
  const previous=cases.find(x=>x.id===c.id)
  const areas={contractReview:'Contract review',translationReview:'Translation',practiceArea:'Practice area',specialistReviews:'Specialist review',specialistEntries:'Specialist register',ledger:'Time and fees',communications:'Communications',documentRequests:'Document requests',exchanges:'Client portal',docs:'Documents',notes:'Notes',chat:'Chat',research:'Research',drafts:'Drafts',invoices:'Billing',preparation:'Court preparation'}
  let label='Case details updated'
  if(!previous)label='Case created'
  else if(previous.archived!==c.archived)label=c.closed?'Case closed':c.archived?'Case archived':'Case restored'
  else if(previous.threads!==c.threads||previous.mainTitle!==c.mainTitle)label='Conversations updated'
  else if(previous.register!==c.register){
    const section=Object.keys(c.register||{}).find(k=>c.register[k]!==previous.register?.[k])
    label=({events:'Chronology',people:'Parties',tasks:'Tasks',hearings:'Hearings',exhibits:'Exhibits'})[section]+' updated'
  }else{
    const section=Object.keys(areas).find(k=>previous[k]!==c[k])
    if(section)label=areas[section]+' updated'
  }
  if(previous&&!c.archived&&!c.confidential&&previous.register?.people!==c.register?.people){
    linked=linked.concat(practiceTools.linkedEdits(c,previous,cases))
  }
  const record={...c,activity:[{label,at:Date.now()},...(c.activity||[])].slice(0,50)}
  return persist(record,additions,removals,completed,linked).then(async()=>{
    await syncCalendar(record,previous,notify)
    return record
  })
}
// One transaction for all reviewed cases. Calendar is an external side effect
// and must never run if any revision in the batch has become stale.
async function saveHearings(records){
  if(busy)throw Error('Another save is in progress. Try again in a moment.')
  const updates=new Map(records.map(c=>[c.id,c]))
  if(!records.length||updates.size!==records.length||records.some(c=>c.archived||!Number.isInteger(c.revision)||c.revision<1)){
    throw Error('Check the selected cases and reload the list.')
  }
  busy=true
  try{
    const previous=new Map(cases.map(c=>[c.id,c]))
    await persist(records[0],[],[],undefined,records.slice(1))
    cases=cases.map(c=>updates.has(c.id)?{...updates.get(c.id),revision:updates.get(c.id).revision+1,updated:Date.now()}:c)
    let failed=0
    for(const record of records){
      if(await syncCalendar(record,previous.get(record.id),notify)===false)failed++
    }
    return {cases,failed}
  }finally{busy=false}
}
function notify(message) {
  if (dialog.open) { $('#error').textContent = message; return }
  clearTimeout(timeout)
  $('#status').textContent = message
  timeout = setTimeout(() => { $('#status').textContent = '' }, 4300)
}
function sidebar(activeTool, origin) {
  if(desk.desktop) return desk.sidebar(cases,view,origin,panel)
  const pinned = cases.filter(c=>c.pinned && !c.archived)
  const recent = cases.filter(c=>!c.pinned && !c.archived && !c.confidential)
    .sort((a,b)=>b.updated-a.updated).slice(0,5)
  const links = items => items.map(c=>`<a href="#case/${c.id}" data-pinned="${!!c.pinned}" class="${origin==='/'+c.id?'active':''}">${i(c.pinned?'bookmark':'folder')}<span>${esc(c.title)}</span></a>`).join('')
  return `<aside><a class="brand juriva-brand" href="#cases">${desk.logo}JURIVA</a>
    <nav>${[['cases','folder','Case folders'],['diary','cal','Court diary'],['archive','history','Archived'],['tools','layout','All tools']].map(([key,icon,name]) =>
      `<a href="#${key}${key==='tools'?origin:''}" class="${view===key ? 'active' : ''}">${i(icon)}${name}</a>`).join('')}</nav>
    ${view==='case' ? shortcuts(activeTool,origin) : origin ? `<section class="quick"><small>Current case</small>
      ${tabs.map(([key,icon,name])=>`<a href="#case${origin}/${key}" class="${view==='case' && panel===key?'active':''}">${i(icon)}${name}</a>`).join('')}
      </section>` : ''}
    <section class="pinned">${pinned.length?`<small>Pinned cases</small>${links(pinned)}`:''}
      ${recent.length?`<small>Recently updated</small>${links(recent)}`:''}
      ${!pinned.length&&!recent.length?'<small>Pinned cases</small><p>Pin a case to keep it here.</p>':''}</section>
    <div class="utilities">
      <a href="#plans">${i('spark')}Plans &amp; usage</a>
      <a href="#tool/security${origin}" title="Security &amp; privacy">${i('shield')}Security</a>
      <a href="#tool/themes${origin}" title="Themes preview">${i('palette')}Themes</a>
    </div>
    <footer>${i('device')}<div>${demoMode?'Demo workspace':'Local workspace'}<p>${identity?action('sign-out','user','Sign out'):'Saved locally'}</p></div></footer></aside>`
}

function home() {
  if(desk.desktop) return desk.library(view,cases,search,action)
  const archive = view === 'archive'
  const diary = view === 'diary'
  const title = archive ? 'Archived cases' : diary ? 'Court diary' : 'My cases'
  const date = new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  return `<header><div><p>${date}</p><h1>${title}</h1></div>
    ${archive?'<a href="#trash">Recently deleted</a>':action('create','plus','New case','primary')}</header>
    <div class="toolbar">${search('Search by case, number, client or court')}
    <select id="sort" aria-label="Sort cases"><option value="date">Next hearing</option><option value="title">Case name</option><option value="latest">Last updated</option></select></div>
    <div id="list"></div>
    <p class="notice">${i('info')}${identity?'Saved on this Mac · No cloud backup':'Local preview · Use fictional data. Clearing local storage removes saved cases and files.'}
      ${!demoMode && view==='cases'?'<a href="?demo=1#cases">Explore demo cases →</a>':''}</p>`
}
function calendarDate(c) {
  if (!c.date) return '<span class="calendar-date">Pending</span>'
  const date = new Date(c.date+'T12:00:00')
  return `<span class="calendar-date"><b>${date.getDate()}</b><span>${date.toLocaleDateString('en-IN',{month:'short',year:'numeric'})}<br>${esc(c.time||'')}</span></span>`
}
function list() {
  const q = $('#search').value.trim()
  $('.pinned').hidden = !!q
  const diary = view === 'diary'
  const entries = cases.filter(c => c.archived === (view==='archive') && (!diary || c.date) &&
    (!q || (!c.confidential && matches(q,c.title,c.client,c.number,c.court,c.stage))))
  const order = $('#sort').value
  entries.sort(order==='title' ? (a,b)=>a.title.localeCompare(b.title) : order==='latest' ? (a,b)=>b.updated-a.updated : sortByDate)
  const message = q ? 'No matching cases' : diary ? 'No hearings scheduled' : view==='archive' ? 'No archived cases' : 'Create your first case folder'
  const sampleLink = cases.some(c=>c.sample) ? '' : action('sample','folder','Try a sample case','flat')
  $('#list').innerHTML = entries.length ? `<div class="list-label">${entries.length} ${entries.length===1?'case':'cases'}</div>
    <div class="grid ${diary?'calendar':''}">${entries.map(c=>`
    <a class="card folder" href="#case/${c.id}">
      <div class="row folder-top" data-pinned="${!!c.pinned}"><span class="tile">${i(diary?'cal':'folder')}</span>
        ${demoMode && !diary?`<span class="initials" aria-hidden="true">${esc((c.client||c.title).trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase())}</span>`:''}
        ${demoMode && !diary && c.number ? `<span class="folder-number">${esc(c.number)}</span>` : ''}
        ${c.sample ? '<small>Sample</small>' : ''}${c.confidential ? i('lock') : ''}${c.pinned?i('bookmark'):''}
        <span class="stage" data-stage="${esc(c.stage)}">${esc(c.stage || (c.archived?'Archived':'Open'))}</span></div>
      <div class="folder-copy"><h3>${esc(c.title)}</h3><p>${c.number?`<span class="inline-number">${esc(c.number)}${c.court?' · ':''}</span>`:''}${esc(c.court||(!c.number?'No court details yet':''))}</p>
        ${c.client?`<p class="client">Client · ${esc(c.client)}</p>`:''}</div>
      <div class="meta">${i('cal')}<time>${hearing(c)}</time>${demoMode && !diary ? calendarDate(c) : ''} <span title="Documents and chat messages">${i('files')}${c.docs.length} ${i('chat')}${c.chat?.length||0}</span></div>
    </a>`).join('')}</div>` : `<div class="empty">${i(diary?'cal':'folder-plus')}<h3>${message}</h3>
    ${q ? '<p>Cases excluded from search only appear when you clear the search.</p>' : view==='cases' ? '<p>Start with a case name. Keep its documents, chats, research and drafts together.</p><div class="row">'+action('create','plus','Create folder','primary')+sampleLink+'</div>' : ''}</div>`
}

const tabs = [
  ['overview','layout','Overview'],['file','book','Case file'],['chat','chat','Chat'],...(desk.desktop?[['agent','spark','Case Agent']]:[]),['documents','files','Documents'],
  ['research','book','Research'],['drafts','pen','Drafting'],['prepare','doc-check','Preparation'],...(desk.desktop?[['specialist','layout','Specialist']]:[])
]
let panel = 'overview'
const pendingMessages = new Map()
let useAI = desk.desktop

function chatControls(){
  return `<div class="chat-modes" role="group" aria-label="Chat mode">
    <button type="button" data-mode="ai" aria-pressed="${useAI}">${i('spark')}<span>Astra 6.3</span></button>
    <button type="button" data-mode="local" aria-pressed="${!useAI}">Local</button>
    <button type="button" class="context-toggle" aria-controls="chat-context" aria-expanded="false">${i('plus')}<span>Context</span></button>
    <span class="chat-connection" role="status"></span>
  </div>
  <div id="chat-context" hidden>
    <div class="source-checks"></div>
    <div class="context-preview" hidden></div>
  </div>`
}

function showMode(input,status){
  const bar = input.closest('.chat-panel').querySelector('.chat-modes')
  if(!bar) return
  const ai = bar.querySelector('[data-mode=ai]')
  const local = bar.querySelector('[data-mode=local]')
  const connection = bar.querySelector('.chat-connection')
  ai.setAttribute('aria-pressed',String(useAI))
  local.setAttribute('aria-pressed',String(!useAI))
  ai.querySelector('span').textContent = !status?.model || status.model==='openai/gpt-6.3-astra' ? 'Astra 6.3' : status.model.split('/').pop()
  input.placeholder = useAI ? 'Ask Juriva…' : 'Search saved case records…'
  input.form.querySelector('[type=submit]').title = useAI ? 'Send to Juriva AI' : 'Search saved records'
  connection.textContent = !useAI ? 'Offline lookup' : status?.enabled ? 'Juriva AI' : status===undefined ? 'Checking…' : 'AI unavailable'
  ai.onclick = local.onclick = event=>{
    useAI = event.currentTarget===ai
    showMode(input,status)
    input.focus({preventScroll:true})
  }
}

async function submitChat(c,text,shortcut=false){
  const input=$('#question')
  const question=text.trim()
  if(!input || !question || c.archived || input.readOnly || busy) return
  const area=$('.chat-panel')
  const log=$('#messages')
  const error=$('#chat-error')
  error.textContent=''
  const general=view==='assistant'
  const thread=threads.selected(c,route())
  const context=general ? (area.querySelector('#include-history:checked')?threads.history(c,thread):'') : useAI ? area.querySelector('.context-preview')?.textContent||'' : ''
  if(/sk-or-[a-zA-Z0-9_-]{8,}/.test(question+'\n'+context)){
    error.textContent='Remove the secret before sending.'
    return
  }
  if(!general&&(!useAI||c.aiDisabled)) return run(()=>sendMessage(c,text,null,shortcut,thread,general))
  if(context.length>30000){
    error.textContent='Select fewer records. Context is limited to 30,000 characters.'
    return
  }
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort('timeout'),95000)
  area.cancelChat=()=>controller.abort('cancel')
  const locked=area.querySelectorAll('button:enabled, input:enabled')
  locked.forEach(el=>el.disabled=true)
  input.readOnly=true
  if(!shortcut) input.value=''
  const contextArea=area.querySelector('#chat-context')
  const wasOpen=contextArea&&!contextArea.hidden
  if(wasOpen)area.querySelector('.context-toggle').setAttribute('aria-expanded','false')
  if(contextArea)contextArea.hidden=true
  const pending=document.createElement('div')
  pending.className='chat-pending'
  pending.innerHTML=`<div class="question">${esc(question)}</div>
    <div class="chat-progress" role="status">${i('spark')} Thinking… <button type="button" class="flat">Stop</button></div>`
  const stop=pending.querySelector('button')
  stop.onclick=area.cancelChat
  log.append(pending)
  log.scrollTop=log.scrollHeight
  try {
    const sources=general?(context?[['Conversation history',context]]:[]):area.querySelector('.chat-modes').selectedRecords()
    const started=performance.now()
    const result=await reviewedChat(question,context,controller.signal,general?null:c)
    result.review=reviewAnswer(result.answer,sources,performance.now()-started)
    if(controller.signal.aborted || !area.isConnected) return
    stop.disabled=true
    await sendMessage(c,text,result,shortcut,thread,general)
  } catch(e) {
    if(!area.isConnected)return
    if(!controller.signal.aborted) error.textContent=e.message||'Could not send. Please retry.'
    else if(controller.signal.reason==='timeout') error.textContent='Request timed out. Please retry.'
  } finally {
    clearTimeout(timer)
    area.cancelChat=null
    if(area.isConnected){
      pending.remove()
      locked.forEach(el=>el.disabled=false)
      input.readOnly=false
      if(!shortcut)input.value=text
      if(wasOpen){
        contextArea.hidden=false
        area.querySelector('.context-toggle').setAttribute('aria-expanded','true')
      }
      input.focus({preventScroll:true})
    }
  }
}

function chatPanel(c) {
  const general=view==='assistant'
  const thread=threads.selected(c,route())
  const history=threads.entries(c,thread)
  const sources=general?[]:contextRecords(c)
  const prompts = ['Case summary','Next hearing','List documents','Arguments']
  return `<section class="card chat-panel no-print">
    ${desk.desktop&&panel==='chat'?threads.controls(c,thread):''}
    ${general?'':`<div class="row"><h2>${i('chat')} Case chat</h2>
      ${desk.desktop&&!c.archived?`<a class="agent-launch" href="#case/${c.id}/agent">${i('spark')} Case Agent</a>`:''}
      <a class="chat-toggle" href="#case/${c.id}/${panel==='chat'?'overview':'chat'}" aria-label="${panel==='chat'?'Back to overview':'Expand chat'}">${i(panel==='chat'?'arrow-left':'expand')}</a>
    </div>`}
    ${desk.desktop?'':'<p class="local-label">Local lookup · No AI or web access</p>'}
    <div id="messages" role="log" aria-label="${general?'General':'Case'} conversation">
    ${history.length ? history.map(({turn:m,index})=>`<div class="turn" data-turn="${index}"><div class="question">${esc(m.question)}</div>
      <div class="answer"><small>${desk.logo} ${m.model?'Juriva · '+esc(m.model==='openai/gpt-6.3-astra'?'Astra 6.3':m.model):'Juriva · Local'} · ${esc(new Date(m.at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</small>
      ${renderAnswer(c,m,sources)}
      ${!general&&!c.archived&&desk.desktop&&!adverseReference(c,m.answer)?action('reply-draft','pen','Save as draft','flat reply-draft',String(index)):''}
      ${!general && !c.archived && desk.desktop && !c.aiDisabled && !m.model && m.answer.startsWith('No matching record')?action('retry-ai','spark','Ask AI','flat reply-draft',String(index)):''}</div></div>`).join('') :
      desk.desktop && panel==='chat'?`<div class="chat-empty">${desk.logo}<h3>How can I help?</h3><p>${general?'Ask a legal question without attaching a case.':'Ask about '+esc(c.title)+' or choose a starting point.'}</p></div>`:
      `<div class="chat-empty">${desk.logo}<h3>Ask about this case</h3><p>Look up details, notes, filenames, research and drafts. Private notes and file contents stay out.</p></div>`}
    </div>
    ${c.archived ? '<p>Archived · Chat is read-only.</p>':
    `${general?threads.generalNotice(history.length):`<div class="prompts">${prompts.map(t=>`<button data-action="ask" data-id="${t}">${t}</button>`).join('')}</div>
      ${desk.desktop?c.aiDisabled?'<p class="local-label">Online AI disabled · Local lookup only</p>':chatControls():''}`}
      <div id="chat-error" role="alert"></div>
      <form id="chat-form">
        <textarea id="question" aria-label="${general?'Ask Juriva':'Ask about this case'}" maxlength="2000" rows="2" placeholder="${general?'Ask Juriva…':'Ask about this case…'}" required>${esc(pendingMessages.get(threads.key(c,thread)))}</textarea>
        <button type="submit" class="primary" aria-label="Send message" title="${general||useAI&&!c.aiDisabled?'Send to Juriva AI':'Search saved records'}">${i('send')}</button>
      </form>`}
    </section>`
}

function workItems(c,key) {
  const research = key==='research'
  const note = research ? 'Save a citation, source and your findings for this case.' : 'Write and save a document for this case.'
  const actions=research?(desk.desktop?'<a class="btn" href="#tool/research/'+esc(c.id)+'/courts">Search Indian courts</a>':'')+action('research','plus','Add research'):
    action('drafts','plus','Quick draft','flat')+action('studio','pen','New draft')
  return `<section class="card"><div class="row"><h2>${research?'Research':'Drafts'}</h2>
    ${c.archived?'':actions}</div>
    <p class="hint">${note}</p><div id="${key}"></div></section>`
}
function matter(c) {
  const edit = !c.archived
  if(panel==='agent'&&edit)return '<div id="case-agent"></div>'
  const overview = panel==='overview'
  const showDocs = overview || panel==='documents'
  return `<div class="row crumbs"><a href="#${edit?'cases':'archive'}" class="back">${i('arrow-left')} ${edit?'All case folders':'Archived cases'}</a>
    <div class="tools">${practiceTools.shareButton()}${edit?action('edit','pen','Edit case','flat')+action('pin','bookmark',c.pinned?'Unpin case':'Pin case','flat'):''}
      ${action('archive','history',edit?'Archive case':'Restore case','flat')}</div></div>
    <header><div>${c.sample?'<small>Fictional sample</small>':''}<h1>${esc(c.title)}</h1><p>${[c.kind,c.number,c.cnr,c.stage,c.owner&&'Lead · '+c.owner].filter(Boolean).map(esc).join(' · ')}</p></div>
      <a href="#brief/${c.id}" class="btn primary">${i('doc-check')}Prepare for court</a></header>
    ${edit?'':`<div class="banner archived-notice"><span>Archived · Read-only. Court reminders and active diary listings are paused.</span>
       ${personal()?practiceTools.tool('offline-copy','Save offline copy'):''}
       ${action('delete-case','trash','Delete case','flat danger')}</div>`}
    <div class="case-info">
      <div><span>Client</span>${esc(c.client||'Not recorded')}</div>
      <div>${c.closed?'<span>Closed</span>'+esc(items(c,'closures')[0]?.title):'<span>Next hearing</span>'+esc(scheduleText(c))}</div>
      <div><span>Court</span>${esc(c.court||'Not recorded')}</div>
      <div><span>Case file</span>${desk.amount(c.docs.length,'file')} · ${desk.amount(c.chat.length,'exchange')} · ${desk.amount(pending(c).length,'open task')}</div>
      ${c.confidential?'<p>Excluded from global search</p>':''}
    </div>
    ${practiceTools.prompt(c)}
    <div class="case-tabs">${tabs.filter(([key])=>edit||key!=='agent').map(([key,icon,name])=>`<a href="#case/${c.id}/${key}" ${panel===key?'aria-current="page"':''}>${i(icon)}${name}</a>`).join('')}
      ${desk.desktop?`<a href="#billing/${c.id}">${i('bill')}Billing</a>`:''}
      <a href="#practice/${c.id}/court">${i("cal")}Practice</a>
      <a href="#tools/${c.id}">${i('chev-down')}Case tools</a></div>
    ${panel==='specialist'?'<section class="specialist"></section>':panel==='prepare'?preparation(c,route()[3]):`<div class="case-grid ${panel==='chat'?'expanded':panel}">
      ${panel==='chat'?'':`<div class="stack">${search(overview?'Search this case':panel==='file'?'Search case file':'Search '+panel)}
      ${panel==='file'?fileRegister.navigation(c):''}
      ${overview&&desk.desktop?areaSummary(c):''}
      ${overview||panel==='file'?'<div id="register"></div>':''}
      ${showDocs?`<section class="card"><div class="row"><h2>Documents</h2>${c.docs.length?action('file-index','doc','Index','flat')+action('document-review','search','Ask documents','flat'):''}${edit?action('upload','upload','Add files'):''}</div>
        <input type="file" multiple hidden id="file" accept=".pdf,.png,.jpg,.jpeg,.docx,.txt">
        ${edit&&desk.desktop&&panel==='documents'?`<div class="row"><a class="btn" href="#case/${c.id}/contract">Contract review</a><a class="btn" href="#case/${c.id}/translate">Legal translation</a></div>`:''}
        <div id="docs"></div><div id="file-results"></div></section>`:''}
      ${overview?practiceTools.recent(c):''}
      ${overview?`<section class="card"><div class="row"><h2>Case notes</h2>${edit?action('note','plus','Add note'):''}</div><div id="notes"></div></section>`:''}
      ${['research','drafts'].map(key=>panel===key||overview&&c[key]?.length?workItems(c,key):'').join('')}
      </div>`}
      ${chatPanel(c)}</div>`}`
}
function contents() {
  const q = $('#search').value
  const c = current
  fileRegister.fill(c,q,panel==='overview')
  court.findPages(c,q,$('#file-results'))
  for (const key of ['research','drafts']) {
    const area = $('#'+key)
    if (!area) continue
    area.innerHTML = (c[key]||[]).filter(r=>matches(q,r.title,r.source,r.text)).map(r=>`<article class="entry" data-resource="${esc(r.id)}">
      <div class="row"><h3>${esc(r.title)}</h3>
        ${c.archived?'':action(key==='research'?key:'studio','pen',key==='research'?'Edit research':'Edit draft','icon',r.id)}</div>
      ${key==='research'&&flagged(adverseKeys(c),r)?'<p role="alert">Marked overruled or reversed · excluded from supporting authorities</p>':''}
      ${r.source?`<p>${esc(r.source)}</p>`:''}
      <div class="copy">${esc(r.text)}</div>
      ${key==='research'&&desk.desktop&&(r.courtKey||r.evidence?.key)?'<a class="btn" href="#tool/research/'+esc(c.id)+'/courts/'+esc(r.id)+'">'+(r.courtKey?'View court record':'View source')+'</a>':''}
      ${key==='drafts'?`<div class="draft-actions">${action('export-draft','download','Download .txt','flat',r.id)}${action('export-pdf','doc-text',r.document&&!c.archived?'Print / PDF':'Export PDF','flat',r.id)}</div>`:''}</article>`).join('') ||
      (q?'<p class="hint">No matching entries.</p>':'')
  }

  if ($('#docs')) $('#docs').innerHTML = c.docs.filter(d=>matches(q,d.name,d.kind,d.originalName)).map(d=>`<div class="entry row" data-resource="${esc(d.id)}">${i('doc')}
    <div class="grow">${court.jump(d.id,0,d.name)}<p>${Math.ceil(d.size/1024)} KB${d.kind?" · "+esc(d.kind):""}${d.pageCount?" · "+Number(d.pageCount)+(d.pageCount===1?" page":" pages"):""}</p></div>
    ${action('download','download','Download file','icon',d.id)}
    ${c.archived?'':action('remove','trash','Remove file','icon',d.id)}</div>`).join('') ||
    `<p class="hint">${q?'No matching files.':'Add a PDF, Word document, image or text file.'}</p>`
  if ($('#notes')) $('#notes').innerHTML = c.notes.filter(n=>matches(q,n.text,n.section,sourceLabel(c,n))).map(n=>`<article class="entry ${n.section==='Private notes'?'no-print':''}">
    <div class="row"><small>${esc(n.section)}</small>${c.archived?'':action('note','pen','Edit note','icon',n.id)}</div>
    <div class="copy">${esc(n.text)}</div>
    ${citationLinks(c,n)}
    ${n.source?`<p class="source">${i('doc')}${court.jump(n.source,n.page,sourceLabel(c,n))}</p>`:''}</article>`).join('') ||
    `<p class="hint">${q?'No matching notes.':'Add facts, arguments or a private reminder.'}</p>`
}
function brief(c) {
  const blocks = briefSections(c)
  const index = fileRegister.brief(c)
  return `<div class="row no-print"><a class="back" href="#case/${c.id}">${i('arrow-left')}Back to case</a>
    ${blocks.length||index?action('mobile-brief','doc','Mobile brief'):''}
    ${blocks.length||index?action('print','doc-check','Print / Save PDF','primary'):''}</div>
    <div class="row no-print"><a class="back" href="#case/${c.id}/prepare">Review case analysis and arguments →</a>
      <a class="btn" href="#packet/${c.id}">Build numbered bundle</a></div>
    <p class="notice no-print">Review before printing. Private notes and original files are excluded. Source references are entered manually.</p>
    ${court.courtTools(c)}
    <div class="paper"><div class="row"><small>Juriva · Hearing brief ${c.sample?'· Fictional sample':''}</small>${dateLabel(today())}</div>
    <h1>${esc(c.title)}</h1><p>${details(c)}</p>
    <div class="line">Hearing · ${esc(scheduleText(c))}</div>
    ${blocks.map(([section,notes])=>`<section><h3>${section}</h3>${notes.map(n=>`<div class="copy">${esc(n.text)}</div>${n.source?`<p>Source · ${court.jump(n.source,n.page,sourceLabel(c,n))}</p>`:''}`).join('')}</section>`).join('') || (index?'':'<p>Add a non-private case note to prepare a brief.</p>')}${index}
    </div>`
}

function render(invoiceFilter) {
  renderView(invoiceFilter)
  // Keep the same case link available when the sidebar switches to icons or a menu.
  const selected=$('.desk-side .selected-case')
  if(selected){
    const link=selected.cloneNode(true)
    link.className='compact-case no-print'
    $('main').prepend(link)
  }
}

function renderView(invoiceFilter) {
  $('.court-updates')?.dispose?.()
  $('.case-work')?.dispose?.()
  $('.voice-workspace')?.dispose?.()
  $('.moot')?.dispose?.()
  court.resetIndex(route()[1])
  $('.research-workspace')?.closeSearch?.()
  $('.chat-panel')?.cancelChat?.()
  $('#case-agent')?.cancelAgent?.()
  dialog.close()
  document.querySelector('.desk-choices[open]')?.close()
  document.querySelector('.workspace-search[open]')?.close()
  document.querySelector('.document-review[open]')?.close()
  const [page,id,source] = route()
  current = ['case','brief','packet'].includes(page) && cases.find(c=>c.id===id)
  panel = page==='case' && tabs.some(([key])=>key===source) ? source : 'overview'
  if(panel==='agent' && current?.archived)panel='overview'
  const selected = (page==='tool'||page==='example') && tools.find(t=>t.key===id)
  const parentId = selected ? source : ['tools','billing','diary'].includes(page) ? id : current?.id
  const origin = cases.some(c=>c.id===parentId) ? '/'+parentId : ''
  if(desk.desktop&&page==='case'&&current&&!current.archived&&['contract','translate'].includes(source)){
    view='case'
    document.title='Juriva · '+tools.find(t=>t.key===source).name
    $('#app').innerHTML=sidebar(null,origin)+'<main class="case-work catalogue"></main>'
    const host=$('.case-work'),matter=current
    import('./case-work.js').then(({mountWork})=>{
      if(host.isConnected)mountWork(host,matter,source,saveWork)
    }).catch(e=>{if(host.isConnected)host.textContent=e.message})
    return
  }
  if(desk.desktop&&selected&&page==='tool'&&!['research','acts'].includes(id)&&!(id==='security'&&personal())){
    const target=destination(selected.key,origin,cases)
    if(target){location.replace(target);return}
    view='tools'
    document.title='Juriva · '+selected.name
    $('#app').innerHTML=sidebar(null,origin)+'<main class="catalogue">'+(id==='notifications'?practiceTools.alerts(cases,origin):toolPage(selected,cases,origin,target===''))+'</main>'
    if(id==='themes')readingStyle($('[data-reading]'))
    return
  }
  if(desk.desktop&&personal()&&page==='client-reminders'){
    view='diary'
    document.title='Juriva · Client reminders'
    $('#app').innerHTML=sidebar(null,'')+'<main class="practice cause-page client-reminders no-print"></main>'
    mountClientReminders($('.client-reminders'),cases,modal)
    return
  }
  if(desk.desktop&&personal()&&page==='calendar-sync'){
    view='diary'
    document.title='Juriva · Calendar sync'
    $('#app').innerHTML=sidebar(null,'')+'<main class="practice cause-page calendar-sync no-print"></main>'
    const host=$('.calendar-sync')
    mountCalendarSync(host,id,()=>cases,modal,async previous=>{
      window.dispatchEvent(new Event('juriva:saved'))
      cases=await allCases()
      const next=cases.find(c=>c.id===previous.id)
      if(next)return syncCalendar(next,previous,notify)
    })
    return
  }
  if(desk.desktop&&page==='court-updates'){
    view='diary'
    document.title='Juriva · Court updates'
    $('#app').innerHTML=sidebar(null,'')+'<main class="practice cause-page court-updates no-print"></main>'
    mountUpdates($('.court-updates'),()=>cases,{modal,saveWork,notify})
    return
  }
  if(desk.desktop&&page==='cause-list'){
    view='diary'
    document.title='Juriva · Daily cause list'
    $('#app').innerHTML=sidebar(null,'')+'<main class="practice cause-page"></main>'
    mountCauseList($('.cause-page'),cases,id,saveHearings)
    return
  }
  if(page==='plans'){
    view='plans'
    document.title='Juriva · Plans & usage'
    $('#app').innerHTML=sidebar(null,'')+`<main class="practice plan-page">${desk.top('Plans & usage')}<div data-plans></div></main>`
    mountPlans($('[data-plans]'))
    return
  }
  if(desk.desktop&&page==='assistant'){
    view='assistant'
    panel='chat'
    document.title='Juriva · General chat'
    $('#app').innerHTML=sidebar(null,'')+`<main class="practice general-chat">${desk.top('General chat')}<div class="case-grid expanded"></div></main>`
    const host=$('.general-chat .case-grid')
    generalChat().then(c=>{
      if(!host.isConnected)return
      host.innerHTML=chatPanel(c)
      bindChat(c)
    }).catch(e=>{host.textContent=e.message})
    return
  }
  if(desk.desktop&&personal()&&['firm','connections'].includes(page)){
    view=page
    const focused=cases.find(c=>c.id===id&&!c.archived),path=location.hash
    const title=page==='firm'?'Firm workspace':'Connections'
    document.title='Juriva · '+title
    $('#app').innerHTML=sidebar(null,focused?'/'+id:'')+'<main class="practice no-print team-workspace">'+desk.top(title)+'<div class="team-page"></div></main>'
    const host=$('.team-page')
    const copy=async(c,title,text)=>{
      if(!host.isConnected||path!==location.hash||!cases.includes(c)||c.archived)throw Error('Reopen this case before saving.')
      await save({...c,drafts:[{id:crypto.randomUUID(),title:title.slice(0,180),text},...c.drafts]})
      cases=await allCases()
      if(host.isConnected)location.hash='#case/'+c.id+'/drafts'
      notify('Saved a new private draft')
    }
    return (page==='firm'?mountFirm:mountConnections)(host,cases.filter(c=>!c.archived),focused,copy,source)
  }
  if(desk.desktop&&page==='voice'){
    view='voice'
    const focused=cases.find(c=>c.id===id&&!c.archived)
    document.title='Juriva · Voice assistant'
    $('#app').innerHTML=sidebar(null,focused?'/'+id:'')+'<main class="practice voice-workspace no-print"></main>'
    const host=$('main')
    return mountVoice(host,cases,focused,{run,save:async(c,key,entry,extra)=>{
      if(!host.isConnected||!cases.includes(c)||c.archived)throw Error('Reopen the active case before saving.')
      if(key==='meeting'){
        const next=extra.reduce((item,task)=>changeMatter(item,'tasks',task),{...c,notes:[entry,...c.notes]})
        await save(next)
        cases=await allCases()
        if(host.isConnected)location.hash='#case/'+c.id+(extra.length?'/file/tasks':'')
        notify('Private meeting note saved · '+extra.length+' tasks added')
        return
      }
      const entries=extra?[entry,extra]:[entry]
      await save(key==='tasks'?changeMatter(c,'tasks',entry):{...c,[key]:[...entries,...(c[key]||[])]})
      cases=await allCases()
      if(host.isConnected)location.hash='#case/'+c.id+(key==='drafts'?'/drafts':key==='tasks'?'/file/tasks':'')
      notify(extra?'Two separate drafts saved locally':key==='drafts'?'Draft saved locally':key==='tasks'?'Task saved locally':'Private note saved locally')
    }})
  }
  if(page==='practice'&&cases.some(c=>c.id===id)){
    view='practice'
    const path=location.hash,nextCase=cases.find(c=>c.id===id)
    document.title='Juriva · Practice'
    $('#app').innerHTML=sidebar(null,'/'+id)+'<main class="practice case-practice"></main>'
    return mountPractice($('main'),cases,id,source,{modal,notify,run,save:async(next,additions)=>{
      if(path!==location.hash||!cases.includes(nextCase))throw Error('Reopen this case before saving.')
      await save(next,additions)
      cases=await allCases()
      if(path===location.hash){render();notify('Saved locally')}
    }})
  }
  if(page==='moot'){
    view='moot'
    document.title='Juriva · Moot court'
    $('#app').innerHTML=sidebar(null,'')+'<main class="practice moot no-print"></main>'
    mountMoot($('main'),modal,notify).catch(e=>notify(e.message))
    return
  }
  if(page==='packet'&&current){
    view='packet'
    document.title='Juriva · Court bundle'
    $('#app').innerHTML=sidebar(null,origin)+'<main class="packet"></main>'
    return mountPacket($('main'),current)
  }
  if(page==='trash'){
    view='archive'
    document.title='Juriva · Recently deleted'
    $('#app').innerHTML=sidebar(null,'')+'<main class="practice"></main>'
    listDeleted($('main'),item=>run(()=>moveCase(item,false)))
    return
  }
  if(desk.desktop&&page==='contacts'){
    view=page
    $('#app').innerHTML=sidebar(null,'')+`<main class="practice">${practiceTools.directory(cases)}</main>`
    document.title='Juriva · Contacts'
    $('#find-contact').oninput=e=>practiceTools.filterContacts(e.target.value)
    return
  }
  if(desk.desktop && page==='tasks'){
    view=page
    $('#app').innerHTML=sidebar(null,'')+`<main class="practice">${fileRegister.queue(cases,id,action)}</main>`
    const owner=$('#task-owner')
    if(owner)owner.onchange=()=>{
      for(const row of document.querySelectorAll('.queue-item'))row.hidden=owner.value!==''&&owner.value!==row.dataset.owner
    }
    document.title='Juriva · My tasks'
    return
  }
  if(desk.desktop && ['dashboard','diary','billing'].includes(page)) {
    view=page
    $('#app').innerHTML=sidebar(null,origin)+`<main class="practice">${practice.page(page,cases,action,id)}</main>`
    if(page==='diary')bindDiary($('.court-diary'),cases)
    if(page==='billing')billing.bind(cases,action,id,invoiceFilter?.filter||source,invoiceFilter?.query)
    document.title='Juriva · '+$('.path strong').textContent
    return
  }
  if(desk.desktop && current) desk.visit(current)
  if (desk.desktop && page==='tool' && ['research','acts'].includes(id)) {
    view='tools'
    $('#app').innerHTML=sidebar(null,origin)+'<main class="research-workspace"></main>'
    document.title='Juriva · Legal research'
    if(id==='acts'||route()[3]==='courts'&&(!source||origin)){
      document.title='Juriva · Indian courts'
      const preset=cases.find(c=>c.id===source)?.research?.find(r=>r.id===route()[4])
      return mountLaw($('main'),cases,origin,modal,async item=>{
        await save(item)
        cases=await allCases()
        const updated=cases.find(row=>row.id===item.id)
        if(!updated)throw Error('Reopen this case.')
        notify('Saved to case research')
        return updated
      },preset,id==='acts')
    }
    research($('main'),cases,origin,modal,async item=>{
      await save(item)
      cases=await allCases()
      render()
      notify('Saved to case research')
    })
    return
  }
  if (identity && page==='tool' && selected?.key==='security') {
    view='tools'
    document.title='Juriva · Security & backups'
    $('#app').innerHTML=sidebar('security',origin)+`<main class="catalogue">
      <a class="back" href="#tools${origin}">${i('arrow-left')}All tools</a>
      <section class="account-settings">
        <h1>Security &amp; backups</h1>
        <div class="account-summary">
          <h3>${esc(identity.email)}</h3><p>Local account · Authenticator enabled</p>
          <button data-action="change-password">Change password</button>
          <button data-action="sign-out">Sign out</button>
        </div>
        <div><details><summary>Sign-in, auto-lock &amp; privacy</summary>
          <p>Use your saved recovery key at sign-in if you lose your password or phone. Juriva locks after 30 minutes of inactivity or 12 hours signed in.</p>
          <p>Saved cases and attachments are encrypted on this Mac. There is no cloud backup. Readable exports are unencrypted. Online AI sends your prompts and selected context to the AI service.</p>
        </details></div>
      </section></main>`
    mountSecurity($('.account-settings'),{
      cases:()=>cases,modal,notify,run,save,
      refresh:async()=>{cases=await allCases()},
      recover:copy=>{
        const c=cases.find(c=>c.id===copy.cid)
        if(!c||c.archived)throw Error('Restore this case from Archived before recovering its draft.')
        itemForm(c,'drafts',null,copy)
      }
    })
    return
  }
  if (selected || page==='tools') {
    view = selected ? 'tool' : 'tools'
    const back = origin ? `<a class="back" href="#case${origin}">${i('arrow-left')}Back to case</a>` : ''
    const screen = selected ? preview(selected,origin) : (demoMode && compareColors ? demoHeader() : '') + back + directory(origin)
    $('#app').innerHTML = sidebar(selected?.key, origin) + `<main class="${selected?'preview':'catalogue'}">${screen}</main>`
    document.title = 'Juriva · ' + (selected ? selected.name : 'All tools')
    return
  }
  view = current ? page : ['archive','diary'].includes(page) ? page : 'cases'
  const content = current ? (view==='brief'?brief(current):matter(current)) : home()
  const label = demoMode && !desk.desktop ? demoHeader() : ''
  $('#app').innerHTML = sidebar(null,origin) + `<main class="${view==='case'?'matter':view}">` + label + content + '</main>'
  if($('#case-agent')){
    const c=current
    document.title='Juriva · Case Agent'
    mountAgent($('#case-agent'),c,pendingMessages.get(threads.key(c,threads.main)),async (entry,completed)=>{
      if(current?.id!==c.id || c.archived || busy)return false
      busy=true
      try{
        await save({...c,drafts:[entry,...(c.drafts||[])]},[],[],completed)
        cases=await allCases()
        if(current?.id===c.id&&panel==='agent')location.hash='#case/'+c.id+'/drafts'
        notify('New draft saved locally')
        return true
      }finally{busy=false}
    },notify)
    return
  }
  document.title = 'Juriva · ' + (view==='cases'?'My cases':$('h1').textContent)
  if (!current) {
    if(desk.desktop) return desk.bindLibrary(cases,view,practice)
    list()
    $('#sort').onchange = list
    $('#search').oninput = list
  } else if (view === 'case') {
    if(panel==='specialist')return mountSpecialist($('.specialist'),current,{commit,modal,run})
    if(panel==='prepare')return checkPassages(current,$('.prep'))
    bindChat(current)
    if ($('#search')) {
      contents()
      $('#search').oninput = contents
      revealResource()
    }
    if ($('#file')) $('#file').onchange = e => upload(Array.from(e.target.files))
    const entry=route()[3]
    if(panel==='documents'&&entry==='scan'&&!current.archived){
      history.replaceState(history.state,'','#case/'+current.id+'/documents')
      run(()=>practiceTools.handle({dataset:{practice:'scan'}},cases,current,{modal,commit,saveFiles,notify}))
    }
    if(panel==='documents'&&['summary','docqa'].includes(entry)){
      history.replaceState(history.state,'','#case/'+current.id+'/documents')
      if(current.docs.length){
        openReview(current,commit)
        if(entry==='summary')$('.document-review #summary').open=true
      }else notify('Add a document to begin.')
    }
    if(panel==='drafts'&&!current.archived&&['new','templates'].includes(entry)){
      history.replaceState(history.state,'','#case/'+current.id+'/drafts')
      const create=$('[data-action="studio"]:not([data-id]),[data-action="studio"][data-id=""]')
      if(create){
        create.dataset.templates=String(entry==='templates')
        create.click()
        delete create.dataset.templates
      }
    }
  }
}


function modal(title, fields, submit, callback) {
  dialog.classList.remove('writing')
  dialog.innerHTML = `<form>
    <div class="row"><h2 id="dialog-title">${title}</h2>${action('close','x','Close','icon')}</div>
    <div class="fields">${fields}</div>
    <p role="alert" id="error"></p>
    <div class="end">${action('close','x','Cancel','flat')}<button class="primary" type="submit">${submit}</button></div>
  </form>`
  dialog.querySelector('form').onsubmit = e => {
    e.preventDefault()
    const data = Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,e.target.elements.namedItem(k)?.type==='password'?v:v.trim()]))
    run(()=>callback(data))
  }
  dialog.onclose = () => {
    if (!dialog.open) dialog.querySelectorAll('input[type=password],input[autocomplete=one-time-code]').forEach(field => {field.value=''})
  }
  bindSlotWarning(dialog.querySelector('form'),cases)
  dialog.showModal()
}
function caseForm(c) {
  const field = (name,label,type='text',options='') =>
    `<label>${label}<input name="${name}" type="${type}" maxlength="180" value="${esc(c?.[name])}" ${options}></label>`
  modal(c?'Edit case':'New case folder',`
    ${practiceTools.lookup()}
    ${field('title','Case name','text','required autofocus')}
    <div class="pair">${field('client','Client')}${field('number','Case number')}</div>
    ${clientFields}
    <div class="pair">${field('court','Court')}${field('stage','Stage')}</div>
    ${pair(select('kind','Matter type',c?.kind||'',['',...kinds]),field('cnr','CNR'))}
    ${desk.desktop?areaField(c):''}
    <div class="pair">${field('date','Next hearing','date')}${field('time','Hearing time','time')}</div>
    <p data-slot="${esc(c?.id)}" role="status" hidden></p>
    <details class="record-more" ${c?.team||c?.bench||c?.owner||c?.room||c?.itemNumber||c?.purpose?'open':''}><summary>Courtroom, bench, lead &amp; team</summary>
      ${practiceTools.team(c,cases)}
      ${pair(field('room','Courtroom'),field('bench','Bench'))}${field('itemNumber','Item number')}${pair(field('purpose','Purpose of hearing'),field('owner','Case lead'))}
    </details>
    ${c?'':'<label>Initial documents (optional)<input id="initial-files" type="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg" multiple></label>'}
    <label class="row"><input type="checkbox" name="aiDisabled" ${c?.aiDisabled?'checked':''}>Disable online AI and Live for this case</label>
    <label class="row"><input type="checkbox" name="confidential" ${c?.confidential?'checked':''}>Exclude from global search</label>
    <p>${identity?'Cases and attachments are encrypted on this Mac. No cloud backup.':'Use fictional cases only. Files are stored locally without app-level encryption or backup.'}</p>
    ${c?action('delete-case','trash','Delete case','flat danger'):''}`,c?'Save changes':'Create folder', data=>{
      if (!data.title) throw Error('Enter a case name.')
      if (data.time && !data.date) throw Error('Select a hearing date or clear the time.')
      const existing=duplicate(cases,data,c?.id)
      if (existing){
        $('#error').textContent='This number and court or CNR matches a saved case. '
        const jump=document.createElement('a')
        jump.href='#case/'+existing.id
        jump.textContent='Open '+existing.title+(existing.archived?' (archived)':'')+' →'
        $('#error').append(jump)
        return
      }
      data.aiDisabled = !!data.aiDisabled
      data.confidential = !!data.confidential
      const {record,linked}=applyClient(c?data:newCase(data))
      if(c)return commit(record,[],[],undefined,linked)
      return saveFiles(record,Array.from($('#initial-files').files),false,linked)
    })
  const applyClient=bindClient(dialog.querySelector('form'),c,cases)
}
function noteForm(c,id) {
  const note = c.notes.find(n=>n.id===id)
  modal(note?'Edit note':'Add note',`
    <label>Section<select name="section">${sections.map(section=>`<option ${note?.section===section?'selected':''}>${section}</option>`).join('')}</select></label>
    <label>Note<textarea name="text" required autofocus rows="6" maxlength="20000">${esc(note?.text)}</textarea></label>
    <div class="pair"><label>Source document<select name="source"><option value="">None</option>
      ${c.docs.map(d=>`<option value="${d.id}" ${note?.source===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>
      <label>Page<input type="number" name="page" min="1" max="99999" value="${esc(note?.page)}"></label></div>
    ${note?.citations?.length?'<label><input type="checkbox" name="unlinkCitations"> Remove passage links and keep the note text</label>':''}
    <p>Only notes in “Private notes” stay out of the hearing brief.</p>
    ${note?action('delete-note','trash','Delete note','flat danger',note.id):''}`, 'Save note',data=>{
      if (!data.text) throw Error('Write a note before saving.')
      if (data.page && !data.source) throw Error('Choose the document this page belongs to.')
      if (data.source && !c.docs.some(d=>d.id===data.source)) throw Error('Select a file from this case.')
      const entry = {...note,...data,id:id||crypto.randomUUID()}
      if(note?.source!==entry.source||note?.page!==entry.page)delete entry.anchor
      if(entry.unlinkCitations){
        delete entry.citations
        delete entry.unlinkCitations
      }
      return commit({...c,notes:note?c.notes.map(n=>n.id===id?entry:n):[entry,...c.notes]})
    })
}
function itemForm(c,key,id,copy) {
  const research = key==='research'
  const item = (c[key]||[]).find(r=>r.id===id)
  const name = research?'research':'draft'
  const recovery=!research&&personal()?workingCopy(c.id,notify,copy?.slot):null
  modal(copy?'Recover draft':(item?'Edit ':research?'Add ':'New ')+name,`
    <label>Title<input name="title" maxlength="180" required autofocus value="${esc(copy?.title??item?.title)}"></label>
    ${research?`<label>Source or citation<input name="source" maxlength="1000" value="${esc(item?.source)}"></label>`:''}
    <label>${research?'Findings':'Draft text'}<textarea name="text" rows="12" maxlength="100000" required>${esc(copy?.text??item?.text)}</textarea></label>
    <p>${copy?'Save as a new draft in ':recovery?'Unsaved changes are recoverable in Security &amp; backups. Case · ':'Saved only to '}${esc(c.title)}.</p>`,copy?'Save as new draft':'Save '+name,async data=>{
    if(!data.title || !data.text) throw Error('Enter a title and text.')
    const entry = {...item,...data,id:item?.id||crypto.randomUUID()}
    const items = c[key]||[]
    await recovery?.flush()
    return commit({...c,[key]:item?items.map(r=>r.id===item.id?entry:r):[entry,...items]},[],[],recovery?.slot)
  })
  if(recovery){
    const form=dialog.querySelector('form')
    form.oninput=()=>recovery.update(form.elements.namedItem('title').value,form.elements.namedItem('text').value)
  }
  dialog.classList.add('writing')
}

async function sendMessage(c,text,result,shortcut,thread,general) {
  const question = text.trim()
  if (!question || c.archived) return
  const message = result ? {question,answer:result.answer,model:result.model,review:result.review,at:Date.now()}
    : {question,answer:caseAnswer(c,question),at:Date.now()}
  const input = $('#question')
  input.readOnly = true
  try {
    const key=threads.key(c,thread)
    if(thread!==threads.main)message.thread=thread
    const next={...c,chat:[...c.chat,message]}
    let saved
    if(general)saved=await saveGeneral(next)
    else{
      await save(next)
      cases=await allCases()
      saved=cases.find(item=>item.id===c.id)
    }
    if(!shortcut&&pendingMessages.get(key)===text)pendingMessages.delete(key)
    if(!input.isConnected||!saved)return
    if(!general)current=saved
    $('.chat-panel').outerHTML=chatPanel(saved)
    bindChat(saved)
    $('#question')?.focus({preventScroll:true})
  } finally { input.readOnly = false }
}
function bindChat(c) {
  const log = $('#messages')
  const general=view==='assistant'
  const thread=threads.selected(c,route())
  const key=threads.key(c,thread)
  threads.bind(c,thread,general,modal,async(next,path)=>{
    if(general)await saveGeneral(next)
    else{await save(next);cases=await allCases()}
    if(location.hash===path)render()
    else location.hash=path
  })
  log.scrollTop = log.scrollHeight
  if(panel==='chat'&&route()[3]!==undefined){
    const turn=log.querySelector(`[data-turn="${Number(route()[3])}"]`)
    if(turn){turn.classList.add('linked-turn');turn.scrollIntoView({block:'nearest'})}
  }
  const input = $('#question')
  if (!input) return
  if(desk.desktop&&!general&&!c.aiDisabled){
    bindContext({...c,chat:threads.entries(c,thread).map(r=>r.turn)},$('.chat-modes'))
    showMode(input,undefined)
    chatStatus().catch(()=>null).then(status=>{
      if(input.isConnected) showMode(input,status)
    })
  }
  input.oninput = ()=>pendingMessages.set(key,input.value)
  input.onkeydown = e=>{
    if(e.key==='Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      input.form.requestSubmit()
    }
  }
  input.form.onsubmit = e=>{
    e.preventDefault()
    submitChat(c,input.value)
  }
}

court.connectReader(async(next,ref)=>{
  await commit(next)
  if(current?.id===next.id)await court.readSource(current,ref)
})
async function commit(c,additions,removals,completed,linked) {
  await save(c,additions,removals,completed,linked)
  cases = await allCases()
  const target = view==='case' && current?.id===c.id && c.archived===current.archived ? location.hash : '#case/'+c.id
  if (location.hash !== target) location.hash = target
  else render()
  notify('Saved locally')
}
async function run(fn) {
  if (busy) return
  busy = true
  try { await fn() }
  catch(e) { notify(e.name==='QuotaExceededError'?'Local storage is full. Nothing was saved.':e.message) }
  finally { busy=false }
}
function upload(files) {
  const c = current
  $('#file').value = ''
  if (!files.length || !c || c.archived) return
  run(()=>saveFiles(c,files))
}
function saveFiles(c,files,scan=false,linked=[]){
    if (files.some(f=>!(/\.(pdf|docx|txt|png|jpe?g)$/i.test(f.name)) || !f.size || f.size>25*1024*1024))
      throw Error('Choose nonempty PDF, DOCX, TXT, PNG or JPEG files up to 25 MB each.')
    const docs = files.map(f=>scan?{...describe(f),scan:Date.now()}:describe(f))
    const names = [...c.docs,...docs].map(d=>d.name.toLowerCase())
    if (new Set(names).size<names.length) throw Error('A file has the same name. Rename it before adding.')
    return commit({...c,docs:[...docs,...c.docs]},docs.map((d,index)=>[d.id,files[index]]),[],undefined,linked)
}
async function download(c,id) {
  const doc = c.docs.find(d=>d.id===id)
  const file = await getFile(c.id,id)
  if (!doc || !file) throw Error('File unavailable in this case.')
  return downloadBlob(file,doc.name)
}
function downloadBlob(file,name) {
  if(native) return exportCopy(file,name)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

// Keep case editors mounted while trying the account screens. The isolated
// preview neither reads the current matter nor grants access to a workspace.
function openAccess(){
  const overlay=document.createElement('dialog')
  overlay.className='account-screen'
  overlay.setAttribute('aria-label','Sign in preview')
  overlay.innerHTML=`<button type="button" class="return-workspace">${i('arrow-left')} Workspace</button>
    <iframe title="Juriva sign in" referrerpolicy="no-referrer" sandbox="allow-scripts allow-forms"
      src="./access/horizon.html${native?'?desktopApp=1':''}"></iframe>`
  overlay.querySelector('button').onclick=()=>overlay.close()
  const frame=overlay.querySelector('iframe')
  const closeFromFrame=event=>{
    if(event.source===frame.contentWindow && event.data==='juriva:close-access')overlay.close()
  }
  window.addEventListener('message',closeFromFrame)
  overlay.onclose=()=>{
    window.removeEventListener('message',closeFromFrame)
    overlay.remove()
  }
  document.body.append(overlay)
  overlay.showModal()
}

document.addEventListener('click', event=>{
  const library=event.target.closest('[data-library]')
  if(library)return hearingHome.library(library.dataset.library,cases)
  const options=event.target.closest('[data-case-options]')
  if(options){
    const item=cases.find(c=>c.id===options.dataset.caseOptions)
    if(item)hearingHome.actions(item)
    return
  }
  const citation=event.target.closest('[data-citation]')
  if(current&&citation){
    const ref=current.notes.find(n=>n.id===citation.dataset.note)?.citations?.[citation.dataset.citation]
    if(ref)return run(()=>court.readSource(current,ref))
  }
  const pageLink=event.target.closest('[data-open-page]')
  if(current&&pageLink)return run(()=>court.readSource(current,{source:pageLink.dataset.openPage,page:pageLink.dataset.page}))
  const prep=event.target.closest('[data-prep]')
  if(current&&prep&&panel==='prepare')return run(()=>handlePreparation(prep,current,modal,commit))
  const mark=event.target.closest('[data-bookmark]')
  if(current&&mark)return court.bookmark(current,mark.dataset.bookmark,modal,commit)
  const extra=event.target.closest('[data-practice]')
  if(extra)return run(()=>practiceTools.handle(extra,cases,current,{modal,commit,saveFiles,notify,run}))
  const control=event.target.closest('[data-entry],[data-action="queue-add"]')
  if(control){
    if(view==='tasks')return run(()=>fileRegister.queueAction(control,cases,modal,async item=>{
      await save(item)
      cases=await allCases()
      render()
      notify('Task updated')
    }))
    if(current)return run(()=>fileRegister.handle(control,current,modal,commit))
    return
  }
  const button = event.target.closest('[data-action]')
  if (!button) return
  const {action:key,id} = button.dataset
  const c = current
  if(key==='sign-out' && identity) return flushDrafts().then(signOut)
  if(key==='sign-in' && !identity) return openAccess()
  if(key==='close') return dialog.close()
  if(key==='ask') return submitChat(c,id,true)
  if(key==='retry-ai'){
    $('.chat-modes [data-mode=ai]').click()
    return submitChat(c,c.chat[Number(id)].question,true)
  }
  run(async()=>{
    switch (key) {
      case 'reminders':return configureReminders(modal,notify,cases)
      case 'refresh-cases':
        return allCases().then(rows=>{
          if(button.isConnected){cases=rows;render();notify('Cases refreshed')}
        })
      case 'desk-pin':
        if(!cases.find(x=>x.id===id)?.pinned&&cases.filter(x=>x.pinned&&!x.archived).length>=8)throw Error('Unpin a case first. You can pin up to eight.')
        return practice.handle(key,id,cases,route()[1],modal,async item=>{
          await save(item);cases=await allCases();render()
        })
      case 'invoice':
      case 'edit-invoice':
      case 'invoice-pdf':
      case 'settle':
      case 'week': {
        if(!desk.desktop)return
        const scope=button.closest('[data-invoice-case]')?.dataset.invoiceCase||route()[1]
        const path=location.hash
        return practice.handle(key,id,cases,scope,modal,async item=>{
          const query=$('#invoice-search')?.value,filter=$('#invoice-state')?.value
          if(item){await save(item); cases=await allCases()}
          render(path===location.hash?{filter,query}:undefined)
        },notify)
      }
      case 'change-password':
        if (!identity) return
        return modal('Change password',`
          <label>Current password<input type="password" autocomplete="current-password" name="password" required></label>
          <label>New password · 12–128 characters<input type="password" autocomplete="new-password" name="next" required></label>
          <label>Confirm new password<input type="password" autocomplete="new-password" name="confirm" required></label>
          <label>Fresh authenticator code<input type="text" inputmode="numeric" autocomplete="one-time-code" name="code" pattern="[0-9]{6}" maxlength="6" required></label>`,
          'Change password',async ({password,next,confirm,code})=>{
            if (next!==confirm) throw Error('Passwords don’t match.')
            await vault('change_password',{password,next,code})
            dialog.close()
            notify('Password changed. Your recovery key still works.')
          })
      case 'create': return caseForm()
      case 'sample': return commit(...sample())
      case 'edit': return caseForm(c)
      case 'note': return noteForm(c,id)
      case 'reply-draft': {
        const turn=c.chat[Number(id)]
        if(adverseReference(c,turn.answer))throw Error('Review the adverse decision in Research first.')
        itemForm(c,'drafts')
        dialog.querySelector('[name=title]').value=turn.question.slice(0,180)
        dialog.querySelector('[name=text]').value=turn.answer
        return
      }
      case 'export-pdf':
      case 'studio': {
        if(key==='export-pdf'){
          const draft=c.drafts.find(item=>item.id===id)
          if(!draft?.document||c.archived){
            const mac=native && (await chatStatus()).mac
            if(await exportDraft(draft.title,draft.text,mac))notify('PDF saved')
            return
          }
        }
        const templates=button.dataset.templates==='true'
        const {openStudio}=await import('./studio.js')
        if(current!==c)return
        openStudio(c,id,saveWork,()=>{if(current?.id===c.id)render()},key==='export-pdf')
        if(templates)$('#studio-library')?.click()
        return
      }
      case 'drafts':
      case 'research': return itemForm(c,key,id)
      case 'export-draft': {
        const draft = c.drafts.find(item=>item.id===id)
        return downloadBlob(new Blob([draft.text],{type:'text/plain;charset=utf-8'}),draft.title+'.txt')
      }
      case 'file-index':return indexFiles(c,commit)
      case 'document-review':return openReview(c,commit)
      case 'upload': return $('#file').click()
      case 'download': return download(c,id)
      case 'choose-bundle':return court.chooseBundle(c,modal,async next=>{
        await save(next)
        cases=await allCases()
        render()
        notify('Hearing file updated')
      })
      case 'bundle':return court.bundle(c,notify)
      case 'mobile-brief': return mobileBrief(c,modal,demoMode)
      case 'print': return native?invoke('print_brief'):window.print()
      case 'pin':
        if(!c.pinned&&cases.filter(x=>x.pinned&&!x.archived).length>=8)throw Error('Unpin a case first. You can pin up to eight.')
        return commit({...c,pinned:!c.pinned})
      case 'delete-case': return confirmDelete(c,modal,()=>moveCase(c,true))
      case 'archive': return commit({...c,archived:!c.archived,closed:false,pinned:false})
      case 'delete-note':
        if (confirm('Permanently delete this note from the case?'))
          return commit({...c,notes:c.notes.filter(n=>n.id!==id)})
        return
      case 'remove': {
        if(references(c,id))throw Error('This document is linked in the case file. Edit the linked record first.')
        if (c.notes.some(n=>n.source===id||(Array.isArray(n.citations)&&n.citations.some(ref=>ref.source===id)))) throw Error('This file is linked to a note. Edit the note first.')
        const doc = c.docs.find(d=>d.id===id)
        if (doc && confirm('Remove “'+doc.name+'” from this case?'))
          return commit({...c,docs:c.docs.filter(d=>d.id!==id)},[],[id])
      }
    }
  })
})
function revealResource(){
  const id=route()[3]
  if(!id || !['documents','drafts','research'].includes(panel))return
  const target=Array.from(document.querySelectorAll('[data-resource]')).find(el=>el.dataset.resource===id)
  if(!target)return
  target.tabIndex=-1
  // An occluded Mac window can suspend animation frames. Establish focus now.
  target.focus({preventScroll:true})
  // WebKit can return focus to the body after closing a modal and navigating
  // in the same turn. Do not override a later selection or another dialog.
  setTimeout(()=>{
    if(target.isConnected&&document.activeElement===document.body&&!document.querySelector('dialog[open]'))
      target.focus({preventScroll:true})
  },0)
  requestAnimationFrame(()=>{
    if(!target.isConnected)return
    target.scrollIntoView({block:'center'})
  })
}
function findWorkspace(){
  openSearch(cases,path=>{
    if(location.hash!==path){location.hash=path;return}
    if($('#search') && route()[3]){
      $('#search').value=''
      contents()
      revealResource()
    }else window.scrollTo(0,0)
  })
}
window.addEventListener('message',e=>{
  const frame=$('main.preview iframe')
  if(desk.desktop && frame && e.source===frame.contentWindow && e.data?.type==='juriva:search')findWorkspace()
})
document.addEventListener('click',e=>{
  if(e.target.closest('[data-find-workspace]'))findWorkspace()
})
document.addEventListener('keydown',e=>{
  if (!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||e.defaultPrevented||e.key.toLowerCase()!=='k')return
  if(document.querySelector('dialog[open]'))return
  if(!desk.desktop && !$('#search'))return
  e.preventDefault()
  if(desk.desktop)findWorkspace()
  else $('#search').focus()
})
window.addEventListener('hashchange',event=>{
  const list=$('.cause-page')
  if(list?.canLeave&&!list.canLeave()){
    history.replaceState(null,'',event.oldURL)
    return
  }
  render()
  // In a narrow desktop preview, the case header can fill most of the window.
  if (!desk.desktop && view==='case' && route()[2] && panel!=='overview' && matchMedia('(max-width:730px)').matches) {
    $('.case-tabs').scrollIntoView({block:'start'})
  } else window.scrollTo(0,0)
})
try {
  cases = await allCases()
  const deleted=await recycle('trash_list').catch(()=>{
    notify('Could not check Recently deleted. Open it again from Archived.')
    return null
  })
  if (demoMode && !cases.length && deleted?.length===0) {
    const { seedDemo } = await import('./demo.js')
    await seedDemo()
    cases = await allCases()
  }
  render()
  if(identity)checkAtStartup(notify)
  try{
    await loadReminders()
    practiceTools.remind(()=>cases,notify)
  }catch{notify('Could not load reminders. Reopen Juriva to retry.')}
  if(personal()){
    monitorLists(()=>cases,notify)
    window.addEventListener('juriva:saved',autoBackup)
    window.addEventListener('blur',flushDrafts)
    document.addEventListener('focusout',flushDrafts)
    window.addEventListener('hashchange',flushDrafts)
    autoBackup()
    setInterval(autoBackup, 5*60*1000)
    workingCopies().then(copies=>{
      if(copies.length)notify('Unsaved drafts are available in Security & backups.')
    }).catch(()=>notify('Could not check for unsaved drafts.'))
  }
} catch (error) {
  $('#app').textContent = 'Could not open your local workspace. Check available storage and reopen Juriva.'
  if (identity) $('#app').insertAdjacentHTML('beforeend',action('sign-out','user','Sign out'))
  console.error(error)
}
