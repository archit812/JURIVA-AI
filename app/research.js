import { icon as i } from './icons.js'
import { esc } from './desk.js'
import { sourceLabel } from './model.js'

// Keep a search while opening a record or a preview. Never persist terms in URLs or storage.
let lastSearch

function collect(cases) {
  return cases.flatMap(c=>{
    const rows=[]
    const add=(item,type,title,source,text,tab)=>rows.push({id:item.id,c,type,title,source,text,tab})
    for(const r of c.research||[]) add(r,'Research',r.title,r.source||'',r.text,'research')
    for(const n of c.notes) if(n.section!=='Private notes') add(n,'Notes',n.section,sourceLabel(c,n),n.text,'overview')
    for(const d of c.drafts||[]) add(d,'Drafts',d.title,'',d.text,'drafts')
    for(const d of c.docs) add(d,'Files',d.name,'','Filename only. Open Documents to download the original.','documents')
    return rows
  })
}

export function research(main,cases,origin,modal,saveEntry){
  const scope=origin.slice(1)
  const available=cases.filter(c=>scope?c.id===scope:!c.archived&&!c.confidential)
  const editable=available.filter(c=>!c.archived)
  const options=items=>items.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join('')
  const records=collect(available)
  const types=['All','Research','Notes','Drafts','Files']
  main.innerHTML=`<div class="desk-top">
    <a class="path" href="#tools${origin}">${i('layout')}All tools ${i('chev-right')}<strong>Legal research</strong></a>
    ${origin?`<a href="#case${origin}">Back to case</a>`:''}
    ${editable.length?`<button id="new-source" class="primary">${i('plus')}Add research</button>`:''}</div>
    <div class="research-body">
      <div class="row"><h1>Legal research</h1><a class="btn" href="#tool/research/${esc(scope)}/courts">Search Indian courts</a><a class="example-link" href="#example/research${origin}">Judgment search preview ${i('arrow-right')}</a></div>
      <p>Search saved case material here, or open Indian courts for the offline judgment index.</p>
      <div class="research-find">
        <label class="search">${i('search')}<input type="search" id="search" maxlength="500" placeholder="Search by keyword, case or citation" aria-label="Search saved material"></label>
        <select id="scope" aria-label="Case folder">${scope?'':'<option value="">All searchable cases</option>'}${options(available)}</select>
      </div>
      <div class="research-tabs"></div>
      <div class="research-grid"><section class="find-list" aria-label="Results"></section><section class="reading" aria-label="Selected record"></section></div>
    </div>`
  const $=selector=>main.querySelector(selector)
  const glyphs={Research:'book',Notes:'note',Files:'doc-text',Drafts:'pen'}
  const previous=lastSearch?.origin===origin ? lastSearch : null
  if(previous && (!previous.caseId || available.some(c=>c.id===previous.caseId))){
    $('#scope').value=previous.caseId
    $('#search').value=previous.query
  }
  let type=previous?.type || 'All'
  function draw(){
    const terms=$('#search').value.trim().toLowerCase().split(/\s+/)
    const chosen=$('#scope').value
    const pool=records.filter(r=>{
      if(chosen&&chosen!==r.c.id)return false
      const haystack=[r.title,r.c.title,r.c.number,r.source,r.type==='Files'?'':r.text].join(' ').toLowerCase()
      return terms.every(t=>haystack.includes(t))
    })
    const forType=k=>pool.filter(r=>k==='All'||r.type===k)
    $('.research-tabs').innerHTML=types.map(k=>`<button aria-pressed="${type===k}" data-kind="${k}">${k} <em>${forType(k).length}</em></button>`).join('')
    const results=forType(type)
    const selected=lastSearch?.origin===origin ? lastSearch.selected : null
    lastSearch={origin,type,caseId:chosen,query:$('#search').value}
    const list=$('.find-list')
    const reader=$('.reading')
    reader.hidden=!results.length
    list.innerHTML=results.map((r,k)=>`<button data-result="${k}"><span class="record-icon">${i(glyphs[r.type])}</span>
      <span><strong>${esc(r.title)}</strong><em>${esc(r.c.title)} · ${r.type}</em></span>${i('chev-right')}</button>`).join('')||
      `<div class="no-records"><h2>${available.length?'No matching records':'No searchable cases'}</h2>
      <p>${available.length?'Try another keyword or choose a different category.':'Open an individual case to search records excluded from global search.'}</p><a href="#cases">View case folders</a></div>`
    function display(index){
      const r=results[index]
      lastSearch.selected=r.id
      for(const button of list.querySelectorAll('button'))button.setAttribute('aria-pressed',String(+button.dataset.result===index))
      reader.innerHTML=`<div class="row"><span>${i(glyphs[r.type])}${r.type}</span><a href="#case/${r.c.id}/${r.tab}">Open in case ${i('arrow-right')}</a></div>
        <h2>${esc(r.title)}</h2><p>${esc(r.c.title)}${r.c.number?' · '+esc(r.c.number):''}</p>
        <div class="reading-text">${esc(r.text)}</div>
        ${r.source?`<div class="reference"><em>Saved source</em>${esc(r.source)}</div>`:''}
        <div class="row"><a class="btn" href="#case/${r.c.id}/chat">${i('chat')}Case chat</a>
        <a class="btn" href="#case/${r.c.id}/drafts">${i('pen')}Drafting</a></div>`
    }
    if(results.length)display(Math.max(0,results.findIndex(r=>r.id===selected)))
    list.onclick=e=>{
      const button=e.target.closest('button[data-result]')
      if(button){ display(+button.dataset.result); if(matchMedia('(max-width:780px)').matches)reader.scrollIntoView({block:'nearest'}) }
    }
  }
  $('.research-tabs').onclick=e=>{
    const k=e.target.closest('[data-kind]')?.dataset.kind
    if(k){type=k;draw()}
  }
  $('#search').oninput=$('#scope').onchange=draw
  if($('#new-source')) $('#new-source').onclick=()=>{
    modal('Add research',`<label>Case folder<select name="caseId" required><option value="">Choose a case</option>${options(editable)}</select></label>
      <label>Title<input name="title" maxlength="180" required></label>
      <label>Source or citation<input name="source" maxlength="1000"></label>
      <label>Findings<textarea name="text" rows="6" required maxlength="100000"></textarea></label>`,'Save research',
      async ({caseId,title,source,text})=>{
        const c=editable.find(item=>item.id===caseId)
        if(!c||!title||!text)throw Error('Choose a case and enter a title and findings.')
        lastSearch=undefined
        await saveEntry({...c,research:[{id:crypto.randomUUID(),title,source,text},...(c.research||[])]})
        const selector=document.querySelector('#scope')
        if(selector){selector.value=c.id;selector.onchange()}
      })
    document.querySelector('dialog [name=caseId]').value=$('#scope').value
  }
  draw()
}
