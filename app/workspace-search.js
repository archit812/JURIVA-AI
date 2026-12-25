import {icon} from './icons.js'
import {esc} from './desk-text.js'
import {dateLabel,sortByDate} from './model.js'
import {generalChat} from './store.js'
import * as threads from './threads.js'

const groups = ['All','Cases','Chats','Documents','Drafts','Research']
const normalize = text => String(text).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
const compact = text => String(text).replace(/\s+/g,' ').trim().slice(0,120)

// Unnamed chats use their most recent question as the display title.
// Never index answers, notes or attachment contents. Nothing is persisted.
function conversations(c,general=false) {
  const latest = new Map()
  for (const turn of c.chat) latest.set(turn.thread || threads.main,turn)
  return threads.options(c).flatMap(t=>{
    const last=latest.get(t.id)
    if (!last && t.id===threads.main && !c.mainTitle) return []
    const name=t.id===threads.main && !c.mainTitle ? last?.question : t.title
    return [{group:'Chats',glyph:'chat',name:compact(name || t.title),
      detail:general?'General chat · No case attached':'Case chat · '+c.title,
      url:threads.path(c,t.id,general),at:last?.at||0}]
  })
}

function indexed(row){
  return {...row,titleIndex:normalize(row.name),index:normalize([row.name,row.detail,row.keywords].join(' '))}
}

function catalogue(cases) {
  const folders=[], chats=[], resources=[]
  for (const c of cases.filter(c=>!c.archived&&!c.confidential).sort(sortByDate)) {
    const base='#case/'+c.id
    const detail=[c.number,c.client,c.court].filter(Boolean).join(' · ')
    folders.push({group:'Cases',glyph:'folder',name:c.title,detail:detail||'Case folder',
      keywords:[c.cnr,c.kind,c.owner,c.team,c.stage].join(' '),when:dateLabel(c.date),url:base})
    const identifiers=[c.number,c.cnr].filter(Boolean).join(' ')
    chats.push(...conversations(c).map(row=>({...row,keywords:identifiers})))
    for(const [key,label,glyph,panel] of [
      ['docs','Documents','doc','documents'],['drafts','Drafts','pen','drafts'],['research','Research','book','research']
    ]){
      for(const item of c[key]||[]) resources.push({group:label,glyph,name:item.name||item.title,
        detail:c.title,keywords:[identifiers,item.source].join(' '),url:base+'/'+panel+'/'+item.id})
    }
  }
  return {folders:folders.map(indexed),chats:chats.map(indexed),resources:resources.map(indexed)}
}

export function openSearch(cases,go) {
  if(document.querySelector('dialog[open]'))return
  const dialog=document.createElement('dialog')
  dialog.className='workspace-search'
  dialog.setAttribute('aria-label','Search workspace')
  dialog.innerHTML=`<div class="finder-head">${icon('search')}
    <input id="workspace-query" aria-label="Search workspace" autocomplete="off" spellcheck="false" autofocus
      role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="workspace-results"
      placeholder="Search cases, chats and files…" maxlength="200">
    <button class="flat" aria-label="Close search">Esc</button></div>
    <div class="finder-filters" role="group" aria-label="Search categories">${groups.map((g,n)=>`<button type="button" data-group="${g}" aria-pressed="${!n}">${g}</button>`).join('')}</div>
    <div id="workspace-results" role="listbox" aria-label="Search results"></div>
    <div class="finder-footer"><span role="status" aria-live="polite"></span><span>↑ ↓ &nbsp; Navigate &nbsp; &nbsp; ↵ &nbsp; Open</span></div>`
  document.body.append(dialog)
  const input=dialog.querySelector('input'), list=dialog.querySelector('[role=listbox]')
  const status=dialog.querySelector('[role=status]')
  const {folders,chats,resources}=catalogue(cases)
  const byRecent=(a,b)=>b.at-a.at
  let index=[...folders,...chats.sort(byRecent),...resources], group='All', results=[], active=0, unavailable=false
  // Avoid building thousands of result nodes for each keystroke. Keep the full
  // result count and make every match reachable by keyboard or scrolling.
  function appendBatch(through=list.children.length){
    const start=list.children.length
    if(start>=results.length)return
    const html=results.slice(start,Math.max(through+1,start+50)).map((r,k)=>{
      const n=start+k
      return `<div role="option" aria-selected="false" aria-posinset="${n+1}" aria-setsize="${results.length}" data-row-index="${n}" id="found-${n}">
        ${icon(r.glyph)}<div><strong>${esc(r.name)}</strong><span>${esc(r.detail)}</span></div>
        <small>${esc(r.when||r.group)}</small></div>`
    }).join('')
    list.insertAdjacentHTML('beforeend',html)
  }
  list.onscroll=()=>{
    if(list.scrollHeight-list.scrollTop-list.clientHeight<150)appendBatch()
  }
  function select(n,scroll=true){
    if(n>=list.children.length)appendBatch(n)
    const previous=list.children[active]
    previous?.setAttribute('aria-selected','false')
    active=n
    const option=list.children[n]
    if(!option || !results.length){input.removeAttribute('aria-activedescendant');return}
    option.setAttribute('aria-selected','true')
    input.setAttribute('aria-activedescendant',option.id)
    if(scroll)option.scrollIntoView({block:'nearest'})
  }
  function paint(keep=false){
    const previous=keep&&results[active]?.url
    const words=normalize(input.value).split(' ').filter(Boolean)
    const rows=index.filter(r=>(group==='All'||r.group===group)&&words.every(w=>r.index.includes(w)))
    if(words.length){
      const rank=r=>words.every(w=>r.titleIndex.includes(w))?0:1
      rows.sort((a,b)=>rank(a)-rank(b))
    }
    results=rows
    list.innerHTML=rows.length?'':'<p>No results. Try another name or category.</p>'
    appendBatch()
    status.textContent=(unavailable?'General chat unavailable · ':'')+rows.length+(rows.length===1?' result':' results')
    if(!keep)list.scrollTop=0
    select(Math.max(0,results.findIndex(r=>r.url===previous)),keep)
  }
  function open(n){
    const item=results[n]
    if(!item)return
    dialog.close()
    go(item.url)
  }
  input.oninput=()=>paint()
  input.onkeydown=e=>{
    if(e.isComposing||!results.length)return
    if(e.key==='Enter'){e.preventDefault();open(active)}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      select((active+(e.key==='ArrowDown'?1:-1)+results.length)%results.length)
    }
  }
  dialog.querySelector('.finder-head button').onclick=()=>dialog.close()
  dialog.querySelector('.finder-filters').onclick=e=>{
    if(!e.target.dataset.group)return
    group=e.target.dataset.group
    for(const btn of dialog.querySelectorAll('[data-group]'))btn.setAttribute('aria-pressed',btn.dataset.group===group)
    input.focus()
    paint()
  }
  list.onclick=e=>{
    const option=e.target.closest('[role=option]')
    if(option)open(Number(option.dataset.rowIndex))
  }
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const rect=dialog.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close()
  }
  dialog.onclose=()=>dialog.remove()
  paint()
  dialog.showModal()
  generalChat().then(record=>{
    if(!dialog.open)return
    const general=conversations(record,true).map(indexed)
    if(!general.length)return
    index=[...folders,...general.concat(chats).sort(byRecent),...resources]
    paint(true)
  }).catch(()=>{if(dialog.open){unavailable=true;paint(true)}})
}
