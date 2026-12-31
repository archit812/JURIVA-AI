import {adverseReference,eligibleResearch} from './answer-review.js'
import {icon} from './icons.js'
import {pages} from './document-engine.js'
import {esc} from './desk-text.js'
import {reviewedChat} from './native.js'

export function mountSources(root,c,insert){
  const refs=eligibleResearch(c).filter(r=>r.source)
  const list=()=> {
    root.innerHTML='<div class="studio-caption">Case files <span>'+c.docs.length+'</span></div>'+
      c.docs.map((d,i)=>'<button data-file="'+i+'">'+icon('doc')+'<span>'+esc(d.name)+'</span></button>').join('')+
      (c.docs.length?'':'<p>Add a file in Documents to read it beside your draft.</p>')+
      (refs.length?'<div class="studio-caption">Insert reference</div>'+refs.map((r,i)=>'<button data-ref="'+i+'">'+esc(r.title)+' · '+esc(r.source)+'</button>').join(''):'')+
      '<div class="studio-caption">Case details</div>'+
      [c.title,c.number,c.court,c.client].filter(Boolean).map(t=>'<p>'+esc(t)+'</p>').join('')
    for(const button of root.querySelectorAll('[data-ref]'))button.onclick=()=>{
      const r=refs[button.dataset.ref]
      insert(r.title+' · '+r.source)
    }
    for(const button of root.querySelectorAll('[data-file]'))button.onclick=async()=>{
      const d=c.docs[Number(button.dataset.file)]
      root.innerHTML='<button id="back-files">'+icon('arrow-left')+' Case files</button><h3>'+esc(d.name)+'</h3><select aria-label="Source page" hidden></select><div class="source-text">Reading…</div>'
      const text=root.querySelector('.source-text'),select=root.querySelector('select')
      root.querySelector('#back-files').onclick=list
      try{
        const rows=await pages(c,d)
        if(!text.isConnected)return
        select.innerHTML=rows.map((_,i)=>'<option value="'+i+'">Page '+(i+1)+'</option>').join('')
        select.hidden=rows.length<2
        const cite=document.createElement('button')
        cite.textContent='Insert page reference'
        cite.onclick=()=>insert(d.name+' · p. '+(Number(select.value)+1))
        if(rows.length)root.insertBefore(cite,text)
        select.onchange=()=>{text.textContent=rows[select.value]||'No readable text on this page.';text.scrollTop=0}
        select.onchange()
      }catch(e){text.textContent=e.message}
    }
  }
  list()
}

export function mountAssistant(root,suggest,error,c){
  const $=q=>root.querySelector(q)
  const input=$('#studio-question'),attachment=$('#studio-quote'),preview=$('#studio-request')
  const thread=$('#studio-thread'),review=$('#studio-review')
  const action=$('#studio-intent')
  let excerpt='',target,job
  action.onchange=()=>{
    clear()
    input.placeholder=action.value?'Optional editing instructions…':'Ask a question…'
  }
  function clear(){
    job?.abort()
    job=null
    preview.hidden=true
    preview.replaceChildren()
    review.disabled=false
  }
  function attach(selection){
    target=selection
    const text=selection?.text||""
    clear()
    excerpt=text
    attachment.hidden=!text
    attachment.querySelector('span').textContent=text
    input.focus()
  }
  attachment.querySelector('button').onclick=()=>attach('')
  input.oninput=clear
  const turn=(role,text)=>{
    const el=document.createElement('div')
    el.innerHTML='<b>'+role+'</b><div></div>'
    el.lastChild.textContent=text
    thread.append(el)
    thread.scrollTop=thread.scrollHeight
  }
  review.onclick=()=>{
    clear()
    const explain=action.value==='explain'
    const editing=Boolean(action.value)&&!explain,context=excerpt
    if(editing&&target&&!target.doc.resolve(target.from).sameParent(target.doc.resolve(target.to)))
      return error(Error('Select a passage within one paragraph before requesting a rewrite.'))
    if((editing||explain)&&!context)return error(Error('Select a passage and attach it first.'))
    const question=explain?'Explain this selected passage in plain language. '+input.value.trim():editing?[action.value,'Return only the revised passage, without commentary or Markdown. Preserve facts and do not add authorities.',input.value.trim()].filter(Boolean).join(' '):input.value.trim()
    if(question.length>2000)return error(Error('Shorten the editing instruction.'))
    if(!question){input.focus();return}
    preview.hidden=false
    preview.innerHTML='<b>Review before sending</b><div></div><p>Only this question and the attached text go to the AI service. Use fictional data.</p><button id="studio-send">Send to AI</button><button id="studio-cancel">Cancel</button>'
    preview.querySelector('div').textContent=[question,context].filter(Boolean).join('\n\n')
    $('#studio-cancel').onclick=clear
    $('#studio-send').onclick=async()=>{
      job=new AbortController()
      const signal=job.signal
      $('#studio-send').disabled=review.disabled=true
      $('#studio-send').textContent='Sending…'
      $('#studio-cancel').textContent='Stop'
      try{
        const result=await reviewedChat(question,context,signal,c)
        if(signal.aborted||!root.isConnected)return
        if(!result.answer)throw Error('No answer was returned.')
        turn('You',question)
        turn('Juriva',result.answer)
        if(adverseReference(c,result.answer)){
          turn('Review required','This response mentions an authority marked overruled or reversed. Check Research before use.')
          clear()
          return
        }
        const original=target
        input.value=''
        attach('')
        if(editing){
          try{suggest(original,result.answer)}catch(e){error(e)}
        }
      }catch(e){
        if(!signal.aborted){clear();turn('Could not send',e.message)}
      }
    }
  }
  return {attach,clear}
}
