import {esc,top} from './desk.js'
import {icon} from './icons.js'
import {native,invoke} from './native.js'
import {command,findMatters,outline} from './voice-commands.js'

export function mountVoice(host,cases,focused,{run,save}){
  const modeLabels={command:'Command',note:'Private note',draft:'Draft'}
  const sample=focused?'Prepare a hearing brief for this case':'Open Sharma versus Kapoor and prepare a printable brief'
  host.innerHTML=top('Voice assistant',`<a href="${focused?'#case/'+esc(focused.id):'#cases'}">${focused?'Back to case':'Case folders'}</a>`)+`
    <div class="voice-page">
      <h1>${focused?esc(focused.title):'What would you like to do?'}</h1>
      <div class="voice-modes" role="group" aria-label="Input mode">${Object.entries(modeLabels).map(([key,label])=>`<button data-mode="${key}" aria-pressed="${key==='command'}">${label}</button>`).join('')}</div>
      <div class="voice-input">
        <textarea rows="4" aria-label="Transcript" maxlength="4000" placeholder="${esc(sample)}" autocomplete="off"></textarea>
        <div class="voice-bar">
          ${native?`<select aria-label="Speech language"><option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option><option value="en-GB">English (UK)</option><option value="en-US">English (US)</option></select>
          <button data-listen>${icon('mic')}Start listening</button><button data-discard hidden>Discard audio</button>`:''}
          <button data-review class="primary">Review command</button>
        </div>
      </div>
      <p class="voice-hint">${native?'On-device dictation · Up to 45 seconds. Audio isn’t saved. Language availability depends on this Mac.':'Type a command here. On-device dictation is available in the Mac app.'}</p>
      <div role="status" class="voice-status"></div>
      <section class="voice-result"></section>
      <div class="voice-examples"><h2>Try a command</h2></div>
    </div>`
  const $=s=>host.querySelector(s)
  const input=$('textarea'),listen=$('[data-listen]'),discard=$('[data-discard]'),review=$('[data-review]')
  const status=$('.voice-status'),result=$('.voice-result'),examples=$('.voice-examples')
  const modes=[...host.querySelectorAll('[data-mode]')]
  let mode='command',active,disposed=false
  const clear=()=>{result.replaceChildren();status.textContent=''}
  const modeText=()=>mode==='command'?'Review command':mode==='note'?'Review note':'Review draft'
  function changeMode(next){
    if(active||next===mode)return
    mode=next
    clear()
    for(const btn of modes)btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode))
    input.placeholder=mode==='command'?sample:mode==='note'?'Dictate a private note…':'Dictate a document…'
    input.maxLength=mode==='command'?4000:mode==='note'?20000:100000
    examples.hidden=mode!=='command'
    review.textContent=modeText()
    input.focus()
  }
  modes.forEach(btn=>btn.onclick=()=>changeMode(btn.dataset.mode))
  input.oninput=clear
  const shortcuts=focused?['Summarise the last hearing','Next hearing','Prepare tomorrow’s arguments','Prepare a printable brief']:['Open court diary','Find Sharma','Prepare a brief for Sharma versus Kapoor']
  for(const text of shortcuts){
    const btn=document.createElement('button')
    btn.textContent=text
    btn.onclick=()=>{if(!active){clear();input.value=text;input.focus()}}
    examples.append(btn)
  }
  function show(c,plan){
    clear()
    const target=`<a href="#case/${esc(c.id)}">${esc(c.title)} →</a><p>${esc([c.number,c.court,c.client].filter(Boolean).join(' · '))}</p>`
    if(plan.kind==='open'){
      result.innerHTML=`<h2>Open case</h2>${target}`
      return
    }
    const note=plan.kind==='note',dictated=note||plan.kind==='draft'
    const draft=dictated?{title:'',text:input.value.trim()}:outline(c,plan)
    result.innerHTML=`<h2>${note?'Review private note':'Review draft'}</h2>${target}
      ${dictated?'':'<p>Compiled from saved case entries. Verify the dates, facts and arguments before use.</p>'}
      <form>${note?'':`<label>Draft title<input name="title" maxlength="180" required value="${esc(draft.title)}"></label>`}
        <label>${note?'Private note':'Draft text'}<textarea name="text" rows="10" required maxlength="${note?20000:100000}">${esc(draft.text)}</textarea></label>
        <div class="voice-bar"><span>${note?'Excluded from hearing briefs.':'Open Drafts after saving to edit, print or export.'}</span>
        <button class="primary">${note?'Save private note':'Save draft'}</button></div>
      </form>`
    const form=$('.voice-result form')
    form.onsubmit=e=>{
      e.preventDefault()
      const text=form.elements.text.value.trim(),title=form.elements.namedItem('title')?.value.trim()
      if(!text||(!note&&!title)){status.textContent='Check the title and text.';return}
      if(!host.isConnected||!form.isConnected||active)return
      run(async()=>{
        const entry=note?{id:crypto.randomUUID(),section:'Private notes',text}:{id:crypto.randomUUID(),title,text}
        await save(c,note?'notes':'drafts',entry)
      })
    }
  }
  function planAction(){
    clear()
    try{
      if(!input.value.trim())throw Error('Speak or type some text first.')
      if(input.value.length>input.maxLength)throw Error('Shorten the text for this mode.')
      const plan=mode==='command'?command(input.value):{kind:mode}
      if(plan.route){
        const names={cases:'Case folders',diary:'Court diary',tasks:'My tasks',contacts:'Contacts',billing:'Billing',assistant:'General chat'}
        result.innerHTML=`<a href="#${plan.route}">Open ${names[plan.route]} →</a>`
        return
      }
      const matches=findMatters(cases,plan,focused)
      if(!matches.length)throw Error('No matching active case. Check the name or number. For an excluded case, open its folder first.')
      if(matches.length===1&&(plan.query||matches[0]===focused))return show(matches[0],plan)
      result.innerHTML='<h2>Choose a case</h2><p>Check the case number and court before continuing.</p>'
      for(const c of matches){
        const btn=document.createElement('button')
        btn.className='voice-choice'
        btn.textContent=[c.title,c.number,c.court,c.client].filter(Boolean).join(' · ')
        btn.onclick=()=>show(c,plan)
        result.append(btn)
      }
    }catch(e){status.textContent=e.message}
  }
  review.onclick=planAction
  function controls(phase){
    input.readOnly=review.disabled=!!phase
    for(const btn of modes)btn.disabled=!!phase
    examples.hidden=!!phase||mode!=='command'
    $('select').disabled=!!phase
    discard.hidden=!phase
    listen.disabled=!!phase&&phase!=='listening'
    listen.dataset.live=String(phase==='listening')
    listen.innerHTML=icon('mic')+(phase==='listening'?'Stop listening':phase?'Please wait…':'Start listening')
  }
  const request=(s,op)=>invoke('voice_capture',{id:s.id,language:s.language,op})
  function cancel(){
    const s=active
    if(!s)return
    active=null
    clearTimeout(s.timer)
    input.value=s.prefix
    controls(null)
    status.textContent='Dictation cancelled.'
    request(s,'cancel').catch(()=>{})
  }
  async function step(s,op){
    try{
      const r=await request(s,op)
      if(disposed||active!==s){
        if(op==='start')request(s,'cancel').catch(()=>{})
        return
      }
      input.value=[s.prefix,r.text].filter(Boolean).join(' ')
      if(r.phase==='done'||r.phase==='error'){
        active=null
        controls(null)
        if(r.phase==='error')status.textContent=r.message
        else if(!r.text)status.textContent='No speech detected. Try again.'
        else planAction()
        return
      }
      const phase=s.stop?'finishing':r.phase
      controls(phase)
      status.textContent=phase==='permission'?'Waiting for Mac permissions…':phase==='listening'?'Listening…':'Finishing dictation…'
      s.timer=setTimeout(()=>step(s,s.stop&&r.phase==='listening'?'finish':'poll'),180)
    }catch(e){
      if(active!==s)return
      cancel()
      status.textContent=e.message
    }
  }
  if(native){
    discard.onclick=cancel
    listen.onclick=()=>{
      if(active){active.stop=true;controls('finishing');return}
      clear()
      active={id:crypto.randomUUID(),language:$('select').value,prefix:input.value.trimEnd()}
      controls('permission')
      step(active,'start')
    }
  }
  const visibility=()=>{if(document.hidden)cancel()}
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('pagehide',cancel)
  host.dispose=()=>{
    disposed=true
    cancel()
    document.removeEventListener('visibilitychange',visibility)
    window.removeEventListener('pagehide',cancel)
  }
}
