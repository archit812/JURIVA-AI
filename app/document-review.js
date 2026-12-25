import {esc,amount} from './desk-text.js'
import {icon} from './icons.js'
import {pages,readSource} from './court-file.js'
import {change} from './matter-data.js'
import {agentStep} from './native.js'
import {checked,numbered} from './agent-core.js'

const stop=new Set('what when which where who how did do does the this that was were are is a an on at and from in to of for date dates'.split(' '))
const tokens=text=>text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]
const datePattern=/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[-./]\d{1,2}[-./]\d{4}|\d{1,2}(?:st|nd|rd|th)?[\s-]+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:[,\s-]+\d{4})?)\b/gi
const dates=text=>text.match(datePattern)||[]

// Keep exact offsets in the original extraction, including repeated lines.
// Limit the number of displayed passages per file, not the number of pages scanned.
function passages(d,text,terms,datesOnly){
  const matches=[]
  let total=0,blank=0
  for(const [index,page] of text.entries()){
    if(!page.trim()){blank++;continue}
    for(const line of page.matchAll(/[^\r\n]+/g)){
      for(let start=0;start<line[0].length;start+=800){
        const raw=line[0].slice(start,start+800)
        const quote=raw.trim()
        if(!quote)continue
        const lower=quote.toLowerCase()
        const score=terms.filter(w=>lower.includes(w)).length
        if((terms.length&&!score)||(datesOnly&&!dates(quote).length))continue
        total++
        if(matches.length===8&&matches.at(-1).score>=score)continue
        matches.push({source:d.id,name:d.name,page:String(index+1),offset:line.index+start+raw.indexOf(quote),quote,score})
        matches.sort((a,b)=>b.score-a.score)
        if(matches.length>8)matches.pop()
      }
    }
  }
  return {matches,total,blank}
}

export function citationLinks(c,n){
  if(!Array.isArray(n.citations))return ''
  return n.citations.map((ref,index)=>{
    const d=c.docs.find(doc=>doc.id===ref.source)
    return d?`<button type="button" class="flat cited-source" data-note="${esc(n.id)}" data-citation="${index}">[S${index+1}] ${esc(d.name)} · p. ${esc(ref.page)}</button>`:''
  }).join('')
}

