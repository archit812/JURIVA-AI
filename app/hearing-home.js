import {icon as i} from './icons.js'
import {esc,amount} from './desk-text.js'
import {today,dateLabel,sortByDate} from './model.js'
import {items,pending} from './matter-data.js'
import {identity} from './session.js'
import {demoMode} from './store.js'

const format=(day,options)=>new Date(day+'T12:00:00').toLocaleDateString('en-IN',options)
const month=day=>format(day,{month:'long',year:'numeric'})
const visibleCases=cases=>cases.filter(c=>!c.archived&&!c.confidential)
const resources=[['docs','Documents','files','documents'],['drafts','Drafts','pen','drafts'],['research','Research','book','research']]

export function sidebar({logo,cases,focused,finder,active,pinned,recent,nav,links,expanded}){
  const visible=visibleCases(cases)
  const otherPins=pinned.filter(c=>c.id!==focused?.id)
  const total=key=>visible.reduce((n,c)=>n+(c[key]?.length||0),0)
  const name=demoMode?'Demo workspace':identity?.email||'Local preview'
  return `<aside class="desk-side">
    <div class="desk-brand">
      <a href="#tools" class="more-tools" title="All tools" aria-label="All tools">${i('dots')}</a>
      <button type="button" class="icon" id="collapse" aria-label="Toggle sidebar" title="Toggle sidebar" aria-expanded="${expanded}">${i('sidebar')}<span>Menu</span></button>
      <a class="wordmark juriva-brand" aria-label="Juriva case folders" href="#cases">${logo}<span>JURIVA</span></a>
    </div>
      ${focused?`<a class="selected-case" href="#case/${focused.id}" title="${esc(focused.title)}">${i(focused.confidential?'lock':'folder')}<span><em>Current case</em>${esc(focused.title)}</span></a>`:''}
    <div class="desk-scroll"><nav>
      ${finder}
      ${nav('dashboard','layout','Dashboard')}
      ${nav('cases','folder','Case folders',active.length)}
      ${nav('assistant','chat','General chat')}
      <small>Practice</small>
      ${nav('diary','cal','Court diary',active.filter(c=>c.date).length)}
      ${nav('tasks','check-c','My tasks',active.reduce((n,c)=>n+pending(c).length,0))}
      ${nav('contacts','users','Contacts',visible.reduce((n,c)=>n+items(c,'people').length,0))}
      ${nav('billing','bill','Billing')}
      ${nav('moot','gavel','Moot court')}
      <small>Library</small>
      ${resources.map(([key,label,glyph])=>`<button type="button" data-library="${key}" title="${label}" aria-haspopup="dialog">${i(glyph)}<span>${label}</span><em>${total(key)}</em></button>`).join('')}
      ${nav('archive','history','Archived',cases.length-active.length)}
      ${nav('plans','spark','Plans &amp; usage')}
      ${nav('tools','layout','All tools')}
    </nav>
    <section class="pinned">${otherPins.length?`<small>Pinned</small>${links(otherPins)}`:''}
    ${recent.length?`<details><summary>Recent chats</summary>${links(recent.slice(0,4),true)}</details>`:''}</section>
    </div><div class="desk-bottom">
      <a class="profile" href="${demoMode?'?ui=desk#cases':'?demo=1&ui=desk#cases'}" title="${demoMode?'My workspace':'Try demo cases'}">
        ${i('user')}<span><strong>${esc(name)}</strong><em>${demoMode?'My workspace':'Try demo cases'}</em></span>${i('chev-right')}</a>
      ${identity?`<a id="security-link" href="#tool/security" title="Security &amp; backups">${i('shield')}<span>Security &amp; backups</span></a>`:''}
      <button type="button" class="access-launch" data-action="${identity?'sign-out':'sign-in'}" title="${identity?'Sign out':'Sign in preview'}">${i('user')}<span>${identity?'Sign out':'Sign in'}</span>${identity?'':'<em>Preview</em>'}</button>
    </div></aside>`
}

function popup(title,body){
  const box=document.createElement('dialog')
  box.className='desk-choices'
  box.setAttribute('aria-label',title)
  box.innerHTML=`<div class="row"><h2>${esc(title)}</h2><button class="icon" aria-label="Close">${i('x')}</button></div>${body}`
  document.body.append(box)
  box.addEventListener('click',e=>{if(e.target.closest('a,button'))box.close()})
  box.onclose=()=>box.remove()
  box.showModal()
}

export function library(key,cases){
  const [,label,glyph,path]=resources.find(row=>row[0]===key)
  const rows=visibleCases(cases).sort(sortByDate)
  popup(label,`<p>Choose a case. Private cases are available from Case folders.</p>
    ${rows.map(c=>`<a href="#case/${c.id}/${path}">${i(glyph)}<span>${esc(c.title)}</span><em>${c[key]?.length||0}</em>${i('chev-right')}</a>`).join('')||'<p>No cases available here yet.</p>'}`)
}

