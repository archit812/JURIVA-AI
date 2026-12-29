import {clientWork,pending,dueSoon} from './matter-data.js'
import {identity, desktopVault} from './session.js'
import { icon as i } from './icons.js'
import { matches, sortByDate, dateLabel, today } from './model.js'
import { demoMode } from './store.js'

import {balance,received} from './ledger.js'
import {esc,amount} from './desk-text.js'
import * as hearing from './hearing-home.js'
export {esc,amount}

const params=new URLSearchParams(location.search)
export const desktop = params.get('ui')==='desk' || (!params.has('look')&&!params.has('compare')&&params.get('ui')!=='classic')
const narrow=matchMedia('(max-width:990px)')
const $ = s=>document.querySelector(s)
const visitKey = demoMode?'juriva.desk.demo.recent':'juriva.desk.recent'
let visits = []
const collapseKey='juriva.desktop.sidebarCollapsed'
let collapsed=false
if(desktop)try{collapsed=localStorage.getItem(collapseKey)==='1'}catch{}
if (!desktopVault) try { visits = JSON.parse(localStorage.getItem(visitKey)||'[]').filter(id=>typeof id==='string') } catch {}
export function visit(c) {
  if (!c || c.archived || c.confidential) return
  visits=[c.id,...visits.filter(id=>id!==c.id)].slice(0,8)
  if (!desktopVault) try { localStorage.setItem(visitKey,JSON.stringify(visits)) } catch {}
}
export const logo = '<img class="monogram juriva-mark" src="./brand/juriva-mark.svg" alt="">'
export function sidebar(cases,view,origin,tab) {
  const active=cases.filter(c=>!c.archived)
  const recent=active.filter(c=>c.chat?.length&&!c.confidential).sort((a,b)=>b.chat.at(-1).at-a.chat.at(-1).at)
  const pinned=active.filter(c=>c.pinned)
  const nav=(key,glyph,name,count='',suffix='')=>`<a class="${view===key || (key==='tools' && view==='tool')?'active':''}" href="#${key}${suffix}" title="${name}">${i(glyph)}<span>${name}</span><em aria-hidden="true">${count}</em></a>`
  const links=(items,chat=false)=>items.map(c=>`<a class="${origin==='/'+c.id && (tab==='chat')===chat?'active':''}" href="#case/${c.id}${chat?'/chat/'+(c.chat.length-1):''}" title="${esc(c.title)}">
    ${i(chat?'chat':graphite?'bookmark':'folder')}<span>${esc(c.title)}${chat?`<em>${esc(c.chat.at(-1).question)}</em>`:''}</span></a>`).join('')
  const focused=cases.find(c=>origin==='/'+c.id)
  const shortcut=/Mac/.test(navigator.platform)?'⌘ K':'Ctrl K'
  const voice=nav('voice','mic','Voice assistant','',focused&&!focused.archived?origin:'')
  const finder=`<button type="button" data-find-workspace title="Search workspace (${shortcut})" aria-label="Search workspace" aria-haspopup="dialog">${i('search')}<span>Search</span><kbd>${shortcut}</kbd></button>${voice}${identity&&!demoMode?nav('firm','users','Firm workspace','',focused?origin:'')+nav('connections','device','Connections','',focused?origin:''):''}`
  if(graphite)return hearing.sidebar({logo,cases,focused,finder,active,pinned,recent,nav,links,expanded:!narrow.matches&&!collapsed})
  return `<aside class="desk-side"><div class="desk-brand"><a class="juriva-brand" href="#cases">${logo}JURIVA</a>
    <button type="button" class="icon" id="collapse" aria-label="Toggle sidebar" title="Toggle sidebar" aria-expanded="${!narrow.matches&&!collapsed}">${i('sidebar')}<span>Menu</span></button></div>
    <nav>${finder}<small>Workspace</small>
      ${nav('dashboard','layout','Dashboard')}
      ${nav('cases','folder','Case folders',active.length)}
      ${nav('assistant','chat','General chat')}
      ${nav('diary','cal','Court diary',active.filter(c=>c.date).length)}
      ${nav('tasks','check','My tasks',active.reduce((n,c)=>n+pending(c).length,0))}
      ${nav('contacts','users','Contacts')}
      ${nav('billing','bill','Billing')}
      ${nav('moot','gavel','Moot court')}
      ${nav('plans','spark','Plans &amp; usage')}
      ${nav('tools','book','All tools','',focused?origin:'')}
      ${nav('archive','history','Archived',cases.length-active.length)}
    </nav>
    <section class="pinned">${pinned.length?`<small>Pinned cases</small>${links(pinned)}`:''}
    ${recent.length?`<small>Recent chats</small>${links(recent.slice(0,4),true)}`:''}</section>
    <div class="desk-bottom">
    ${identity?`<a id="security-link" href="#tool/security" title="Security &amp; backups">${i('shield')}<span>Security &amp; backups</span></a>`:''}
    ${identity ? `<button type="button" class="access-launch" data-action="sign-out" aria-label="Sign out" title="Sign out of ${esc(identity.email)}">${i('user')}<span>Sign out</span></button>` :
    `<button type="button" class="access-launch" data-action="sign-in" aria-label="Sign in preview" title="Sign in preview">${i('user')}<span>Sign in</span><em>Preview</em></button>`}
    <a href="${demoMode?'?ui=desk#cases':'?demo=1&ui=desk#cases'}">${i('device')}<span>${demoMode?'My workspace':'Try demo cases'}</span>${i('arrow-right')}</a>
    <p>${demoMode?'Demo · Fictional cases':identity ? esc(identity.email) :'Local preview · Fictional data only'}</p></div></aside>`
}
export function top(name,controls='') {
  return `<div class="desk-top"><div class="path">${i('layout')}<span>Workspace</span>${i('chev-right')}<strong>${esc(name)}</strong></div>${controls}</div>`
}
const variant=Number(new URLSearchParams(location.search).get('design'))
const design=desktop && variant>=1 && variant<=15 ? variant : 1
const graphite=desktop&&(!params.has('design')||variant===6)
let homeMode='grid', savedFilters={}
let mode=[2,3,6,13].includes(design)?'grid':'list', sort='date', stage='', query='', lastPage
export function library(view,cases,search,action){
  if(lastPage!==view) {query='';stage='';savedFilters={};hearing.resetCalendar();lastPage=view}
  const stages=[...new Set(cases.filter(c=>c.archived===(view==='archive')).map(c=>c.stage).filter(Boolean))].sort()
  const option=(key,title)=>`<label>${title}<select data-criteria="${key}"><option value="">All</option>${[...new Set(cases.filter(c=>!c.confidential&&c.archived===(view==='archive')).map(c=>c[key]).filter(Boolean))].sort().map(v=>`<option>${esc(v)}</option>`).join('')}</select></label>`
  const name=view==='archive'?'Archived cases':'Case folders'
  if(!stages.includes(stage)) stage=''
  const home=graphite&&view==='cases'
  const stageSelect=`<select id="stage" aria-label="Filter by stage"><option value="">All stages</option>${stages.map(s=>`<option>${esc(s)}</option>`).join('')}</select>`
  return `${home?hearing.header(search,action):top(name,search('Search cases')+(view==='archive'?'<a href="#trash" class="btn">Recently deleted</a>':action('create','plus','New case','primary')))}
    <div class="desk-bar">
      ${home?'<h2 id="case-order">Cases by hearing date</h2>':`<h1>${view==='archive'?'Archived':'My cases'}</h1>
      <div class="view-tabs">${['list','grid'].map(k=>`<button data-view="${k}" aria-pressed="${mode===k}">${i(k==='list'?'list':'layout')}${k==='list'?'List view':'Grid'}</button>`).join('')}</div>`}
      <div class="desk-selectors">
        <button type="button" id="filters" aria-controls="more-filters" aria-expanded="false">${i('filter')}Filters</button>
        ${home?'':`<label class="near-select">${stageSelect}${i('chev-down')}</label>`}
        <label class="near-select">${i('sort')}<select id="sort" aria-label="Sort cases"><option value="date">Next hearing</option><option value="latest">Last updated</option><option value="title">Case name</option><option value="court">Court</option><option value="stage">Stage</option></select>${i('chev-down')}</label>
      </div>
      ${home?`<div class="view-tabs">${['grid','list'].map(k=>`<button title="${k==='list'?'List':'Grid'} view" aria-label="${k==='list'?'List':'Grid'} view" data-view="${k}" aria-pressed="${homeMode===k}">${i(k==='list'?'list':'layout')}</button>`).join('')}</div>`:''}
    </div><div id="more-filters" hidden>
      ${home?`<label>Stage${stageSelect}</label>`:''}
      ${option('client','Client')}${option('kind','Matter type')}${option('owner','Case lead')}${option('team','Team')}
      <label>Show<select data-criteria="scope"><option value="">All cases</option>
        ${view==='archive'?'<option value="closed">Closed matters</option>':'<option value="today">Today’s hearings</option><option value="week">Next 7 days</option><option value="client">Waiting on client</option><option value="pinned">Pinned</option>'}
      </select></label><button type="button" id="reset-criteria">Clear</button>
    </div><div class="library" id="list"></div>`
}

