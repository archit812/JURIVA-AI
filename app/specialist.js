import {esc} from './desk-text.js'
import {areaFor,choices,reviews} from './practice-areas.js'
import {pages} from './document-engine.js'
import {readSource} from './document-reader.js'
import {change,pending} from './matter-data.js'
import {mountRegister} from './specialist-register.js'
import {select} from './matter-forms.js'

const field=c=>select('practiceArea','Practice area',c?.practiceArea||'',choices)
export {field as areaField}
const states=['Open','Follow up','Reviewed']
const progress=rows=>rows.filter(r=>r?.state==='Reviewed').length+' of '+rows.length+' reviewed'
export function summary(c){
  const area=areaFor(c)
  return area?`<a class="area-summary" href="#case/${esc(c.id)}/specialist">
    <strong>${esc(area.title)}</strong><span>${progress(reviews(c,area))} · Open review →</span></a>`:''
}

// Keep original offsets for the reader. Bound the number of results in both
// panels so a long file and an everyday word cannot overwhelm the workspace.
export function locate(rows,raw){
  const terms=[...new Set(raw.split(',').map(x=>x.trim()).filter(Boolean))]
  if(!terms.length||terms.length>12)throw Error('Enter 1–12 terms separated by commas.')
  const pattern=new RegExp(terms.map(x=>x.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&')).join('|'),'giu')
  const hits=[]
  for(let i=0;i<rows.length&&hits.length<40;i++){
    const page=rows[i]||''
    pattern.lastIndex=0
    for(let m;(m=pattern.exec(page))&&hits.length<40;){
      const offset=Math.max(0,m.index-88)
      const quote=page.slice(offset,pattern.lastIndex+110)
      hits.push({page:i+1,offset,quote,start:m.index-offset,match:m[0]})
      pattern.lastIndex=offset+quote.length
    }
  }
  return hits
}
function docName(c,ref){return c.docs.find(d=>d.id===ref.source)?.name||'Missing file'}
async function verify(c,ref){
  const doc=c.docs.find(d=>d.id===ref.source)
  if(!doc)throw Error('File no longer available. Remove its excerpt or select another.')
  const text=(await pages(c,doc))[ref.page-1]
  if(!text||text.slice(ref.offset,ref.offset+ref.quote.length)!==ref.quote)
    throw Error('The passage changed. Remove or reselect it before saving.')
}
function extractButton(root,label,click){
  const btn=document.createElement('button')
  btn.type='button'
  btn.textContent=label
  btn.onclick=click
  root.append(btn)
}
// Surface literal differences without deciding that either account is correct.
function compare(host,selected,area){
  const {left,right}=selected
  host.replaceChildren()
  if(!left||!right)return
  const tokens=quote=>[...new Set(quote.match(/(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:[ ,]+\d{4})?)|\d{1,4}[./-]\d{1,2}[./-]\d{1,4}|(?:section|clause|धारा)\s*[\dA-Za-z().-]+|(?:₹\s*|Rs\.?\s*|INR\s*)?\d[\d,]*(?:\.\d+)?(?:\s*%|\s+(?:days|months|years|boxes|rolls|units|shares)\b)?/giu)||[])]
  const a=tokens(left.quote),b=tokens(right.quote)
  const only=(group,other)=>group.filter(v=>!other.some(x=>x.toLowerCase()===v.toLowerCase()))
  const values=[only(a,b),only(b,a)]
  if(!values.some(arr=>arr.length))return
  host.innerHTML=`<p>Figures and references found in just one excerpt · verify in context</p>
    <div>${values.map((arr,i)=>`<div><strong>${esc(i?area.right:area.left)}</strong>${esc(arr.join(' · ')||'—')}</div>`).join('')}</div>`
}

function attachPanel(node,c,side,issue,selected,modified,run){
  const box=node.querySelector('.area-clip'),results=node.querySelector('.area-matches')
  const picker=node.querySelector('select')
  let seq=0
  function paint(){
    const ref=selected[side]
    box.replaceChildren()
    if(!ref)return
    box.innerHTML=`<blockquote>${esc(ref.quote)}</blockquote>`
    extractButton(box,docName(c,ref)+' · p. '+ref.page,()=>run(()=>readSource(c,ref)))
    if(!c.archived)extractButton(box,'Remove excerpt',()=>{delete selected[side];modified();paint()})
    verify(c,ref).catch(e=>{
      if(selected[side]===ref&&box.isConnected){
        const warning=document.createElement('p')
        warning.setAttribute('role','alert')
        warning.textContent=e.message
        box.prepend(warning)
      }
    })
  }
  paint()
  if(!picker)return
  const query=node.querySelector('input')
  function clear(){seq++;results.replaceChildren()}
  picker.onchange=query.oninput=clear
  async function scan(){
    const ticket=++seq
    const doc=c.docs.find(d=>d.id===picker.value)
    const live=()=>ticket===seq&&node.isConnected
    results.textContent='Reading locally…'
    try{
      if(!doc)throw Error('Choose a file from this case.')
      const rows=await pages(c,doc)
      if(!live())return
      const hits=locate(rows,query.value)
      const missed=rows.filter(x=>!x?.trim()).length
      results.innerHTML=`<p>${hits.length?hits.length+(hits.length===40?'+':'')+' matching passages':'No matching passages. Try different terms.'}${missed||!rows.length?' Some pages have no readable text. Check OCR in Documents.':''}</p>`
      for(const {match,start,...hit} of hits){
        const ref={...hit,source:doc.id}
        const item=document.createElement('section')
        item.innerHTML=`<p>${esc(hit.quote.slice(0,start))}<mark>${esc(match)}</mark>${esc(hit.quote.slice(start+match.length))}</p>`
        extractButton(item,'Page '+hit.page,()=>run(()=>readSource(c,ref)))
        extractButton(item,'Use excerpt',()=>{
          selected[side]=ref
          modified()
          paint()
          clear()
        })
        results.append(item)
      }
    }catch(e){if(live())results.textContent=e.message}
  }
  node.querySelector('[data-locate]').onclick=scan
  query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();scan()}}
}