export function openReview(c,commit){
  const box=document.createElement('dialog')
  box.className='document-review'
  box.setAttribute('aria-label','Ask documents')
  box.innerHTML=`<div class="review-head"><div><h2>Ask documents</h2><p>${esc(c.title)}</p></div>
    <button type="button" class="icon" aria-label="Close document review" id="review-close">${icon('x')}</button></div>
    <div class="review-body">
      <section class="review-files"><h3>Case documents</h3>
        ${c.docs.map((d,k)=>`<label><input type="checkbox" value="${k}" ${c.docs.length===1?'checked':''}>
          <span>${esc(d.name)}<small></small></span></label>`).join('')}
      </section>
      <section class="review-work">
        <form><label for="review-query">Find passages on this device</label>
          <input type="search" id="review-query" autocomplete="off" maxlength="240" placeholder="e.g. delivery or payment">
          <div class="review-buttons"><button class="primary">Find passages</button><button type="button" id="review-dates">Compare dates</button></div>
        </form>
        <p role="status" id="review-status">Choose files, then search for keywords or compare dates. Check the original before relying on extracted text.</p>
        <div id="review-results"></div>
        <div id="review-selection" hidden>
          <label>Question or instruction<input id="review-task" maxlength="1650" placeholder="When did delivery take place?"></label>
          <div class="review-buttons"><button id="review-ai">Review for AI</button>${c.archived?'':'<button id="review-note">Save private note</button><button id="review-conflict">Mark conflict</button>'}</div>
          <div id="review-detail"></div>
        </div>
        <p role="alert" id="review-error"></p>
      </section>
    </div>`
  document.body.append(box)
  const $=selector=>box.querySelector(selector)
  const inputs=[...box.querySelectorAll('.review-files input')]
  const status=$('#review-status'),results=$('#review-results'),selection=$('#review-selection')
  const detail=$('#review-detail'),error=$('#review-error'),task=$('#review-task')
  let revision=0,hits=[],evidence=[],answer='',job
  const reveal=el=>el.scrollIntoView({block:'nearest'})
  const clearDetail=()=>{
    job?.abort()
    job=null
    answer=''
    evidence=[]
    detail.replaceChildren()
    error.textContent=''
  }
  function reset(){
    revision++
    clearDetail()
    hits=[]
    task.value=''
    selection.hidden=true
    results.replaceChildren()
    for(const el of inputs)el.nextElementSibling.querySelector('small').textContent=''
    status.textContent='Run a search to see passages from the selected files.'
  }
  box.onclose=()=>{reset();box.remove()}
  $('#review-close').onclick=()=>box.close()
  $('.review-files').onchange=reset
  $('#review-query').oninput=reset
  task.oninput=clearDetail
  const run=fn=>async()=>{
    error.textContent=''
    try{await fn()}catch(e){if(box.open){error.textContent=e.message||String(e);reveal(error)}}
  }
  const picked=()=>[...results.querySelectorAll('input:checked')].map(el=>hits[Number(el.value)])
  results.onchange=()=>{
    clearDetail()
    const rows=picked()
    selection.hidden=!rows.length
    if(!c.archived)$('#review-conflict').disabled=rows.length<2
  }
  async function search(datesOnly){
    reset()
    const turn=revision
    const files=inputs.filter(el=>el.checked)
    if(!files.length)throw Error('Choose one or more files.')
    const query=$('#review-query').value.trim()
    const terms=[...new Set(tokens(query).filter(w=>!stop.has(w)))]
    if(!datesOnly&&!terms.length&&query)terms.push(query.toLowerCase())
    let unreadable=0,blank=0,count=0
    for(const [index,input] of files.entries()){
      if(!box.open||turn!==revision)return
      const d=c.docs[Number(input.value)],info=input.nextElementSibling.querySelector('small')
      status.textContent=`Reading ${index+1} of ${files.length}…`
      try{
        const text=await pages(c,d)
        if(!box.open||turn!==revision)return
        const found=passages(d,text,terms,datesOnly)
        blank+=found.blank
        count+=found.total
        hits.push(...found.matches)
        info.textContent=amount(text.length,'page')+' · '+amount(found.total,'passage')+(found.blank?' · '+found.blank+' blank':'')
      }catch(e){
        if(!box.open||turn!==revision)return
        info.textContent=e.message||String(e)
        unreadable++
      }
    }
    const partial=unreadable||blank?' Some pages or files could not be read.':''
    const coverage=(files.length-unreadable)+' of '+amount(files.length,'file')+' read.'
    const different=datesOnly&&new Set(hits.map(h=>h.source)).size>1&&new Set(hits.flatMap(h=>dates(h.quote))).size>1
    status.textContent=coverage+partial+(count?` Showing ${hits.length} of ${count} passages. Select passages to work with them.`:' No matching passage found in readable text.')+
      (different?' Different date expressions found. Check whether they refer to the same event.':'')
    results.innerHTML=hits.map((h,k)=>`<article><label><input type="checkbox" value="${k}"><span>${esc(h.name)}</span></label>
      <button class="flat" data-read="${k}">Page ${h.page} ${icon('arrow-right')}</button>
      <p>${datesOnly?esc(h.quote).replace(datePattern,date=>'<mark>'+date+'</mark>'):esc(h.quote)}</p></article>`).join('')
  }
  $('form').onsubmit=e=>{e.preventDefault();run(()=>search(false))()}
  $('#review-dates').onclick=run(()=>search(true))
  box.onclick=e=>{
    const cite=e.target.closest('[data-evidence]')
    if(cite)return run(()=>readSource(c,evidence[Number(cite.dataset.evidence)]))()
    const link=e.target.closest('[data-read]')
    if(link)run(()=>readSource(c,hits[Number(link.dataset.read)]))()
  }
  $('#review-ai').onclick=run(()=>{
    clearDetail()
    const rows=picked()
    if(!task.value.trim())throw Error('Enter a question to ask about these passages.')
    const sources=numbered(rows.map(h=>({kind:'File',text:h.quote,label:h.name+' · p. '+h.page})))
    const question='Answer only from these passages. Cite each factual point with [S1] style IDs and exact supporting excerpts. If unsupported, say what is missing. Compare differing accounts without deciding which is true.\n'+task.value.trim()
    detail.innerHTML=`<h3>Review before sending</h3><p>The AI service will receive this question, file names, page numbers and selected text. Use fictional data only.</p>
      <div class="review-preview"></div><div class="review-buttons"><button id="review-send" class="primary">Send to AI</button><button id="review-back">Cancel</button></div>`
    $('.review-preview').textContent=question+'\n\n'+sources.map(s=>'[S'+s.id+'] '+s.label+'\n'+s.text).join('\n\n')
    reveal(detail)
    $('#review-back').onclick=clearDetail
    $('#review-send').onclick=run(async()=>{
      const controller=new AbortController()
      job=controller
      $('#review-send').disabled=true
      $('#review-back').textContent='Stop'
      try{
        const response=await agentStep('write',question,JSON.stringify({skill:'Custom draft',sources}),controller.signal)
        if(controller.signal.aborted||!box.open)return
        const result=checked(response,sources)
        if(!result.evidence.length||!result.body.match(/\[S\d+\]/)){
          detail.textContent='No cited answer was returned. Review the passages or try another question.'
          return
        }
        // Match the validator's whitespace normalization but retain original offsets.
        evidence=result.evidence.map(item=>{
          const row=rows[item.id-1]
          const words=item.quote.trim().split(/\s+/)
          const normalized=row.quote.replace(/\s+/g,' ')
          const start=normalized.indexOf(words.join(' '))
          let offset=0
          for(const part of row.quote.matchAll(/\s+/g)){
            if(part.index-offset>=start)break
            offset+=part[0].length-1
          }
          const first=start+offset
          let end=first
          for(const word of words)end=row.quote.indexOf(word,end)+word.length
          return {...row,offset:row.offset+first,quote:row.quote.slice(first,end)}
        })
        answer=result.body
        detail.innerHTML=`<h3>Answer for review</h3><div class="copy">${esc(answer)}</div>
          ${result.evidence.map((item,k)=>`<button class="flat cited-source" data-evidence="${k}">[S${item.id}] ${esc(item.quote)}</button>`).join('')}
          ${result.checks.map(v=>`<p>${esc(v)}</p>`).join('')}`
        reveal(detail)
      }catch(e){
        if(controller.signal.aborted)return
        clearDetail()
        throw e
      }
    })
  })
  if(!c.archived){
    function editing(active){
      for(const el of box.querySelectorAll('.review-files, form, #review-results, #review-selection > label, #review-selection > .review-buttons'))el.inert=active
    }
    function prepare(conflict){
      const rows=picked()
      const body=[conflict?'Possible conflict':'Document review',task.value.trim(),answer,
        ...rows.map((r,k)=>`[S${k+1}] ${r.name} · p. ${r.page}\n${r.quote}`)].filter(Boolean).join('\n\n')
      if(body.length>20000)throw Error('Select fewer passages to keep this note under 20,000 characters.')
      job?.abort()
      error.textContent=''
      editing(true)
      const previous=[...detail.childNodes]
      detail.innerHTML=`<label>Private case note<textarea rows="6" maxlength="20000" id="review-copy">${esc(body)}</textarea></label>
        ${conflict?'<label>Follow-up task (optional)<input id="review-followup" maxlength="240" placeholder="Request the signed delivery record"></label><p>This creates a task in the case. No message will be sent.</p>':''}
        <div class="review-buttons"><button class="primary" id="review-save">Save to case</button><button id="review-back">Cancel</button></div>`
      reveal(detail)
      $('#review-back').onclick=()=>{
        error.textContent=''
        editing(false)
        if(answer)detail.replaceChildren(...previous)
        else clearDetail()
      }
      $('#review-save').onclick=run(async()=>{
        const text=$('#review-copy').value.trim()
        if(!text)throw Error('Write a note before saving.')
        const citations=rows.map(({source,page,offset,quote})=>({source,page,offset,quote}))
        const note={id:crypto.randomUUID(),section:'Private notes',text,citations}
        const title=$('#review-followup')?.value.trim()
        const next=title?change(c,'tasks',{id:crypto.randomUUID(),title,category:'Client response',done:false,bundle:false,updated:Date.now()}):c
        const button=$('#review-save')
        button.disabled=true
        try{await commit({...next,notes:[note,...c.notes]})}finally{button.disabled=false}
      })
    }
    $('#review-note').onclick=run(()=>prepare(false))
    $('#review-conflict').onclick=run(()=>prepare(true))
  }
  box.showModal()
}