const binder=`<div class="binder"><div class="sheets"></div><div class="cover">${i('scale')}</div></div>`
const when=c=>dateLabel(c.date)+(c.time?' · '+esc(c.time):'')
function cover(c) {
  const n=c.docs.length
  return `<div class="folio-card ${c.pinned?'gold':''}">
    <a href="#case/${c.id}" title="${esc(c.title)}">
      <div class="folio-art">${binder}</div>
      <div class="folio-caption"><strong>${esc(c.title)}</strong><p>${amount(n,'file')}<b>·</b>${amount(c.chat.length,'exchange')}${clientWork(c)?' · '+clientWork(c)+' waiting':''}</p></div>
      <div class="folder-data"><span>${esc(c.court)}</span><em>${esc(c.number)}</em><span class="stage-dot" data-stage="${esc(c.stage)}">${esc(c.stage)}</span><span>${i('cal')}${when(c)}</span></div>
    </a>${c.archived?'':`<button class="pin-folder" title="${c.pinned?'Unpin':'Pin'} case" aria-label="${c.pinned?'Unpin':'Pin'} ${esc(c.title)}" data-action="desk-pin" data-id="${c.id}">${i('bookmark')}</button>`}
  </div>`
}
const initials=c=>esc((c.client||'').split(/ +/).map(w=>w[0]).join('').slice(0,2))
const avatar=c=>`<span class="person"><b>${initials(c)}</b>${esc(c.client||'—')}</span>`
function caseRow(c){
  const waiting=clientWork(c)
  return `<div class="case-line ${c.date===today()?'hearing-today':''}">
    <a href="#case/${c.id}" class="line-title ${c.pinned?'gold':''}">${[5,9,12,15].includes(design)?binder:i('doc-text')}<span><strong>${esc(c.title)}</strong><em>${esc(c.number||c.client||'Unnumbered')}${c.confidential?' · Private search':''} · ${amount(c.docs.length,'file')} · ${amount(c.chat.length,'chat')}${waiting?' · '+amount(waiting,'client item'):''}</em></span></a>
    ${[4,7,11].includes(design)?avatar(c):`<span>${esc(c.court||'—')}</span>`}
    <span><span class="stage-dot" data-stage="${esc(c.stage)}">${esc(c.closed?'Closed':c.stage||'Open')}</span></span>
    <span>${dateLabel(c.date)}${c.time?`<em>${esc(c.time)}</em>`:''}</span>
    <a href="#case/${c.id}/chat" title="Open case chat" aria-label="Chat about ${esc(c.title)}">${i('chat')}</a>
  </div>`
}
export function bindLibrary(cases,view,practice){
  const home=graphite&&view==='cases'
  const calendar=home?hearing.calendar(cases,draw):null
  const find=$('#search'),filter=$('#stage'),order=$('#sort'),list=$('#list')
  find.value=query;filter.value=stage;order.value=sort
  const more=$('#more-filters'),toggle=$('#filters'),criteria=[...more.querySelectorAll('select[data-criteria]')]
  toggle.onclick=()=>{more.hidden=!more.hidden;toggle.setAttribute('aria-expanded',String(!more.hidden))}
  const clear=()=>{for(const input of criteria)input.value='';find.value='';filter.value='';if(calendar)calendar.clear();else draw()}
  $('#reset-criteria').onclick=clear
  for(const input of criteria){
    const value=savedFilters[input.dataset.criteria]
    if(value && [...input.options].some(option=>option.value===value))input.value=value
    input.onchange=draw
  }
  function draw(){
    query=find.value;stage=filter.value;sort=order.value
    const archive=view==='archive'
    const q=query.trim()
    const active=criteria.filter(input=>input.value)
    savedFilters=Object.fromEntries(active.map(input=>[input.dataset.criteria,input.value]))
    const filterCount=active.length+Number(home&&!!stage)
    toggle.lastChild.textContent='Filters'+(filterCount?' · '+filterCount:'')
    if(home){
      const label={date:'Cases by hearing date',latest:'Recently updated cases',title:'Cases by name',court:'Cases by court',stage:'Cases by stage'}
      document.querySelector('#case-order').textContent=calendar.selected?'Hearings · '+dateLabel(calendar.selected):label[sort]
    }
    const accepted=c=>active.every(input=>{
      if(input.dataset.criteria!=='scope')return !c.confidential&&c[input.dataset.criteria]===input.value
      return ({client:clientWork(c)>0,today:c.date===today(),week:dueSoon(c),pinned:c.pinned,closed:c.closed})[input.value]
    })
    const all=cases.filter(c=>(!calendar?.selected||c.date===calendar.selected)&&accepted(c)&&c.archived===archive && (!stage||c.stage===stage) &&
      (!q||!c.confidential && matches(q,c.title,c.client,c.court,c.number,c.stage,c.cnr,c.kind,c.owner,c.team,c.members)))
    const recent=home?[]:all.filter(c=>!c.confidential).sort((a,b)=>{
      const rank=c=>visits.includes(c.id)?visits.indexOf(c.id):99
      return rank(a)-rank(b)||(demoMode&&a.sample&&b.sample?sortByDate(a,b):b.updated-a.updated)||sortByDate(a,b)
    }).slice(0,4)
    all.sort(sort==='date'?sortByDate:sort==='latest'?(a,b)=>b.updated-a.updated:(a,b)=>(a[sort]||'').localeCompare(b[sort]||''))
    const heading=(label,n)=>`<h2>${label} <em>${n}</em></h2>`
    const cards=items=>`<div class="folio-grid">${items.map(cover).join('')}</div>`
    const head=(label,id)=>`<button data-order="${id}">${label}${i(sort===id?'arrow-down':'sort')}</button>`
    const table=home&&homeMode==='grid'?'':`<div class="case-table"><div class="case-line table-label">${head('Case name','title')}${[4,7,11].includes(design)?'<span>Client</span>':head('Court','court')}${head('Stage','stage')}${head('Next hearing','date')}<span>Chat</span></div>${all.map(caseRow).join('')}</div>`
    const filtered=stage||q||active.length||calendar?.selected
    const empty=filtered?'No matching cases':archive?'No archived cases':'Create your first case folder'
    list.className='library '+(home?homeMode:mode)
    if(home&&(all.length||filtered)){
      list.innerHTML=all.length?(homeMode==='grid'?hearing.cards(all):table):
        `<div class="empty first-case"><h2>${calendar.selected&&!stage&&!q&&!active.length?'No hearings on this date':'No matching cases'}</h2><button id="reset-list">Clear filters</button></div>`
      return
    }
    if(all.length && !filtered && !archive && recent.length && design!==1 && mode===([2,3,6,13].includes(design)?'grid':'list')){
      list.innerHTML=layout({all,recent,heading,cards,table,practice})
      return
    }
    list.innerHTML=all.length?`${!filtered&&!archive&&mode==='list'&&recent.length?heading('Recent',recent.length)+cards(recent):''}
      ${heading(filtered?'Results':archive?'Archived cases':'All cases',all.length)}
      ${mode==='list'?table:cards(all)}`:
      `<div class="empty first-case"><div class="folio-art">${binder}</div><h2>${empty}</h2>${filtered?'<button id="reset-list">Clear filters</button>':archive?'':'<div class="row"><button class="primary" data-action="create">Create folder</button><button data-action="sample">Try a sample case</button></div>'}</div>`
  }
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
    if(home)homeMode=b.dataset.view
    else mode=b.dataset.view
    document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',el===b))
    draw()
  })
  list.onclick=e=>{
    const col=e.target.closest('[data-order]')
    if(col){ order.value=col.dataset.order; draw() }
    if(e.target.closest('#reset-list'))clear()
  }
  find.oninput=filter.onchange=order.onchange=draw
  draw()
}
if(desktop){
  document.documentElement.classList.add('desk')
  if(graphite)document.documentElement.classList.add('graphite')
  document.documentElement.classList.toggle('retracted',collapsed)
  document.documentElement.dataset.study='d'+design
  const expand=open=>{
    $('.desk-side')?.classList.toggle('open',open)
    $('#collapse')?.setAttribute('aria-expanded',narrow.matches?open:!collapsed)
  }
  narrow.addEventListener('change',()=>expand(false))
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && $('.desk-side.open') && !$('dialog[open]')){expand(false);$('#collapse').focus()}
  })
  document.addEventListener('click',event=>{
    const button=event.target.closest('#collapse')
    if(narrow.matches){
      if(button)expand(!$('.desk-side.open'))
      else if(!event.target.closest('.desk-side')||event.target.closest('a,button'))expand(false)
      return
    }
    if(!button) return
    collapsed=!collapsed
    try{localStorage.setItem(collapseKey,collapsed?'1':'0')}catch{}
    document.documentElement.classList.toggle('retracted',collapsed)
    expand(false)
  })
}