export function mountSpecialist(host,c,{commit,modal,run}){
  const area=areaFor(c),editable=!c.archived,rows=area?reviews(c,area):[]
  const route=location.hash
  let dirty=false
  const valid=()=>host.isConnected&&location.hash===route
  const store=next=>{
    if(!valid()||!editable)throw Error('Reopen this active case before saving.')
    return commit(next)
  }
  host.innerHTML=`<div class="area-head">
    <div><h2>${area?esc(area.title):'Specialist review'}</h2>
    <p>${area?progress(rows)+' · '+(c.practiceArea?'Case preset':'From matter type'):'Choose a practice area for this case. You can change it later.'}</p></div>
    <div>${editable?'<button data-preset>'+(area?'Change area':'Choose area')+'</button>':''}
    ${area&&editable?'<button data-draft-review>Prepare review draft</button>':''}</div>
  </div>${area?'<details class="plan"></details><div class="area-columns"><nav aria-label="Review topics"></nav><div class="area-work"></div></div>':''}`
  const $=s=>host.querySelector(s)
  if(editable)$('[data-preset]').onclick=()=>modal('Practice area',field(c)+
    '<p>Changing the preset keeps saved reviews. Switch back to reopen them. General keeps all common tools.</p>',
    'Apply to this case',({practiceArea})=>store({...c,practiceArea}))
  if(!area)return
  const list=$('nav'),work=$('.area-work')
  const tabs=area.issues.map((issue,n)=>{
    const btn=document.createElement('button')
    btn.innerHTML=`<strong>${esc(issue.label)}</strong><span>${esc(rows[n]?.state||'Open')}</span>`
    btn.onclick=()=>{if(btn.getAttribute('aria-pressed')!=='true')show(n)}
    list.append(btn)
    return btn
  })
  function modified(){
    dirty=true
    $('.plan fieldset').disabled=true
    work.querySelector('[data-reset]').hidden=false
    work.querySelector('[data-save]').disabled=false
    work.querySelector('[role=status]').textContent='Unsaved changes. Save or discard before switching topics.'
    for(const b of tabs)b.disabled=true
    $('[data-preset]').disabled=$('[data-draft-review]').disabled=true
  }
  function show(index){
    const issue=area.issues[index],saved=rows[index]
    const selected={...saved?.clips}
    dirty=false
    $('.plan fieldset').disabled=false
    tabs.forEach((b,n)=>{b.disabled=false;b.setAttribute('aria-pressed',String(index===n))})
    if(editable)$('[data-preset]').disabled=$('[data-draft-review]').disabled=false
    function panel(side,title){
      return `<div class="area-source" data-side="${side}">
        <h3>${esc(title)}</h3>
        <div class="area-clip"></div>
        ${editable&&c.docs.length?`<select aria-label="${esc(title)} file"><option value="">Choose document</option>${c.docs.map(d=>`<option value="${esc(d.id)}" ${selected[side]?.source===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select>
          <div><input aria-label="${esc(title)} terms" maxlength="180" value="${esc(issue.terms)}">
          <button type="button" data-locate>Find</button></div>
          <div class="area-matches"></div>`:''}</div>`
    }
    work.innerHTML=`<h2>${esc(issue.label)}</h2><p>${esc(issue.hint)}</p>
      ${editable&&!c.docs.length?`<p><a href="#case/${esc(c.id)}/documents">Add documents →</a> to compare source passages. You can record findings without files.</p>`:''}
      ${c.docs.length||saved?.clips?.left||saved?.clips?.right?`<div class="area-pair">${panel('left',area.left)}${panel('right',area.right)}</div>`:''}
      <div class="area-contrast"></div>
      ${editable&&c.docs.length?'<p>Search terms are separated by commas. Check the original pages before relying on excerpts.</p>':''}
      ${editable?`<form><label>Finding<textarea name="finding" rows="4" maxlength="6000" placeholder="What agrees, what differs, and what still needs checking?">${esc(saved?.finding)}</textarea></label>
      <div class="area-controls">${select('state','Review status',saved?.state||'Open',states)}
        <button type="button" data-reset hidden>Discard changes</button>
        <button class="primary" data-save disabled>Save review</button></div>
      <p role="status"></p></form>`:`<p class="area-finding">${esc(saved?.finding||'No finding saved.')}</p>`}
      ${editable&&saved?'<button data-task-review>Create follow-up task</button>':''}`
    const compareClips=()=>compare(work.querySelector('.area-contrast'),selected,area)
    compareClips()
    for(const node of work.querySelectorAll('[data-side]'))attachPanel(node,c,node.dataset.side,issue,selected,()=>{modified();compareClips()},run)
    if(!editable)return
    const form=work.querySelector('form')
    form.oninput=modified
    form.querySelector('[data-reset]').onclick=()=>show(index)
    form.onsubmit=e=>{
      e.preventDefault()
      if(!dirty)return
      const finding=form.elements.finding.value.trim(),state=form.elements.state.value
      if(state!=='Open'&&!finding){form.querySelector('[role=status]').textContent='Record your finding before changing status.';return}
      run(async()=>{
        const clips={...selected}
        await Promise.all(Object.values(clips).map(ref=>verify(c,ref)))
        const review={area:area.id,issue:issue.key,state,finding,clips}
        const other=(c.specialistReviews||[]).filter(x=>x!==saved)
        await store({...c,specialistReviews:[...other,review],lastReview:issue.key})
      })
    }
    if(saved)work.querySelector('[data-task-review]').onclick=()=>{
      if(dirty){form.querySelector('[role=status]').textContent='Save or discard your changes first.';return}
      modal('Follow-up task',`<label>Task<input name="title" required maxlength="240" value="${esc(area.title+' · '+issue.label)}"></label><label>Due date<input name="date" type="date"></label><p>Dated tasks follow your Calendar preferences.</p>`,
        'Create task',({title,date})=>{
          if(!title)throw Error('Enter a task title.')
          if(pending(c).some(t=>t.title.toLowerCase()===title.toLowerCase()))throw Error('This task is already open.')
          return store(change(c,'tasks',{id:crypto.randomUUID(),title,date,bundle:false,updated:Date.now(),category:'Follow-up'}))
        })
    }
  }
  mountRegister($('.plan'),c,area.id,{modal,run,store,valid,locate,draft:(...args)=>run(()=>prepare(...args))})
  show(Math.max(0,area.issues.findIndex(i=>i.key===c.lastReview)))
  if(editable)$('[data-draft-review]').onclick=()=>run(()=>prepare())
  async function prepare(plan,entries=[],totals,describe){
    if(!rows.some(Boolean)&&!entries.length)throw Error('Save a finding, excerpt or entry first.')
    const title=plan?.output||area.title+' review'
    const blocks=[c.title+' · '+title,'Working draft · Check source pages, figures and open items before use.']
    if(plan){
      blocks.push([c.court,c.number,c.client].filter(Boolean).join(' · '))
      if(entries.length){
        if(area.id==='tax'&&new Set(entries.map(r=>JSON.stringify([r.title,r.values.issuer,r.values.period]))).size>1)
          throw Error('Filter to one notice, issuer and period before preparing a reply.')
        blocks.push(plan.name)
        for(const [n,r] of entries.entries()){
          let text=describe(r)
          if(area.id==='tax'){
            const v=r.values
            if(!n)blocks.push('To '+(v.issuer||'[Authority]')+'\nRe · '+r.title+' · '+(v.period||'[Period]')+
              '\nIn response to the above notice, we submit the following.')
            text='Question · '+(v.query||'[Insert question]')+'\nResponse · '+(v.reply||'[Insert response]')+
              '\nEnclosed · '+(v.annexure||'[List supporting documents]')
          }
          blocks.push((n+1)+'. '+text)
        }
        blocks.push(...totals())
      }
      for(const section of plan.sections)blocks.push(section+'\n[Complete before use]')
    }else for(const [n,issue] of area.issues.entries()){
      const r=rows[n],parts=[issue.label+' — '+(r?.state||'Open'),r?.finding||'No finding recorded.']
      for(const ref of Object.values(r?.clips||{})){
        try{await verify(c,ref)}catch{throw Error('Recheck the saved excerpt in '+issue.label+' before preparing a draft.')}
        parts.push(docName(c,ref)+' · p. '+ref.page+'\n“'+ref.quote+'”')
      }
      blocks.push(parts.join('\n'))
    }
    if(!valid()||dirty)return
    const text=blocks.filter(Boolean).join('\n\n')
    if(text.length>100000)throw Error('Review exceeds the draft limit. Filter or shorten the entries before continuing.')
    const note=plan?entries.length+' matching entries. Internal notes and review excerpts are excluded. Check personal details and placeholders.':'This creates a separate copy in Drafting. Check any sensitive excerpts first.'
    modal('Review draft',`<p>${esc(note)}</p>
      <label>Title<input name="title" required maxlength="180" value="${esc(title)}"></label>
      <label>Draft text<textarea rows="12" required name="text" maxlength="100000">${esc(text)}</textarea></label>`,'Save to Drafting',
      ({title,text})=>{
        if(!title||!text)throw Error('Enter a draft title and text.')
        return store({...c,drafts:[{id:crypto.randomUUID(),title,text},...c.drafts]})
      })
  }
}
