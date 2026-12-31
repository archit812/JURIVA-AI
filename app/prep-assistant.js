import {challengePrompt,challengeDraft,simulationPrompt,reframePrompt} from './argument-review.js'
import {adverseReference} from './answer-review.js'
import {reviewedChat} from './native.js'
import {pages} from './document-engine.js'
import {sourceLabel} from './model.js'
import {select} from './matter-forms.js'

const targets={
  assessment:{detail:'Assessment of strengths, risks, gaps and inconsistent statements'},
  argument:{position:'Our position',challenge:'Build argument and identify a weakness',simulate:'Simulate opposing counsel',reframe:'Reframe this issue',opponent:'Possible opposing position',counter:'Counterargument',reply:'Rebuttal',alternative:'Alternative submission',oral:'Oral submission'},
  witness:{comparison:'Statement comparison and potential inconsistencies',questions:'Cross-examination questions tied to each passage'}
}
const clean=text=>String(text||'').replace(/\s+/g,' ').trim()

export function assistFields(kind,disabled){
  if(disabled)return '<p>Online AI is disabled for this case. Continue editing locally.</p>'
  return `<details class="prep-assist"><summary>Draft from selected passages with AI</summary>
    ${select('destination','Draft for','',Object.entries(targets[kind]))}
    ${kind==='argument'?`<div data-rehearsal hidden>
      <p>Test your position against a hypothetical objection. The reply is a draft for review.</p>
      <label class="row"><input type="checkbox" name="stressReply">Also challenge my current rebuttal</label>
    </div>`:''}
    <p>Use fictional material. Only the request and excerpts shown for review will go to the AI service.</p>
    <button type="button" data-review>Review request</button>
    <div data-preview></div></details>`
}

export function assist(form,c,kind,facts,authorities){
  const output=form.querySelector('[data-preview]')
  const review=form.querySelector('[data-review]')
  if(!review)return
  let job
  const picker=form.elements.destination
  const updateMode=()=>{
    if(kind==='argument')form.querySelector('[data-rehearsal]').hidden=picker.value!=='simulate'
  }
  updateMode()
  picker.addEventListener('change',updateMode)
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
    const simulate=destination==='simulate'
    const structured={challenge:challengePrompt,simulate:simulationPrompt,reframe:reframePrompt}[destination]
    const prompt=structured||'Draft only this section for lawyer review: '+targets[kind][destination]+
      '. Use only supplied excerpts. Identify sources by document name or citation and page. Do not use temporary identifiers. Separate fact, inference and law. Flag missing support. Do not invent facts or authorities.'
    const sources=[]
    const add=(kind,label,text,opposing)=>sources.push({id:(kind==='Record'?'F':'L')+(sources.length+1),kind,label,text,opposing})
    try{
      for(const [i,f] of facts.entries()){
        if(!data.has('facts-'+i))continue
        const text=await pages(c,c.docs.find(d=>d.id===f.source))
        if(!active(signal))return
        if(!clean(f.quote)||!clean(text[Number(f.page)-1]).includes(clean(f.quote)))throw Error('Review the changed evidence before sending.')
        add('Record',sourceLabel(c,f),f.quote,data.get('pleading')===f.id)
      }
      if(kind==='argument')authorities.forEach((r,i)=>{
        const opposed=data.has('contrary-'+i)
        if(opposed&&data.has('law-'+i))throw Error('Choose one role for each authority.')
        if(opposed||data.has('law-'+i))add('Authority',(r.source||r.title)+' · PDF p. '+r.evidence.page,r.evidence.excerpt,opposed)
      })
      if(!sources.length)throw Error('Select at least one passage first.')
      const topic=kind==='witness'?'':data.get('title').trim()
      if((simulate||destination==='challenge')&&(!topic||!sources.some(s=>s.kind==='Record'&&!s.opposing)))throw Error('Enter an issue and select a supporting record passage.')
      if(data.get('pleading')&&!sources.some(s=>s.kind==='Record'&&s.opposing))throw Error('Select the opposing pleading under Record passages too.')
      const blocks=sources.map(s=>(s.opposing?'Opposing ':'')+s.kind+' · '+s.label+'\n'+s.text)
      if(kind!=='witness')blocks.unshift('Topic · '+topic)
      const request={topic,sources}
      if(destination==='reframe'&&!sources.some(s=>s.kind==='Record'))throw Error('Choose at least one record passage to frame the issue.')
      if(simulate){
        request.position=data.get('position').trim()
        if(!request.position)throw Error('Enter your position first.')
        if(data.has('stressReply')){
          request.reply=data.get('reply').trim()
          if(!request.reply)throw Error('Write a rebuttal first or uncheck the follow-up option.')
        }
      }
      const context=structured?JSON.stringify(request,null,2):blocks.join('\n\n')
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
          if(structured){
            const draft=challengeDraft(c,answer,sources,destination)
            if(destination==='reframe'){
              output.innerHTML='<p>Review this replacement question. The existing argument and links will remain.</p><div></div><button type="button">Use revised question</button><button type="button">Discard</button>'
              output.querySelector('div').textContent=draft.evidence
              output.lastChild.onclick=clear
              output.querySelector('button').onclick=()=>{
                form.elements.namedItem('title').value=draft.title
                clear()
                form.elements.namedItem('title').focus()
              }
              return
            }
            output.innerHTML='<p>Check the interpretation and each quotation. Appending will also prepare a private weakness for review.</p><div></div><button type="button">Append both for review</button><button type="button">Discard</button>'
            if(simulate){
              output.querySelector('p').textContent='This is a simulation. Appending adds to Counterargument and Rebuttal. The opposing party’s stated position stays unchanged.'
              output.querySelector('div').textContent=draft.counter+'\n\n'+draft.reply
            }else output.querySelector('div').textContent='Position\n'+draft.position+'\n\nPotential weakness\n'+draft.weakness
            output.lastChild.onclick=clear
            output.querySelector('button').onclick=()=>{
              const fields=Object.entries(draft).map(([key,value])=>{
                const field=form.elements.namedItem(key)
                return [field,[field.value,value].filter(Boolean).join('\n\n')]
              })
              if(fields.some(([field,value])=>value.length>field.maxLength)){
                output.querySelector('p').textContent='Shorten the draft fields before appending.'
                return
              }
              for(const [field,value] of fields)field.value=value
              clear()
              form.elements.namedItem(simulate?'counter':'weakness').focus()
            }
            return
          }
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
