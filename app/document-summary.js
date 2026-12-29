import {layout,classify,types} from './document-engine.js'
import {readSource} from './document-reader.js'
import {numbered} from './agent-core.js'
import {agentStep} from './native.js'
import {esc,amount} from './desk-text.js'

const sections=['Facts','Allegations','Issues','Arguments','Findings','Reasoning','Possible conflict','Missing information']

// Preserve source whitespace and offsets even when the model compresses spaces.
export function quoted(row,quote){
  if(!row||typeof quote!=='string'||!quote.trim()||quote.length>2000)throw Error('Missing supporting quote.')
  const compact=quote.trim().replace(/\s+/g,' ')
  const start=row.quote.replace(/\s+/g,' ').indexOf(compact)
  if(start<0)throw Error('A summary quote was not found on the cited page. Review the original.')
  function original(index){
    let extra=0
    for(const part of row.quote.matchAll(/\s+/g)){
      if(part.index-extra>=index)break
      extra+=part[0].length-1
    }
    return index+extra
  }
  const first=original(start)
  return {...row,offset:row.offset+first,quote:row.quote.slice(first,original(start+compact.length))}
}

function verify(response,rows){
  if(!Array.isArray(response?.points)||response.points.length>100)throw Error('Incomplete summary. Try fewer pages.')
  return response.points.map(p=>{
    if(!sections.includes(p?.section)||typeof p.text!=='string'||!p.text.trim()||p.text.length>2000||
       !Array.isArray(p.evidence)||!p.evidence.length||p.evidence.length>20)
      throw Error('Uncited or invalid summary point. Review the source material.')
    const refs=p.evidence.map(e=>quoted(Number.isInteger(e?.id)&&rows[e.id-1],e?.quote))
    if(p.section==='Possible conflict'&&new Set(refs.map(r=>JSON.stringify([r.source,r.page,r.offset]))).size<2)
      throw Error('A possible conflict requires two distinct supporting passages.')
    return {section:p.section,text:p.text,refs}
  })
}

// Keep every source within the agent bridge limits, also for non-ASCII text.
function batches(rows){
  const groups=[]
  let batch=[],size=0
  for(const row of rows){
    const n=row.quote.length+row.name.length+60
    if(batch.length>=80||size+n>50000){groups.push(batch);batch=[];size=0}
    batch.push(row)
    size+=n
  }
  if(batch.length)groups.push(batch)
  return groups.map(rows=>({rows,sources:numbered(rows.map(r=>({kind:r.kind,label:r.name+' · p. '+r.page+' · part '+r.part,text:r.quote})))}))
}

const headings=[
  ['Allegations',/alleg|complain|accus|आरोप/i],
  ['Issues',/\bissue|whether|question|dispute/i],
  ['Arguments',/argu|submit|contend|counsel/i],
  ['Reasoning',/reason|because|therefore|in view of/i],
  ['Findings',/findings?|we hold|ordered|dismissed|allowed|directed/i],
  ['Facts',/facts?|background|dated|signed|received|delivered|parties|incident|payment/i]
]
function extracts(rows,short){
  const points=[]
  for(const r of rows){
    const counts=new Map()
    for(const line of r.quote.matchAll(/[^\n.!?।]+[.!?।]?/gu)){
      const text=line[0].trim()
      if(text.length<5)continue
      const section=headings.find(([,pattern])=>pattern.test(text))?.[0]
      if(!section||(counts.get(section)||0)>=(short?1:3))continue
      counts.set(section,(counts.get(section)||0)+1)
      const snippet=text.slice(0,500)
      points.push({section,text:snippet,refs:[{...r,offset:r.offset+line.index+line[0].indexOf(text),quote:snippet}]})
    }
  }
  return points
}

