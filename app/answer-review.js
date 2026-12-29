import {esc} from './desk-text.js'

// A lawyer's saved assessment refers to the earlier decision, not the later opinion.
export function adverseKeys(c){
  return new Set((c.research||[]).map(r=>r.evidence)
    .filter(e=>e?.prior&&['Overruled','Reversed'].includes(e.treatment)).map(e=>e.prior))
}
export const flagged=(keys,row)=>keys.has(row?.courtKey)||keys.has(row?.evidence?.key)
export function eligibleResearch(c){
  const keys=adverseKeys(c)
  return (c.research||[]).filter(r=>!flagged(keys,r))
}
export function adverseReference(c,text){
  const keys=adverseKeys(c)
  if(!keys.size)return false
  const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const body=normalize(text)
  return c.research.some(r=>flagged(keys,r)&&[r.title,r.source].some(v=>{
    const term=normalize(String(v||''))
    return term.length>=6&&body.includes(term)
  }))
}

// Store only the labels and positions of matching quotes, never a copy of the context.
// Revalidate on display because the source can change after the conversation.
const lines=text=>text.split(/\n+/).map(x=>x.trim()).filter(Boolean)
function match(line,sources){
  const ref=line.match(/\[(Notes|Case details|Research|Case file)\]\s*["“]([^"”\n]{12,500})["”]/)
  if(!ref)return
  const [,label,quote]=ref
  const source=sources.find(([name])=>name===label)?.[1]
  if(!source?.includes(quote))return
  return {label,quote,source}
}
export function reviewAnswer(answer,sources,elapsed){
  const cited=[]
  lines(answer).forEach((line,i)=>{if(match(line,sources))cited.push(i)})
  return {labels:sources.map(([label])=>label),elapsed:Math.round(elapsed),cited}
}
export function renderAnswer(c,m,sources){
  if(!m.model&&!m.review)return '<div class="copy">'+esc(m.answer)+'</div>'
  const review=Array.isArray(m.review?.labels)&&Array.isArray(m.review.cited)&&Number.isFinite(m.review.elapsed)?m.review:null
  const scope=review?`${esc(review.labels.join(', ')||'Question only')} · ${(review.elapsed/1000).toFixed(1)} s`:'Earlier response · sources unavailable'
  const points=lines(m.answer).map((line,index)=>{
    const found=review?.cited.includes(index)&&match(line,sources)
    let note='<small>Unsourced · verify before use</small>'
    if(found){
      const {source,label,quote}=found
      const start=source.indexOf(quote)
      note=`<details><summary>${esc(label)} · Exact text match</summary>
        ${esc(source.slice(Math.max(0,start-90),start))}<mark>${esc(quote)}</mark>${esc(source.slice(start+quote.length,start+quote.length+90))}
        <em>Check the interpretation against the original.</em></details>`
    }
    return `<li><div class="copy">${esc(line)}</div>${note}</li>`
  })
  const warning=adverseReference(c,m.answer)?'<p role="alert">This response mentions a decision marked overruled or reversed. Check Research before relying on it.</p>':''
  return `<small>${scope}</small>${warning}<ol class="answer-points">${points.join('')}</ol>`
}
