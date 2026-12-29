import {adverseReference} from './answer-review.js'
import {reviewedChat} from './native.js'
import {pages} from './document-engine.js'
import {sourceLabel} from './model.js'
import {select} from './matter-forms.js'

const targets={
  assessment:{detail:'Assessment of strengths, risks, gaps and inconsistent statements'},
  argument:{position:'Our position',opponent:'Possible opposing position',counter:'Counterargument',reply:'Rebuttal',alternative:'Alternative submission',oral:'Oral submission'},
  witness:{comparison:'Statement comparison and potential inconsistencies',questions:'Cross-examination questions tied to each passage'}
}
const clean=text=>String(text||'').replace(/\s+/g,' ').trim()

export function assistFields(kind){
  return `<details class="prep-assist"><summary>Draft from selected passages with AI</summary>
    ${select('destination','Draft for','',Object.entries(targets[kind]))}
    <p>Use fictional material. Only the request and excerpts shown for review will go to the AI service.</p>
    <button type="button" data-review>Review request</button>
    <div data-preview></div></details>`
}

export function assist(form,c,kind,facts,authorities){
  const output=form.querySelector('[data-preview]')
  const review=form.querySelector('[data-review]')
  let job
  const clear=()=>{
    job?.abort()
    output.replaceChildren()
    review.disabled=false
  }
  form.addEventListener('input',clear)
  form.closest('dialog').addEventListener('close',clear,{once:true})
  const active=signal=>!signal.aborted&&form.isConnected&&form.closest('dialog[open]')
  review.onclick=async()=>{
    clear()
    job=new AbortController()
    const {signal}=job
    review.disabled=true
    const data=new FormData(form)
    const destination=data.get('destination')
    const prompt='Draft only this section for lawyer review: '+targets[kind][destination]+
      '. Use only supplied excerpts. Identify sources by document name or citation and page. Do not use temporary identifiers. Separate fact, inference and law. Flag missing support. Do not invent facts or authorities.'
    const blocks=[]
    try{
      for(const [i,f] of facts.entries()){
        if(!data.has('facts-'+i))continue
        const text=await pages(c,c.docs.find(d=>d.id===f.source))
        if(!active(signal))return
        if(!clean(f.quote)||!clean(text[Number(f.page)-1]).includes(clean(f.quote)))throw Error('Review the changed evidence before sending.')
        blocks.push('Record · '+sourceLabel(c,f)+'\n'+f.quote)
      }
      if(kind==='argument')authorities.forEach((r,i)=>{
        if(data.has('law-'+i))blocks.push('Authority · '+r.source+' · PDF p. '+r.evidence.page+'\n'+r.evidence.excerpt)
      })
      if(!blocks.length)throw Error('Select at least one passage first.')
      if(kind!=='witness')blocks.unshift('Topic · '+data.get('title').trim())
      const context=blocks.join('\n\n')
      if(context.length>30000)throw Error('Select fewer passages to stay under 30,000 characters.')
      output.innerHTML='<div></div><button type="button">Send to AI</button><button type="button">Cancel</button>'
      output.firstChild.textContent=prompt+'\n\n'+context
      output.lastChild.onclick=clear
      const send=output.querySelector('button')
      send.onclick=async()=>{
        send.disabled=true
        send.textContent='Sending…'
        try{
          const {answer}=await reviewedChat(prompt,context,signal,c)
          if(!active(signal))return
          if(answer&&adverseReference(c,answer))throw Error('This suggestion mentions an authority marked overruled or reversed. Review Research first.')
          if(!answer?.trim())throw Error('No answer was returned.')
          output.innerHTML='<p>Check all statements against the originals before using this suggestion.</p><div></div><button type="button">Append to draft</button><button type="button">Discard</button>'
          output.querySelector('div').textContent=answer
          output.lastChild.onclick=clear
          output.querySelector('button').onclick=()=>{
            const field=form.elements.namedItem(destination)
            const text=[field.value,answer].filter(Boolean).join('\n\n')
            if(text.length>field.maxLength){output.querySelector('p').textContent='Too long to append. Copy the portion you need.';return}
            field.value=text
            clear()
            field.focus()
          }
        }catch(e){if(active(signal)){output.textContent=e.message;review.disabled=false}}
      }
    }catch(e){if(active(signal)){output.textContent=e.message;review.disabled=false}}
  }
}