function layout({all,recent,heading,cards,table,practice}){
  const c=recent[0]
  const hearings=all.filter(x=>x.date>=today()&&!x.confidential).sort(sortByDate)
  const first=hearings[0]||c
  const full=heading('All cases',all.length)+table
  const shelf=(n=4)=>heading('Recent',Math.min(n,recent.length))+cards(recent.slice(0,n))
  const split=(a,b)=>`<div class="split"><div>${a}</div><div>${b}</div></div>`
  const jump=(item,key,text,icon)=>`<a href="#case/${item.id}/${key}">${i(icon)}${text}${i('chev-right')}</a>`
  const shortcuts=item=>`<div class="jump">${jump(item,'documents','Documents','files')}${jump(item,'research','Research','book')}${jump(item,'drafts','Drafting','pen')}${jump(item,'chat','Case chat','chat')}</div>`
  const teaser=item=>`<section class="block peek"><div class="row"><h2>Last opened</h2><a href="#case/${item.id}">${i('expand')}</a></div>
    <div class="portrait ${item.pinned?'gold':''}">${binder}<h3>${esc(item.title)}</h3><p>${esc(item.number)}</p></div>
    <div class="spec"><em>Client</em>${avatar(item)}<em>Court</em>${esc(item.court||'—')}<em>Next hearing</em>${when(item)}</div>
    ${shortcuts(item)}</section>`
  const rowHeading=(label,link,title)=>`<div class="row list-title"><h2>${label}</h2><a href="${link}">${title} ${i('arrow-right')}</a></div>`
  const banner=`<section class="next-brief"><span>${i('cal')} ${hearings.length?'Next hearing':'Last opened'} · ${when(first)}</span><h2>${esc(first.title)}</h2>
    <p>${esc(first.court)} · ${esc(first.stage)}</p><a class="btn" href="#brief/${first.id}">${i('doc-check')}Prepare for court</a></section>`
  const ribbon=`<div class="ribbon">${Array.from({length:7},(_,n)=>{
    const d=today(n),items=hearings.filter(x=>x.date===d)
    return `<a href="${items.length===1?'#case/'+items[0].id:'#diary'}"><span>${new Date(d+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short'})}</span><strong>${Number(d.slice(-2))}</strong>${items.length?`<em>${amount(items.length,'hearing')}</em>`:'<em>—</em>'}</a>`
  }).join('')}</div>`
  const convo=c.chat?.at(-1)
  const chat=`<section class="block mini-chat"><div class="row"><h2>${i('chat')} Case chat</h2><a href="#case/${c.id}/chat">${i('expand')}</a></div><div class="chat-case ${c.pinned?'gold':''}">${binder}${esc(c.title)}</div>
    ${convo?`<p class="bubble">${esc(convo.question)}</p><h3>${logo} Juriva</h3><p>${esc(convo.answer.slice(0,200))}</p>`:'<h3>How can I help?</h3>'}
    <div class="bottom-chat">${shortcuts(c)}<a class="ask-link" href="#case/${c.id}/chat">Continue in case chat ${i('send')}</a></div></section>`
  switch(design){
    case 2:return heading('All folders',all.length)+cards(all)
    case 3:return split(heading('All folders',all.length)+cards(all),teaser(c))
    case 4:return shelf()+full
    case 5:return banner+full
    case 6:{
      const columns=[['Next 3 days',x=>x.date>=today()&&x.date<today(3)],['Later this week',x=>x.date>=today(3)&&x.date<today(7)],['Other dates',x=>!x.date||x.date<today()||x.date>=today(7)]]
      return rowHeading('Hearing board','#diary','Court diary')+`<div class="lanes">${columns.map(([label,test])=>{const items=all.filter(test);return `<section>${heading(label,items.length)}${cards(items)}</section>`}).join('')}</div>`
    }
    case 7:return shelf()+full
    case 8:return split(shelf(3)+full,`<section class="block calendar-tile">${rowHeading('Court diary','#diary','Open')}<h3>${dateLabel(today())}</h3>${ribbon}</section>`+practice.agenda(hearings.slice(0,6)))
    case 9:return split(heading('Recent',recent.length)+cards(recent),full)
    case 10:return rowHeading('Case billing','#billing','All invoices')+practice.totals(all)+shelf()+heading('Cases and fees',all.length)+`<div class="case-table ledger-table"><div class="case-line table-label"><span>Case name</span><span>Client</span><span>Paid</span><span>Outstanding</span><span></span></div>${all.map(item=>{
      const due=paid=>'₹'+((item.invoices||[]).reduce((sum,r)=>sum+(paid?received(r):balance(r)),0)/100).toLocaleString('en-IN')
      return `<div class="case-line"><a class="line-title" href="#case/${item.id}">${i('doc-text')}${esc(item.title)}</a>${avatar(item)}<span>${due(true)}</span><span>${due(false)}</span><a title="Open billing" href="#billing/${item.id}">${i('bill')}</a></div>`
    }).join('')}</div>`
    case 11:return `<section class="chat-call">${logo}<h2>What would you like to work on?</h2><a href="#case/${c.id}/chat">Ask about ${esc(c.title)}… ${i('send')}</a></section>`+cards(recent)+full
    case 12:return rowHeading('Next seven days','#diary','Open diary')+ribbon+full
    case 13:return heading('Case files',all.length)+cards(all)
    case 14:return rowHeading('Continue working','#case/'+c.id,'Open case')+`<section class="resume">${cover(c)}<div class="excerpt"><em>Case summary</em><p>${esc(c.notes.find(n=>n.section==='Case summary')?.text.slice(0,190)||'No case summary yet.')}</p><span>${esc(c.court)} · ${when(c)}</span></div>${shortcuts(c)}</section>`+full
    case 15:return split(shelf(3)+full,chat)
    default:return shelf()+full
  }
}
