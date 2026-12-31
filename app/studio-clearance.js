import {adverseReference,eligibleResearch} from './answer-review.js'
import {esc} from './desk-text.js'

const compact=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim()

export function preflight(c,data,required=''){
  const text=data.text,blocks=[],warnings=[]
  if(!text.trim())blocks.push('Write the document before approval.')
  if(/_{3,}|\b(TODO|TBD|FIXME)\b|\{\{[^}]+\}\}|\[(?:name|date|insert|address|court|recipient|amount|client|case number)\b[^\]]*\]/i.test(text))blocks.push('Resolve possible placeholders.')
  for(const [,d,m,y] of text.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)){
    const date=new Date(Date.UTC(+y,+m-1,+d))
    if(date.getUTCDate()!==+d||date.getUTCMonth()!==m-1){blocks.push('Check dates using day/month/year.');break}
  }
  if(data.reviews?.length)blocks.push('Resolve open comments and suggested edits.')
  if(adverseReference(c,text))blocks.push('Review the reference marked reversed or overruled in this case.')
  const lines=new Set(text.split('\n').map(s=>compact(s.replace(/^[\d. )-]+/,'').replace(/:$/,''))))
  const absent=required.split(',').map(s=>s.trim()).filter(s=>s&&!lines.has(compact(s)))
  if(absent.length)blocks.push('Missing required headings · '+absent.join(', '))
  for(const [key,label] of [['client','client name'],['number','case number']]){
    if(c[key]&&!compact(text).includes(compact(c[key])))warnings.push('Verify the '+label+' against '+c[key]+'.')
  }
  const research=eligibleResearch(c)
  const evidence=[...research.flatMap(r=>[r.title,r.source,r.text]),...c.notes.filter(n=>n.section!=='Private notes').map(n=>n.text)]
    .filter(Boolean).map(compact)
  const unmatched=re=>[...new Set([...text.matchAll(re)].map(m=>m[1]||m[0]).filter(s=>!evidence.some(t=>t.includes(compact(s)))))].slice(0,5)
  const quotes=unmatched(/[“"]([^”"\n]{8,400})[”"]/gu)
  const cites=unmatched(/\b(?:AIR\s+\d{4}\s+\w+\s+\d+|\d{4}\)?\s+\d+\s+SCC\s+\d+|\d{4}\s+INSC\s+\d+)\b/gi)
  if(quotes.length)warnings.push('Check quotations against originals · '+quotes.join(' / '))
  if(cites.length)warnings.push('Check citations against originals · '+cites.join(' / '))
  const sums=[...new Set(text.match(/(?:₹|INR\s*|USD\s*|\$)\s*[\d,.]+/gi)||[])]
  if(sums.length)warnings.push('Confirm monetary values · '+sums.slice(0,10).join(' / '))
  return {blocks,warnings}
}

export function displayChecks({blocks,warnings}){
  return (blocks.length?'<p class="approval-block">Blocks approval · '+esc(blocks.join(' '))+'</p>':'')+
    (warnings.length?'<p>Verify · '+esc(warnings.join(' '))+'</p>':'')
}

// A named local attestation, not identity verification or an electronic signature.
// Stable key ordering matters when the native vault serializes structured nodes.
export async function versionKey(data){
  const json=JSON.stringify(data,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json))
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}

export function mountClearance(root,c,record,read,persist,error){
  const $=s=>root.querySelector(s)
  const latest=record.events[0]
  root.innerHTML=`<div class="studio-form">
    <strong id="approval-state">Checking version…</strong>
    <p>Local review log. Names are self-reported. Changes to the draft or its layout require a new review.</p>
    <label>Reviewer<input id="approval-name" maxlength="90" value="${esc(latest?.reviewer)}"></label>
    <label>Required headings, comma separated<input id="approval-sections" maxlength="350" value="${esc(latest?.required)}"></label>
    <div id="approval-checks"></div>
    <label>Review note<textarea id="approval-note" rows="3" maxlength="2000"></textarea></label>
    <button id="approval-send">${latest?'Resubmit':'Assign for review'}</button>
    <button id="approval-request">Request changes</button>
    <label><input type="checkbox" id="approval-confirm"> I reviewed this version and checked the warnings</label>
    <button id="approval-pass">Record approval</button>
    <div id="approval-log"></div>
    <details><summary>Export history</summary>${(record.exports||[]).map(e=>`<p>${esc(e.format)} · ${esc(new Date(e.at).toLocaleString())} · ${esc(e.key.slice(0,10))} · ${e.tracked?'Tracked':'Clean'}${e.remove?' · Highlights omitted':''}</p>`).join('')||'No recorded copies.'}</details></div>`
  let sequence=0
  const current=()=>({...read(),required:$('#approval-sections').value.trim()})
  const name=()=>$('#approval-name').value.trim()
  const update=async()=>{
    const id=++sequence
    const data=current(),{blocks,warnings}=preflight(c,data,data.required)
    $('#approval-checks').innerHTML=displayChecks({blocks,warnings})
    const key=await versionKey(data)
    if(sequence!==id||!root.isConnected)return
    const same=latest?.key===key
    const submitted=same&&latest.status==='Submitted'&&name()===latest.reviewer
    $('#approval-state').textContent=(same?latest.status:latest?'Changed since review':'Unsubmitted')+' · '+key.slice(0,10)
    $('#approval-send').disabled=!name()||submitted
    $('#approval-request').disabled=!submitted
    $('#approval-pass').disabled=!submitted||!!blocks.length||!$('#approval-confirm').checked
    $('#approval-log').innerHTML=record.events.map(e=>`<p><b>${esc(e.status)} · ${esc(e.reviewer)}</b><br>${esc(new Date(e.at).toLocaleString())} · ${esc(e.key.slice(0,10))}<br>${esc(e.note)}</p>`).join('')
  }
  const refresh=()=>{$('#approval-confirm').checked=false;update().catch(error)}
  root.refresh=refresh
  $('#approval-name').oninput=$('#approval-sections').oninput=refresh
  $('#approval-confirm').onchange=()=>update().catch(error)
  for(const [action,status] of [['send','Submitted'],['request','Changes requested'],['pass','Approved']]){
    $('#approval-'+action).onclick=async()=>{
      root.inert=true
      try{
        const data=current(),key=await versionKey(data),reviewer=name(),note=$('#approval-note').value.trim()
        if(!reviewer||JSON.stringify(data)!==JSON.stringify(current()))throw Error('The draft changed. Review it again.')
        if(action!=='send'&&(latest?.status!=='Submitted'||latest.key!==key||latest.reviewer!==reviewer))throw Error('Submit this version first.')
        if(action==='pass'&&(!$('#approval-confirm').checked||preflight(c,data,data.required).blocks.length))throw Error('Resolve all blockers and confirm review.')
        if(action==='request'&&!note)throw Error('Describe the changes to request.')
        const event={status,key,reviewer,note,required:data.required,at:Date.now()}
        record.events.unshift(event)
        try{await persist()}catch(e){record.events.shift();throw e}
        record.events.length=Math.min(50,record.events.length)
        if(root.isConnected)mountClearance(root,c,record,read,persist,error)
      }catch(e){error(e)}finally{root.inert=false}
    }
  }
  refresh()
}