export function actions(c){
  const links=[['','folder','Open case'],['/chat','chat','Case chat'],['/file/hearings','cal','Hearings'],['/documents','files','Documents'],['/drafts','pen','Drafting']]
  popup(c.title,`<p>${esc(c.number||c.court||'Case folder')}</p>
    ${links.map(([path,glyph,title])=>`<a href="#case/${c.id}${path}">${i(glyph)}${title}</a>`).join('')}
    <button data-action="desk-pin" data-id="${c.id}">${i('bookmark')}${c.pinned?'Unpin':'Pin'} case</button>`)
}

export function header(search,action){
  return `<div class="hearing-toolbar">
    <div class="week-arrows">
      <button type="button" data-shift="-7" title="Previous week" aria-label="Previous week">${i('chev-right')}</button>
      <button type="button" data-shift="7" title="Next week" aria-label="Next week">${i('chev-right')}</button>
    </div>
    ${search('Search cases, clients or courts')}
    ${action('refresh-cases','history','Refresh','refresh-cases')}
    ${action('create','plus','New case','new-case')}
  </div>
  <div class="salutation"><h1></h1><p></p></div>
  <div class="diary-heading"><h2><a href="#diary">Court diary</a></h2>
    <button id="week-reset" hidden>Today</button>
    <a href="#diary" title="Open Court diary" class="month-link"></a>
  </div>
  <div class="hearing-strip" role="group" aria-label="Filter by hearing date"></div>`
}

// Keep the date while visiting a case, without writing workspace data to disk.
let week
export function resetCalendar(){week=undefined}

export function calendar(cases,draw){
  const root=document.querySelector('main.cases')
  const live=cases.filter(c=>!c.archived)
  const counts=new Map()
  for(const c of live)if(c.date)counts.set(c.date,(counts.get(c.date)||0)+1)
  const strip=root.querySelector('.hearing-strip'), reset=root.querySelector('#week-reset')
  if(week?.day!==today())week={day:today(),offset:0,selected:''}
  let {offset,selected}=week
  function paint(){
    const hour=new Date().getHours(), now=today()
    root.querySelector('h1').textContent='Good '+(hour<12?'morning':hour<17?'afternoon':'evening')
    root.querySelector('.salutation p').textContent=[format(now,{weekday:'long',day:'numeric',month:'long'}),amount(live.length,'active case'),amount(counts.get(now)||0,'hearing')+' today'].join('  ·  ')
    const days=Array.from({length:7},(_,n)=>today(offset+n))
    const start=month(days[0]), end=month(days[6])
    root.querySelector('.month-link').innerHTML=i('cal')+(start===end?start:start+' – '+end)
    reset.hidden=!offset&&!selected
    strip.innerHTML=days.map(day=>{
      const n=counts.get(day)||0
      const label=dateLabel(day)+' · '+amount(n,'hearing')
      return `<button type="button" data-day="${day}" title="${label}" aria-label="${label}" aria-pressed="${selected===day}" ${day===now?'aria-current="date"':''} class="${(selected||now)===day?'chosen':''}">
        <span>${format(day,{weekday:'short'})}</span><b>${Number(day.slice(-2))}</b><u class="${n?'listed':''}"></u></button>`
    }).join('')
  }
  const change=(shift,date='')=>{offset=shift;selected=date;week={day:today(),offset,selected};paint();draw()}
  for(const b of root.querySelectorAll('[data-shift]'))b.onclick=()=>change(offset+Number(b.dataset.shift))
  reset.onclick=()=>change(0)
  strip.onclick=e=>{
    const date=e.target.closest('[data-day]')?.dataset.day
    if(!date)return
    change(offset,selected===date?'':date)
    strip.querySelector('[data-day="'+date+'"]').focus({preventScroll:true})
  }
  paint()
  return {get selected(){return selected},clear:()=>change(0)}
}

function timeLabel(time){
  if(!time)return 'Time pending'
  const [hour,minute]=time.split(':')
  return (Number(hour)%12||12)+':'+minute+(Number(hour)<12?' AM':' PM')
}

export function cards(rows){
  const year=today().slice(0,4)
  return `<div class="hearing-grid">${rows.map(c=>{
    const stamp=c.date?`<time datetime="${esc(c.date)}" class="hearing-date"><span>${format(c.date,{month:'short'})}</span><b>${esc(c.date.slice(-2))}</b>${year!==c.date.slice(0,4)?`<small>${esc(c.date.slice(0,4))}</small>`:''}</time>`:`<span class="hearing-date">${i('cal')}<span>Pending</span></span>`
    const meta=[c.date?timeLabel(c.time):'Date pending',c.stage].filter(Boolean)
    return `<article class="case-line folio-card hearing-card">
      <a class="line-title" href="#case/${c.id}" title="${esc([c.title,c.number,c.court,dateLabel(c.date)].filter(Boolean).join(' · '))}">
        ${stamp}<span class="hearing-copy"><strong>${esc(c.title)}</strong>
        <em>${esc(c.court||'Court pending')}</em><span>${esc(meta.join('  ·  '))}</span></span>
      </a>
      <button type="button" aria-label="Options for ${esc(c.title)}" title="Case options" aria-haspopup="dialog" data-case-options="${c.id}">${i('dots')}</button>
    </article>`
  }).join('')}</div>`
}
