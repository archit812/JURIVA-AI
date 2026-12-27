import {esc} from './desk-text.js'
import {practiceFiles,savePracticeFiles} from './store.js'
import {field,select} from './matter-forms.js'
import {native} from './native.js'
import {exportDraft} from './agent-core.js'

const headings={jurisdiction:'Jurisdiction',facts:'Statement of facts',issues:'Issues presented',summary:'Summary of submissions',arguments:'Arguments',authorities:'Authorities',relief:'Relief sought'}
const clock=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
const words=s=>s.trim()?s.trim().split(/\s+/).length:0
const short=s=>s.length>160?s.slice(0,159)+'…':s
const memorial=item=>[item.side,...Object.entries(headings).map(([k,name])=>name+'\n'+(item[k]||'—'))].join('\n\n')
function questions(file){
  const list=file.bench.split('\n').map(s=>s.trim()).filter(Boolean)
  const issues=file.issues.split('\n').map(s=>s.trim()).filter(Boolean)
  const authority=file.authorities.split('\n').find(s=>s.trim())
  return [...list,
    ...issues.flatMap(issue=>[
      'On “'+short(issue)+'”, which fact matters most and where is it in the record?',
      'What is the strongest argument against your position on “'+short(issue)+'”?'
    ]),
    'What gives this bench jurisdiction?',
    authority?'Which passage of “'+short(authority)+'” supports you? How could it be distinguished?':'Which authority supports your main proposition?',
    file.relief?'If we decline “'+short(file.relief)+'”, what narrower relief do you seek?':'What specific order do you seek?']
}
function feedback(round){
  const diff=round.elapsed-round.limit
  const notes=[diff>0?clock(diff)+' over time. Shorten the opening or reserve less for rebuttal.':
    diff===0?'Finished at the time limit.':clock(-diff)+' remaining. '+(diff< -60?'Rehearse the strongest objection before closing.':'Keep that margin for questions.')]
  const answered=round.responses.filter(r=>r.text.trim())
  notes.push(answered.length+' of '+round.responses.length+' questions have written responses.')
  if(answered.length&&answered.some(r=>!/\b(?:p\.|para|page|exhibit|section|article)\s*\d|`\s*\d/i.test(r.text)))
    notes.push('Some written answers lack a clear numeric reference. Practise giving a page or paragraph.')
  if(!round.relief)notes.push('Close by stating the exact order you want.')
  if(!round.answer)notes.push('Try answering each question directly before explaining why.')
  if(!round.record)notes.push('Mark the record pages you need before the next round.')
  return notes.join(' ')
}

export async function mountMoot(root,modal,notify){
  root.innerHTML='<h1>Moot court</h1><p>Opening practice files…</p>'
  let shelf=await practiceFiles(),active=shelf.items[0],busy=false,timer
  if(!root.isConnected)return
  const $=s=>root.querySelector(s)
  root.dispose=()=>clearInterval(timer)
  async function persist(file,remove=false){
    if(busy)return
    busy=true
    try{
      const rest=shelf.items.filter(r=>r.id!==file.id)
      shelf=await savePracticeFiles({...shelf,items:remove?rest:[file,...rest]})
      active=shelf.items[0]
      return true
    }finally{busy=false}
  }
  const run=fn=>async e=>{
    e?.preventDefault()
    if(busy)return
    try{await fn()}catch(error){notify(error.message)}
  }
  function render(){
    if(!root.isConnected)return
    root.dispose()
    root.innerHTML=`<h1>Moot court</h1><p>Separate practice files · No client case is connected. Save before leaving. Practice files are outside case backups.</p>
      <div class="moot-grid"><div class="moot-list">
        <button class="primary" id="new-practice">New practice file</button>
        ${shelf.items.map((f,i)=>`<button data-moot="${i}" aria-pressed="${f.id===active?.id}">${esc(f.title)}<span>${f.rounds.length} rounds</span></button>`).join('')}
      </div><section></section></div>`
    const panel=$('section')
    let dirty=false
    const leave=()=>!dirty||confirm('Discard unsaved changes to the current practice file?')
    $('#new-practice').onclick=()=>{if(!busy&&leave()){active=null;render()}}
    for(const button of root.querySelectorAll('[data-moot]'))button.onclick=()=>{
      if(!busy&&leave()){active=shelf.items[Number(button.dataset.moot)];render()}
    }
    const f=active||{}
    panel.innerHTML=`<form>
      <div class="row"><h2>Memorial</h2><button type="submit" class="primary">Save practice file</button></div>
      <div class="pair">${field('title','Practice file',f.title,'text','required')+select('side','Side',f.side,['Applicant','Respondent','Appellant','Other'])}</div>
      <div class="moot-fields">${Object.entries(headings).map(([k,label])=>field(k,label,f[k],'textarea')).join('')}</div>
      ${field('bench','Additional bench questions · one per line',f.bench,'textarea')}
      <div class="row"><p id="practice-status"></p><button type="button" id="export-memorial">Export memorial</button></div>
      <div class="row"><h2>Oral round</h2><label>Minutes<input name="minutes" type="number" min="1" max="60" required value="${esc(f.minutes||5)}"></label>
      <button type="button" id="start-round">Save & start round</button></div>
      <p>Local simulation using the issues and questions above. No audio recording. Feedback uses timing, written responses and your checklist.</p>
      ${active?'<button type="button" id="remove-practice" class="flat danger">Delete practice file</button>':''}
    </form>${(f.rounds||[]).map(r=>`<details class="moot-log"><summary>${esc(new Date(r.at).toLocaleString())} · ${clock(r.elapsed)} / ${clock(r.limit)}</summary>
      <h3>Performance feedback</h3><p>${esc(feedback(r))}</p>${r.responses.map(x=>`<h4>${esc(x.question)}</h4><p>${esc(x.text||'No written response')}</p>`).join('')}</details>`).join('')}`
    const form=$('form')
    const read=()=>{
      const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
      if(!data.title)throw Error('Name this practice file first.')
      return {id:f.id||crypto.randomUUID(),rounds:f.rounds||[],...data}
    }
    form.oninput=()=>{
      dirty=true
      $('#practice-status').textContent='Unsaved changes'
    }
    form.onsubmit=run(async()=>{
      if(await persist(read())){render();notify('Practice file saved')}
    })
    $('#export-memorial').onclick=run(async()=>{
      const file=read()
      if(!Object.keys(headings).some(k=>file[k]))throw Error('Add memorial content first.')
      if(native)await exportDraft(file.title.slice(0,180),memorial(file),true)
      else{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([file.title+'\n\n'+memorial(file)],{type:'text/plain'}))
        a.download='Memorial.txt'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),1000)
      }
    })
    $('#start-round').onclick=run(async()=>{
      if(!form.reportValidity())return
      const file=read()
      if(!file.issues&&!file.bench)throw Error('Enter an issue or a practice question first.')
      if(await persist(file)&&root.isConnected)round()
    })
    if(active)$('#remove-practice').onclick=()=>modal('Delete practice file?',`<p>Delete ${esc(f.title)} and its saved rounds?</p>`,'Delete',async()=>{
      if(await persist(f,true)){document.querySelector('dialog[open]')?.close();render()}
    })
  }
  function round(){
    const file=active,bench=questions(file)
    const limit=Number(file.minutes)*60
    const responses=[]
    let index=0,started=performance.now(),used=0,paused=false
    const elapsed=()=>Math.floor((used+(paused?0:performance.now()-started))/1000)
    root.innerHTML=`<h1>${esc(file.title)}</h1><p>${esc(file.side)} · Simulated bench</p>
      <div class="moot-round"><div class="row"><output></output><button id="pause">Pause</button></div>
      <small></small><h2></h2><label>Written response or speaking notes<textarea id="response" maxlength="5000" rows="5"></textarea></label>
      <div class="row"><button id="prev">Previous</button><button id="next">Next question</button></div>
      <details><summary>Consult memorial</summary><div>${esc(memorial(file))}</div></details>
      <fieldset><legend>Self-review</legend>
      <label><input type="checkbox" id="answer"> Answered directly</label>
      <label><input type="checkbox" id="record"> Cited the record</label>
      <label><input type="checkbox" id="relief"> Stated the relief</label></fieldset>
      <button class="primary" id="finish">Finish & save round</button></div>`
    const tick=()=>{
      if(!root.isConnected){root.dispose();return}
      const left=limit-elapsed()
      $('output').textContent=(left<0?'Over time +':'')+clock(Math.abs(left))
    }
    function show(){
      if(!responses[index])responses[index]={question:bench[index],text:''}
      $('small').textContent='Question '+(index+1)+' of '+bench.length
      $('h2').textContent=bench[index]
      $('#response').value=responses[index].text
      $('#prev').disabled=index===0
      $('#next').disabled=index===bench.length-1
    }
    $('#response').oninput=()=>{responses[index].text=$('#response').value}
    $('#next').onclick=()=>{index++;show()}
    $('#prev').onclick=()=>{index--;show()}
    $('#pause').onclick=()=>{
      if(paused)started=performance.now()
      else used+=performance.now()-started
      paused=!paused
      $('#pause').textContent=paused?'Resume':'Pause'
      tick()
    }
    $('#finish').onclick=run(async()=>{
      if(!paused)$('#pause').click()
      const result={limit,elapsed:elapsed(),responses:responses.map(r=>({...r})),at:Date.now(),record:$('#record').checked,answer:$('#answer').checked,relief:$('#relief').checked}
      if(await persist({...file,rounds:[result,...file.rounds]})&&root.isConnected){
        render()
        $('.moot-log').open=true
        $('.moot-log').scrollIntoView({block:'center'})
      }
    })
    tick()
    show()
    timer=setInterval(tick,250)
    $('output').scrollIntoView({block:'center'})
  }
  render()
}