export function mountSummary(root,c,files,commit){
  root.insertAdjacentHTML('beforeend','<div class="summary-options"><label>Document type<select id="summary-type"><option>Auto-detect</option>'+
    types.map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Length<select id="summary-size"><option>Short</option><option>Detailed</option></select></label></div>'+
    '<p>Uses all readable pages of the checked files, regardless of search filters.</p>'+
    '<div class="review-buttons"><button id="summary-local">Local extracts</button><button id="summary-review">Review for AI summary</button></div>'+
    '<div id="summary-output"></div><p id="summary-error" role="alert"></p>')
  const $=q=>root.querySelector(q)
  const output=$('#summary-output'),error=$('#summary-error')
  let job
  function reset(){
    job?.abort()
    job=null
    output.replaceChildren()
    error.textContent=''
  }
  root.onchange=e=>{if(e.target.matches('select'))reset()}
  root.ontoggle=()=>{if(!root.open)reset()}
  const run=fn=>async()=>{
    error.textContent=''
    try{await fn()}catch(e){if(e.name!=='AbortError')error.textContent=e.message||String(e)}
  }
  function display(points,coverage,local,short){
    const list=[],refs=[]
    const note=[local?'Local extracts · keyword groups for review':'Document summary · review before use',coverage]
    for(const section of sections){
      const group=points.filter(p=>p.section===section)
      if(!group.length)continue
      note.push(section)
      list.push('<h3>'+section+'</h3>')
      const visible=short?group.slice(0,1):group
      for(const point of visible){
        const links=[]
        for(const ref of point.refs){
          const k=refs.push(ref)
          links.push('<button class="flat cited-source" data-point="'+(k-1)+'">[S'+k+'] '+esc(ref.name)+' · p. '+ref.page+'</button>')
        }
        note.push(point.text+' '+point.refs.map((r,i)=>'[S'+(refs.length-point.refs.length+i+1)+']').join(' '))
        list.push('<p>'+esc(point.text)+'</p>'+links.join(''))
      }
      if(short&&group.length>1)list.push('<small>'+amount(group.length-1,'additional point')+' omitted in short mode</small>')
    }
    output.innerHTML='<p>'+esc(coverage)+'</p><p>'+(local?'Keyword extracts only. Check the grouping.':'Check each interpretation against its source.')+'</p>'+
      (list.length?list.join(''):'<p>No supported points found in the readable text.</p>')+
      (refs.length&&!c.archived?'<button id="summary-save">Save private note</button>':'')
    for(const link of root.querySelectorAll('[data-point]'))link.onclick=run(()=>readSource(c,refs[Number(link.dataset.point)]))
    const save=$('#summary-save')
    if(save)save.onclick=run(async()=>{
      const text=note.join('\n\n')
      if(text.length>20000)throw Error('Use a short summary or fewer files to stay under the note limit.')
      save.disabled=true
      const citations=refs.map(({source,page,offset,quote})=>({source,page,offset,quote}))
      try{await commit({...c,notes:[{id:crypto.randomUUID(),section:'Private notes',text,citations},...c.notes]})}
      finally{save.disabled=false}
    })
  }
  async function prepare(local){
    reset()
    const selected=files()
    if(!selected.length)throw Error('Choose one or more files.')
    job=new AbortController()
    const signal=job.signal
    const short=$('#summary-size').value==='Short',type=$('#summary-type').value
    const rows=[],checked=[]
    let length=0
    for(const d of selected){
      signal.throwIfAborted()
      output.textContent='Reading '+d.name+'…'
      let pages
      try{pages=await layout(c,d)}catch{checked.push(d.name+' (unreadable)');continue}
      signal.throwIfAborted()
      const kind=type==='Auto-detect'?classify(d,pages[0]?.text||''):type
      checked.push(d.name+' ('+kind+', '+pages.filter(r=>r.text.trim()).length+'/'+pages.length+' readable pages)')
      for(const [k,{text}] of pages.entries()){
        length+=text.length
        if(length>2000000)throw Error('Choose fewer files. The combined limit is two million characters.')
        for(let start=0;start<text.length;start+=8000){
          const quote=text.slice(start,start+8000)
          if(quote.trim())rows.push({kind,name:d.name,source:d.id,page:String(k+1),part:1+start/8000,offset:start,quote})
        }
      }
    }
    signal.throwIfAborted()
    let coverage=checked.join(' · ')
    if(!rows.length){output.textContent=coverage+' · No readable text found.';return}
    if(local)return display(extracts(rows,short),coverage,true,short)
    const groups=batches(rows)
    const task=(short?'Short summary, one concise point per applicable section.':'Detailed summary, including every material issue and the reasons given.')+
      ' Respect document type. For judgments and orders identify disposition and reasoning. For FIRs and charge sheets distinguish allegations from findings. For contracts extract terms, duties and dates. Flag inconsistent accounts and list missing records as questions. Avoid legal advice.'
    if(groups.length>1)coverage+=' · '+amount(groups.length,'independent batch')+'. Comparisons are limited to each batch.'
    output.innerHTML='<p>'+esc(coverage)+'</p><p>'+amount(groups.length,'AI request')+' · Review all text before sending. Use fictional data only.</p>'+
      '<div class="review-preview"></div><div class="review-buttons"><button id="summary-send" class="primary">Send to AI</button><button id="summary-cancel">Cancel</button></div><p role="status"></p>'
    $('.review-preview').textContent=task+'\n\n'+groups.map(({sources},k)=>'Request '+(k+1)+'\n'+sources.map(r=>'[S'+r.id+'] '+r.kind+' · '+r.label+'\n'+r.text).join('\n\n')).join('\n\n')
    $('#summary-cancel').onclick=reset
    $('#summary-send').onclick=run(async()=>{
      const button=$('#summary-send')
      button.disabled=true
      $('#summary-cancel').textContent='Stop'
      const points=[]
      try{
        for(const [k,group] of groups.entries()){
          signal.throwIfAborted()
          output.querySelector('[role=status]').textContent='Checking '+(k+1)+' of '+groups.length+'…'
          const result=await agentStep('digest',task,JSON.stringify({skill:'Case summary',sources:group.sources}),signal,c)
          signal.throwIfAborted()
          points.push(...verify(result,group.rows))
        }
        display(points,coverage,false,short)
      }catch(e){
        if(signal.aborted)return
        output.querySelector('[role=status]').textContent='Summary stopped. Review the text before retrying.'
        throw e
      }finally{button.disabled=false}
    })
  }
  $('#summary-local').onclick=run(()=>prepare(true))
  $('#summary-review').onclick=run(()=>prepare(false))
  return reset
}
