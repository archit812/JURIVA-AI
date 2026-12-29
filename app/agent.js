import {adverseReference} from './answer-review.js'
import {skills,sources,readFile,numbered,offline,execute,exportDraft} from './agent-core.js'
import {chatStatus,agentStep} from './native.js'
import {icon as i} from './icons.js'
import {workingCopy,personal} from './recovery.js'
import {esc} from './desk.js'

const buffers=new Map()
export function mountAgent(root,c,initial,save,notify){
  const $=s=>root.querySelector(s)
  const all=s=>[...root.querySelectorAll(s)]
  const buffer=buffers.get(c.id)||{task:initial||'',skill:0}
  if(initial && buffer.chatInput!==initial){buffer.task=initial;buffer.chatInput=initial}
  buffers.set(c.id,buffer)
  let config={},busy=false,job
  root.innerHTML=`
    <div class="desk-top"><a class="path" href="#case/${c.id}">${i('arrow-left')}<span>${esc(c.title)}</span></a>
      <div class="draft-actions"><a class="btn" href="#case/${c.id}/documents">${i('files')} Documents</a><a class="btn" href="#case/${c.id}/drafts">${i('pen')} Drafts</a></div></div>
    <div class="agent-body">
      <div class="row agent-heading"><h1>${i('spark')} Case Agent</h1><div id="provider"></div></div>
      <div class="agent-columns">
        <div class="agent-panel">
          <h2>What do you need?</h2>
          <textarea id="task" rows="4" aria-label="Task" maxlength="2000" placeholder="Prepare a hearing brief. Flag gaps and include references to the evidence.">${esc(buffer.task)}</textarea>
          <div class="skill-grid">${skills.map(([name,glyph],k)=>`<button data-skill="${k}">${i(glyph)}${name}</button>`).join('')}</div>
          <div class="row source-top"><h2>Case material</h2><button class="flat" id="pick">Select notes</button></div>
          <div class="source-list"></div>
          <p class="agent-hint">Private notes, chats and invoices are excluded. Open a file to choose its text.</p>
          <button id="use-copy" hidden>${i('plus')} Include current draft</button>
          <div class="agent-actions">
            <button id="local" title="Copy records into a template without AI">Build template</button>
            <button class="primary" id="generate">${i('spark')} Review AI task</button>
          </div>
          <p class="agent-hint" id="offline-note"></p>
          <div id="agent-error" role="alert"></div>
        </div>
        <section class="agent-panel agent-output">
          <div class="row"><h2>Working draft</h2><span id="origin"></span></div>
          <div id="progress" role="status"></div>
          <div id="placeholder"><span>${i('doc-text')}</span><h3>Review before saving</h3>
            <p>Choose a skill and case material. Your editable draft, supporting excerpts and questions will appear here.</p></div>
          <div id="product" hidden>
            <label>Title<input id="doc-title" maxlength="180"></label>
            <label>Draft<textarea id="doc-body" maxlength="100000" rows="15"></textarea></label>
            <div class="agent-actions"><button id="pdf">${i('download')} Export PDF</button>
            <button id="save" class="primary">${i('check')} Save as new draft</button></div>
            <div id="evidence"></div>
          </div>
        </section>
      </div>
    </div>`
  const error=e=>{if(root.isConnected)$('#agent-error').textContent=e?.message||String(e||'')}
  const attempt=fn=>async()=>{
    if(busy)return
    error('')
    try{await fn()}catch(e){error(e)}
  }
  const rows=sources(c)
  const list=$('.source-list')
  function add(record){
    const el=document.createElement('div')
    const k=rows.indexOf(record)
    el.className='agent-source'
    if(record.file){
      const canRead=/\.txt$/i.test(record.label)||config.mac&&/\.(pdf|docx|jpe?g|png)$/i.test(record.label)
      el.innerHTML=`<button class="flat" ${canRead?'':'disabled'}>${i('doc')}${esc(record.label)}<em>${canRead?'Read locally':'Open on Mac'}</em></button>`
      const button=el.querySelector('button')
      button.onclick=attempt(async()=>{
        button.disabled=true
        try{
          const {records,skipped}=await readFile(c,record.file)
          el.textContent=records.length+(records.length===1?' section loaded':' sections loaded')+(skipped?' · '+skipped+' blank pages skipped':'')
          for(const r of records){rows.push(r);add(r)}
          list.scrollTop=list.scrollHeight
        }finally{button.disabled=false}
      })
    }else{
      el.innerHTML=`<input type="checkbox" data-row="${k}" aria-label="${esc(record.label)}">
        <details><summary>${esc(record.label)}</summary><div>${esc(record.text)}</div></details>`
    }
    list.append(el)
  }
  const selectSkill=(k,fill)=>{
    buffer.skill=k
    if(fill)buffer.task=$('#task').value=skills[k][2]
    all('[data-skill]').forEach((el,n)=>el.setAttribute('aria-pressed',String(n===k)))
    $('#offline-note').textContent='Template · '+skills[k][0]+' · Copies selected records locally. Custom instructions require AI.'
  }
  all('[data-skill]').forEach((b,n)=>b.onclick=()=>selectSkill(n,true))
  selectSkill(buffer.skill,false)
  $('#task').oninput=e=>buffer.task=e.target.value
  $('#pick').onclick=()=>{
    const notes=all('[data-row]').filter(b=>b.dataset.row==='0'||rows[b.dataset.row].note)
    const on=notes.some(b=>!b.checked)
    notes.forEach(b=>b.checked=on)
    $('#pick').textContent=on?'Clear notes':'Select notes'
  }
  function provider(){
    $('#provider').textContent=config.enabled?'Juriva AI · '+(config.model==='openai/gpt-6.3-astra'?'Astra 6.3':config.model):'AI unavailable · Local templates available'
    $('#generate').disabled=!config.enabled
    $('#generate').title=config.enabled?'Review before sending':'Juriva AI is unavailable. Try again shortly.'
    $('#pdf').textContent=config.mac?'Export PDF':'Print / Save PDF'
  }
  $('#generate').disabled=true
  const currentConfig=c.aiDisabled?Promise.resolve({enabled:false}):chatStatus()
  currentConfig.then(status=>{
    if(!root.isConnected)return
    config=status||{}
    provider()
    rows.forEach(add)
  }).catch(()=>{provider();rows.forEach(add);error('AI status unavailable. Local templates still work.')})
  const draft=()=>({title:$('#doc-title').value.trim(),text:$('#doc-body').value.trim()})
  const edit=()=>{
    Object.assign(buffer.product,{title:$('#doc-title').value,body:$('#doc-body').value})
    if(personal()){
      buffer.recovery ??= workingCopy(c.id,notify)
      buffer.recovery.update(buffer.product.title,buffer.product.body)
    }
    $('#save').disabled=false
    $('#save').textContent='Save as new draft'
  }
  $('#doc-title').oninput=$('#doc-body').oninput=edit
  function show(product){
    buffer.product=product
    $('#placeholder').hidden=true
    $('#product').hidden=false
    $('#origin').textContent=product.origin
    $('#doc-title').value=product.title
    $('#doc-body').value=product.body
    $('#save').disabled=false
    $('#use-copy').hidden=false
    $('#evidence').innerHTML=`<h3>Review questions</h3><ul>${product.checks.map(s=>`<li>${esc(s)}</li>`).join('')||'<li>Verify all facts, references and requested relief.</li>'}</ul>
      <h3>Supporting excerpts · ${product.evidence.length}</h3>
      ${product.evidence.map(item=>`<details><summary>[S${item.id}] ${esc(item.label)}</summary><div>${esc(item.quote)}</div></details>`).join('')}
      <p class="agent-hint">Excerpts refer to the original proposal. Check the text again after editing.</p>`
  }
  if(buffer.product)show(buffer.product)
  $('#use-copy').onclick=()=>{
    const d=draft()
    if(!d.text)return error('Enter draft text first.')
    for(const box of all('[data-row]')){
      if(rows[box.dataset.row].kind==='Working draft')box.closest('.agent-source').remove()
    }
    const row={kind:'Working draft',label:d.title||'Working draft',text:d.text}
    rows.push(row)
    add(row)
    list.lastChild.querySelector('input').checked=true
    list.scrollTop=list.scrollHeight
    $('#task').focus()
  }
  const selected=()=>numbered(all('[data-row]:checked').map(el=>rows[el.dataset.row]))
  function propose(result,records,origin){
    const evidence=result.evidence.map(e=>({...e,label:records.find(r=>r.id===e.id).label}))
    const labels=[...new Set(evidence.map(e=>'[S'+e.id+'] '+e.label))]
    const body=result.body+(labels.length&&/\[S\d+\]/.test(result.body)?'\n\nSource key\n'+labels.join('\n'):'')
    if(adverseReference(c,body))throw Error('This draft mentions an authority marked overruled or reversed. Check Research first.')
    if(body.length>100000)throw Error('Draft too long. Select fewer records.')
    show({...result,body,evidence,origin})
    if(personal()){
      buffer.recovery=workingCopy(c.id,notify)
      buffer.recovery.update(result.title,body)
    }
    $('#save').textContent='Save as new draft'
    if(innerWidth<1100)$('.agent-output').scrollIntoView({block:'start'})
  }
  const replace=()=>!buffer.product||confirm('Replace the working draft? Saved drafts will stay unchanged.')
  $('#local').onclick=attempt(()=>{
    const records=selected()
    if(replace())propose(offline(skills[buffer.skill][0],records),records,'Local template')
  })
  $('#save').onclick=attempt(async()=>{
    const d=draft()
    if(!d.title||!d.text)throw Error('Enter a title and draft text.')
    await buffer.recovery?.flush()
    if(!(await save({...d,id:crypto.randomUUID(),origin:buffer.product.origin},buffer.recovery?.slot)))return
    buffers.delete(c.id)
  })
  $('#pdf').onclick=attempt(async()=>{
    const d=draft()
    if(await exportDraft(d.title,d.text,config.mac))notify('PDF saved')
  })
  const stop=()=>{
    job?.abort()
    job=null
    busy=false
    if(root.isConnected){
      root.querySelectorAll('[data-locked]').forEach(b=>{b.disabled=false;delete b.dataset.locked})
      $('#progress').textContent=''
    }
  }
  root.cancelAgent=stop
  async function run(task,approved){
    const controller=new AbortController()
    job=controller
    busy=true
    all('input:enabled,textarea:enabled,button:enabled').forEach(b=>{b.disabled=true;b.dataset.locked='1'})
    const progress=$('#progress')
    progress.innerHTML='<span>1 / 2 · Choosing sources…</span><button>Stop</button>'
    progress.querySelector('button').onclick=()=>{stop();error('Stopped. A request already sent may still incur charges.')}
    try{
      const result=await execute(task,approved,(stage,task,records)=>agentStep(stage,task,records,controller.signal,c),
        (skill,items)=>{progress.querySelector('span').textContent='2 / 2 · '+skill+' · Reading '+items.length+' sources…'},controller.signal)
      if(root.isConnected && job===controller)propose(result,approved,config.model==='openai/gpt-6.3-astra'?'Astra 6.3':config.model)
    }catch(e){if(!controller.signal.aborted)error(e)}
    finally{if(job===controller)stop()}
  }
  $('#generate').onclick=attempt(()=>{
    const task=$('#task').value.trim()
    if(!task)throw Error('Describe the task or choose a skill.')
    if(!config.enabled)throw Error('Juriva AI is unavailable.')
    const approved=selected()
    if(!replace())return
    const dialog=document.querySelector('dialog')
    dialog.className='agent-review'
    dialog.innerHTML=`<h2 id="dialog-title">Review AI task</h2>
      <p>Juriva AI · Two-step draft review. Use fictional material only.</p>
      <p>First Juriva sends your task and the source labels. The model can then read the selected text below to prepare a draft. Nothing is filed or sent to a client.</p>
      <label>Task and approved sources<textarea readonly rows="13"></textarea></label>
      <div class="agent-actions"><button id="cancel-task">Cancel</button><button class="primary" id="send-task">Send to Juriva AI</button></div>`
    dialog.querySelector('textarea').value=task+'\n\n'+approved.map(r=>'[S'+r.id+'] '+r.kind+' · '+r.label+'\n'+r.text).join('\n\n')
    dialog.querySelector('#cancel-task').onclick=()=>dialog.close()
    dialog.querySelector('#send-task').onclick=()=>{
      if(!root.isConnected||!dialog.open||busy)return
      dialog.close()
      run(task,approved)
    }
    dialog.addEventListener('close',()=>dialog.classList.remove('agent-review'),{once:true})
    dialog.showModal()
  })
}
