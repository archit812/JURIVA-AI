import {native,invoke} from './native.js'
import {esc} from './desk-text.js'
import {layout,needsReview} from './document-engine.js'
import {books,findings,clauses} from './contract-review.js'
import {languages,glossary,drift,translateRow} from './translation.js'
import {saveWord,saveWordFile} from './studio-export.js'
import {wordSource,revisedWord} from './contract-word.js'
import {overview,settingsPanel,clausePicker} from './agreement.js'
import {mountAssist} from './contract-assist.js'

const options=items=>items.map(v=>`<option>${esc(v)}</option>`).join('')
const certification='For review only. This is not a certified translation.'
const translationLabel=work=>[
  work.rows.some(r=>r.machine)?'Machine-assisted translation':'Translation',
  work.from+' → '+work.to,work.tone,'Reviewed by '+work.reviewer,certification
].join(' · ')
function sources(c){
  return [
    ...c.docs.map(doc=>({name:'File · '+doc.name,doc})),
    ...(c.drafts||[]).map(d=>({name:'Draft · '+d.title,text:d.text})),
    ...c.notes.filter(n=>n.section!=='Private notes').map(n=>({name:'Note · '+n.section+' · '+n.text.slice(0,40),text:n.text})),
    ...c.chat.filter(m=>typeof m.answer==='string').map(m=>({name:'Answer · '+m.question.slice(0,48),text:m.answer}))
  ]
}
function split(pages){
  const rows=pages.flatMap(({text},i)=>text.split(/\r\n?|\n/).filter(t=>t.trim()).map(text=>({page:i+1,text})))
  if(!rows.length)throw Error('Choose a readable case file or paste some text.')
  if(rows.length>500||rows.reduce((n,r)=>n+r.text.length,0)>90000)throw Error('Review up to 500 paragraphs or 90,000 characters at a time. Split the source into sections.')
  return rows
}
function output(work,contract,single=false){
  const root=document.createElement('div')
  const add=(parent,tag,text='')=>{
    const el=document.createElement(tag)
    el.textContent=text
    parent.append(el)
    return el
  }
  const lines=[]
  if(contract){
    for(const {text,value} of clauses(work)){
      const p=add(root,'p')
      if(value===text)p.textContent=text
      else{
        if(text)add(p,'del',text).dataset.author=work.reviewer
        add(p,'ins',value).dataset.author=work.reviewer
      }
      lines.push(value)
    }
  }else{
    lines.push(certification,'Reviewed by '+work.reviewer,work.from+' / '+work.to+' · '+work.tone+
      (work.rows.some(r=>r.machine)?' · Machine-assisted translation':''))
    lines.forEach(line=>add(root,'p',line))
    const table=single?null:add(root,'table')
    for(const row of work.rows){
      const tr=single?null:add(table,'tr')
      const pair=[[row.text,work.from],[row.target,work.to]]
      for(const [value,lang] of single?pair.slice(1):pair){
        const paragraph=add(single?root:add(tr,'td'),row.heading?'h2':'p',value)
        if(lang==='Urdu')paragraph.dir='rtl'
        lines.push(value)
      }
    }
  }
  return {root,text:lines.join('\n')}
}

export function mountWork(host,c,kind,write){
  const contract=kind==='contract',field=contract?'contractReview':'translationReview'
  const name=contract?'Contract review':'Legal translation'
  const $=selector=>host.querySelector(selector)
  let work,controller,saving=false,dirty=false,queue
  host.dispose=()=>controller?.abort()
  host.innerHTML=`<nav><a href="#tools/${esc(c.id)}">← All tools</a><a href="#case/${esc(c.id)}/documents">Documents</a><a href="#case/${esc(c.id)}/drafts">Drafts</a></nav>
    <div class="work-head"><h1>${name}</h1><span>${esc(c.title)}</span></div>
    <div id="work-body"></div><p id="work-message" role="status"></p>`
  const body=$('#work-body')
  const message=(text,warn=false)=>{
    $('#work-message').textContent=text
    $('#work-message').classList.toggle('warning',warn)
  }
  function setup(){
    const choices=sources(c)
    const saved=c[field]
    body.innerHTML=`${saved?`<div class="work-bar"><span>Saved · ${esc(saved.name)}</span><button id="work-resume">Resume review</button></div>`:''}
      <div class="work-grid"><section><h2>Source text</h2>
        <label>From this case<select id="work-source"><option value="">Paste text</option>
        ${choices.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('')}</select></label>
        <textarea id="work-paste" rows="12" placeholder="Paste text here. Each line becomes a paragraph." maxlength="90001" aria-label="Source text"></textarea>
        <label class="work-check" id="word-mode" hidden><input type="checkbox" id="word-text">Use extracted text only and discard Word formatting</label>
        <p id="source-note">The original stays unchanged. <a href="#case/${esc(c.id)}/documents">Add a file to this case</a></p>
      </section><section><h2>${contract?'Review settings':'Language settings'}</h2>
      ${contract?`<label>Playbook<select id="work-book">${options(Object.keys(books))}</select></label>
        <label>Representing<select id="work-side"></select></label>
        <label>Minimum notice in days<input id="work-days" type="number" min="1" max="3650" value="30"></label>
        <p>English and Hindi keyword checks. Verify each clause in the original.</p>
        <details><summary>Custom playbook</summary><label>Required phrases and review questions<textarea id="work-rules" rows="3" maxlength="5000" placeholder="Payment = Who approves the invoice?"></textarea></label>
        <p>Keep client details out of settings reused across your account.</p>
        <button id="rule-load">Load settings</button> <button id="rule-save">Save settings</button></details>`:
      `<div class="work-pair"><label>Language<select id="work-lang">${options(languages)}</select></label><label>Direction<select id="work-direction"><option>From English</option><option>To English</option></select></label></div>
        <label>Style<select id="work-tone"><option>Formal court drafting</option><option>Plain client language</option></select></label>
        <label>Approved glossary<textarea id="work-terms" rows="3" maxlength="3000" placeholder="One original = translation per line"></textarea></label>
        <label>Names and references to preserve<input id="work-protect" maxlength="1000" placeholder="Comma separated · checked locally"></label>
        <label class="work-check"><input type="checkbox" id="work-original">Keep original terms in brackets</label>
        <p>Review manually or choose AI in the next step. ${certification}</p>`}
      <button class="primary" id="work-start">${contract?'Check clauses':'Prepare translation'}</button>
      </section></div>`
    const readRules=contract&&settingsPanel(host,message)
    const picker=$('#work-source')
    const useWord=()=>/\.docx$/i.test(choices[picker.value]?.doc?.name||'')
    picker.onchange=()=>{
      $('#work-paste').hidden=picker.value!==''
      $('#word-mode').hidden=!useWord()
      $('#word-text').checked=false
    }
    if(contract){
      const select=$('#work-book')
      select.onchange=()=>{$('#work-side').innerHTML=options(books[select.value].slice(0,2))}
      select.onchange()
    }
    if(saved)$('#work-resume').onclick=()=>{work=structuredClone(saved);show()}
    $('#work-start').onclick=async()=>{
      body.inert=true
      try{
        const item=picker.value===''?null:choices[picker.value]
        const base={name:item?.name||'Pasted text',reviewer:''}
        if(useWord()&&!$('#word-text').checked){
          const {rows,word}=await wordSource(c,item.doc.id)
          base.rows=rows
          if(contract)base.word=word
          else base.sourceWord=word
        }else{
          const pages=item?.doc?await layout(c,item.doc):[{text:item?.text??$('#work-paste').value}]
          if(item?.doc&&pages.some(needsReview))throw Error('Check unclear or empty pages in Documents before review, or paste verified text.')
          base.rows=split(pages)
        }
        if(!host.isConnected)return
        const {rows}=base
        if(contract){
          const days=$('#work-days').valueAsNumber
          if(!Number.isInteger(days)||days<1||days>3650)throw Error('Choose a whole number of days from 1 to 3,650.')
          work={...base,rules:readRules(),book:$('#work-book').value,side:$('#work-side').selectedIndex,days,decisions:{},pending:{},history:[]}
        }else{
          const lang=$('#work-lang').value
          const [from,to]=$('#work-direction').selectedIndex?[lang,'English']:['English',lang]
          work={...base,from,to,protectedTerms:$('#work-protect').value.split(',').map(t=>t.trim()).filter(Boolean),tone:$('#work-tone').value,terms:glossary($('#work-terms').value),originals:$('#work-original').checked}
          rows.forEach(row=>{row.target='';row.checked=false})
        }
        dirty=true
        show()
      }catch(e){message(e.message,true)}
      finally{body.inert=false}
    }
  }
  function show(active){
    message('')
    if(contract){
      work.pending??={}
      work.manual??=[]
      work.assessments??={}
      queue=findings(work)
    }
    const description=contract?work.book+' · '+books[work.book][work.side]+' · '+work.days+' days':work.from+' → '+work.to+' · '+work.tone
    body.innerHTML=`<div class="work-bar"><button id="work-new">New review</button><span>${esc(work.name)} · ${esc(description)}</span><strong id="work-progress"></strong></div>
      <div id="review-content"></div>
      <div class="work-bar work-actions"><label>Reviewer<input id="work-reviewer" maxlength="80" value="${esc(work.reviewer)}" placeholder="Your name"></label>
      <button id="work-save">Save progress</button><button id="work-draft">Save as new draft</button>
      ${work.word?'<button id="work-clean">Clean Word</button>':''}
      ${contract?'':'<button id="work-target">Translated Word</button><button id="work-pdf">Bilingual PDF</button>'}
      <button class="primary" id="work-word">${contract?'Tracked Word':'Bilingual Word'}</button></div>
      ${work.sourceWord?'<p class="warning">Translated Word retains original document metadata, headers and footers. Only reviewed body paragraphs are translated. Check the entire copy before sharing.</p>':''}
      ${work.word?'<p class="warning">Both Word files retain original package data, including metadata and headers. Clean Word applies changes without revision marks. Check the entire copy before sharing.</p>':''}
      <p>${contract?'Export includes proposed changes as Word revisions. The new text draft includes your changes directly.':'Check both columns against the original. '+certification} Save progress before leaving. One saved review per tool per case.</p>`
    $('#work-new').onclick=()=>{
      if(dirty&&!confirm('Discard unsaved review changes?'))return
      dirty=false
      message('')
      setup()
    }
    $('#work-reviewer').oninput=e=>{work.reviewer=e.target.value.trim();dirty=true;message('');progress()}
    for(const action of ['save','draft','word'])$('#work-'+action).onclick=()=>finish(action)
    if(!contract){
      $('#work-target').onclick=()=>finish('target')
      $('#work-pdf').onclick=()=>finish('pdf')
    }
    if(work.word)$('#work-clean').onclick=()=>finish('clean')
    if(contract)reviewContract(active)
    else reviewTranslation()
    progress()
  }

  function progress(){
    const count=contract?queue.filter(item=>work.decisions[item.key]&&!Object.hasOwn(work.pending,item.key)).length:work.rows.filter(row=>row.checked).length
    const total=contract?queue.length:work.rows.length
    if(!contract&&$('#work-ai')&&!controller){
      const left=work.rows.filter(row=>!row.target.trim()).length
      $('#work-ai').textContent='Translate with AI · '+left
      $('#work-ai').disabled=!left||!$('#work-consent').checked
    }
    $('#work-progress').textContent=`${count} of ${total} reviewed`
    const blocked=count!==total||!work.reviewer||!!controller||saving
    if(!contract)$('#work-target').disabled=$('#work-pdf').disabled=blocked
    if(work.word)$('#work-clean').disabled=blocked
    $('#work-word').disabled=$('#work-draft').disabled=blocked
    $('#work-new').disabled=$('#work-save').disabled=!!controller||saving
  }

  async function finish(action){
    if(saving||controller||!host.isConnected)return
    if(['draft','save'].includes(action)&&c[field]&&c[field].id!==work.id&&!confirm('Replace the saved review for this tool? Existing drafts are kept.'))return
    saving=true
    body.inert=true
    try{
      if(action!=='save'){
        const pending=contract?queue.some(item=>!work.decisions[item.key]||Object.hasOwn(work.pending,item.key)):work.rows.some(row=>!row.checked||!row.target.trim())
        if(pending||!work.reviewer)throw Error('Finish the review and enter your name first.')
      }
      const title=contract?work.book+' · reviewed terms':work.from+' – '+work.to+' · translation'
      if(action==='pdf'){
        const preview=output(work,false).root
        preview.id='translation-paper'
        const close=document.createElement('button'),print=document.createElement('button')
        close.textContent='Return to review'
        print.textContent='Print / Save PDF'
        close.id='translation-close'
        print.id='translation-print'
        preview.prepend(close,print)
        host.append(preview)
        body.hidden=true
        close.onclick=()=>{preview.remove();body.hidden=false;$('#work-pdf').focus()}
        print.onclick=async()=>{
          try{if(native)await invoke('print_brief');else window.print()}catch(e){message(e.message,true)}
        }
        print.focus()
        return
      }
      if(action==='target'){
        const page={spacing:1.15,margin:'normal',header:title,footer:certification,numbers:true}
        const label=work.to+' · reviewed copy'
        const saved=work.sourceWord?await (async()=>{
          const file=await revisedWord(c,work,false,translationLabel(work))
          return host.isConnected&&saveWordFile(file,label,false)
        })():await saveWord(output(work,false,true).root,page,label,false)
        if(saved)message('Translated Word copy exported.')
        return
      }
      if(work.word&&['clean','word'].includes(action)){
        const tracked=action==='word'
        const file=await revisedWord(c,work,tracked)
        if(host.isConnected&&await saveWordFile(file,title,tracked))message('Word copy exported using the original layout. Verify formatting and metadata before sharing.')
        return
      }
      if(action==='word'){
        const page={spacing:1.15,margin:'normal',header:title,footer:contract?'Proposed terms · '+work.reviewer:certification,numbers:true}
        if(await saveWord(output(work,contract).root,page,title,contract))message('Word copy exported. Save progress to keep the review in this case.')
        return
      }
      work.id??=crypto.randomUUID()
      const next={...c,[field]:structuredClone(work)}
      if(contract&&c[field]&&c[field].id!==work.id){
        const old=c[field]
        const prior=[old,old.other].flatMap((side,i)=>side?.history?.length?[{
          name:old.name,party:books[old.book][i?1-old.side:old.side],at:Date.now(),
          history:side.history.map(h=>({label:h.label,value:h.value?.slice(0,500)}))
        }]:[])
        next.negotiations=[...prior,...(c.negotiations||[])].slice(0,10)
      }
      if(action==='draft'){
        const {text}=output(work,contract)
        if(text.length>100000)throw Error('Draft exceeds 100,000 characters. Export Word or split the source.')
        next.drafts=[{id:crypto.randomUUID(),title,text,updated:Date.now()},...(c.drafts||[])]
      }
      c=await write(next)
      dirty=false
      message(action==='draft'?'New copy saved in Drafts.':'Progress saved in this case.')
    }catch(e){message(e.message,true)}
    finally{saving=false;body.inert=false;progress()}
  }

  function reviewContract(active){
    const items=queue
    const totals=[0,1,2].map(priority=>items.filter(it=>it.priority===priority).length)
    const unresolved=it=>!work.decisions[it.key]||Object.hasOwn(work.pending,it.key)
    $('#review-content').innerHTML=`<div class="work-bar">
      <button id="work-switch">Review as ${esc(books[work.book][1-work.side])}</button>
      <span>${totals[0]} priority checks · ${totals[1]} possible omissions · ${totals[2]} wording checks</span></div>
      <div id="agreement"></div>
      <div class="work-grid">
      <section><h2>Original · ${work.rows.length} paragraphs</h2>
        <div class="work-bar"><label><input type="search" id="work-search" placeholder="Find a clause or phrase" aria-label="Find in source"></label>
        <button id="work-next">Next match</button><small id="work-matches"></small></div>
        <div class="clause-list">${work.rows.map((r,i)=>`<div id="clause-${i}"><button class="pick-clause" data-paragraph="${i}">${i+1} · ${work.word?r.cell?'Table cell':'Body':'Page '+esc(r.page)} · Review</button><div>${esc(r.text)}</div></div>`).join('')}</div></section>
      <section><h2>Review queue</h2>
        <div id="score-order" class="work-bar" hidden><span></span><button id="score-sort" aria-pressed="false">Highest AI score first</button></div>
        <div id="work-queue"></div><div id="work-edit"></div></section>
      </div><details><summary>Decision history · last 100</summary><ol id="work-history"></ol></details>`
    $('#work-switch').onclick=()=>{
      const {decisions,pending,history,reviewer,manual,assessments,analysis}=work
      const other=work.other||{decisions:{},pending:{},history:[],reviewer:''}
      work={...work,analysis:other.analysis,manual:other.manual,assessments:other.assessments,decisions:other.decisions,pending:other.pending,history:other.history,
        reviewer:other.reviewer,side:1-work.side,other:{decisions,pending,history,reviewer,manual,assessments,analysis}}
      dirty=true
      show()
      message('Reviewing as '+books[work.book][work.side]+'. Decisions are separate for each side.')
    }
    const jump=index=>{
      const list=$('.clause-list')
      list.querySelector('.current')?.classList.remove('current')
      const el=$('#clause-'+index)
      if(el){
        el.classList.add('current')
        list.scrollTop+=el.getBoundingClientRect().top-list.getBoundingClientRect().top
      }
    }
    $('.clause-list').onclick=event=>{
      const button=event.target.closest('[data-paragraph]')
      if(button)pick(Number(button.dataset.paragraph))
    }
    function pick(index){
      if(controller||!work.rows[index])return
      const item=items.find(it=>it.index===index)
      if(item)open(item)
      else{
        work.manual.push(index)
        dirty=true
        show('p'+index)
      }
    }
    overview($('#agreement'),work,c,queue,c.negotiations,{
      pick,
      start(){
        if(controller||saving)return
        controller=new AbortController()
        for(const el of host.querySelectorAll('#work-switch,#review-content .work-grid'))el.inert=true
        progress()
        return controller
      },
      finish(job,result){
        if(job!==controller||!host.isConnected)return
        controller=null
        for(const el of host.querySelectorAll('#work-switch,#review-content .work-grid'))el.inert=false
        if(result){
          work.analysis=result
          dirty=true
          show()
          $('#agreement details').open=true
          message('Agreement report ready. Save progress to keep it.')
        }else progress()
      }
    })
    let matches=[],cursor=0
    const search=$('#work-search')
    const locate=()=>{
      $('#work-matches').textContent=matches.length?(cursor+1)+' / '+matches.length:search.value?'No matches':''
      $('#work-next').disabled=!matches.length
      if(matches.length)jump(matches[cursor])
    }
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase()
      matches=q?work.rows.flatMap((r,i)=>r.text.toLowerCase().includes(q)?[i]:[]):[]
      cursor=0
      locate()
    }
    $('#work-next').onclick=()=>{cursor=(cursor+1)%matches.length;locate()}
    locate()
    const byScore=$('#score-sort')
    const score=it=>work.assessments[it.key]?.score||0
    const ranked=()=>byScore.getAttribute('aria-pressed')==='true'?[...items].sort((a,b)=>score(b)-score(a)):items
    let selected
    byScore.onclick=()=>{
      byScore.setAttribute('aria-pressed',String(byScore.getAttribute('aria-pressed')!=='true'))
      const sorted=ranked()
      open(sorted.find(unresolved)||sorted[0])
    }
    $('#work-queue').onclick=e=>{
      const target=e.target.closest('[data-finding]')
      if(target&&!controller)open(selected[Number(target.dataset.finding)])
    }
    function open(item){
      selected=ranked()
      const scored=selected.filter(score)
      $('#score-order').hidden=!scored.length
      $('#score-order span').textContent=scored.length+' of '+items.length+' scored · '+scored.filter(it=>score(it)>=4).length+' rated 4–5'
      search.value=''
      search.oninput()
      const {key,index,priority,hints}=item
      const old=work.decisions[key]
      $('#work-queue').innerHTML=selected.map((it,i)=>`<button aria-pressed="${it===item}" data-finding="${i}">${unresolved(it)?'':'✓ '}${esc(it.label)}${work.assessments[it.key]?' · AI '+esc(work.assessments[it.key].score)+'/5':''}</button>`).join('')
      const row=$('#work-queue [aria-pressed=true]'),list=$('#work-queue')
      const offset=row.getBoundingClientRect().top-list.getBoundingClientRect().top
      if(offset<0||offset+row.offsetHeight>list.clientHeight)list.scrollTop+=offset
      $('#work-edit').innerHTML=`<h3>${['Priority check','Possible omission','Check wording'][priority]} · ${esc(item.label)}</h3>
        ${hints.map(t=>`<p>${esc(t)}</p>`).join('')}
        <div id="work-assist"></div><div id="clause-library"></div>
        ${item.suggestion&&!work.rows[index]?.locked?'<button id="work-suggest">Preview '+esc(work.days)+'-day notice</button>':''}
        <label>${index<0?'New clause at the end':'Proposed replacement · paragraph '+(index+1)}<textarea id="work-edit-text" rows="5" maxlength="30000"></textarea></label>
        <div class="work-bar"><button id="work-keep">${index<0?'Dismiss':'Keep original'}</button><button id="work-change">${index<0?'Add clause':'Use revision'}</button></div>
        <p>${old?.action==='change'?'Revision selected':old?'No change selected':'Choose an action to record this decision.'}</p>`
      jump(index)
      const box=$('#work-edit-text')
      box.value=work.pending[key]??old?.value??work.rows[index]?.text??''
      const pending=()=>{
        $('#work-edit p:last-child').textContent='Unconfirmed wording. Choose an action to record your decision.'
        $('#work-queue [aria-pressed=true]').textContent=item.label
      }
      if(Object.hasOwn(work.pending,key))pending()
      box.oninput=()=>{
        work.pending[key]=box.value
        dirty=true
        pending()
        message('')
        progress()
      }
      if(work.rows[index]?.locked){
        box.readOnly=true
        $('#work-change').disabled=true
        $('#work-edit p:last-child').textContent='Special Word elements are read-only. Keep the original or start a text-only review.'
      }
      if(!work.rows[index]?.locked)clausePicker($('#clause-library'),value=>{
        if(controller||!box.isConnected)return
        if(Object.hasOwn(work.pending,key)&&!confirm('Replace unconfirmed wording with this clause?'))return
        box.value=value
        box.oninput()
        box.focus()
      })
      mountAssist($('#work-assist'),c,work,item,{
        start(){
          if(controller||saving)return
          controller=new AbortController()
          for(const el of host.querySelectorAll('#work-switch,#agreement,.clause-list,#score-order,#work-queue,#work-edit> :not(#work-assist)'))el.inert=true
          progress()
          return controller
        },
        done(job,assessment){
          if(controller!==job||!host.isConnected)return
          controller=null
          for(const el of host.querySelectorAll('#work-switch,#agreement,.clause-list,#score-order,#work-queue,#work-edit> :not(#work-assist)'))el.inert=false
          if(assessment){
            work.assessments[key]=assessment
            dirty=true
            open(item)
          }
          progress()
        },
        preview(value){
          if(controller)return
          if(Object.hasOwn(work.pending,key)&&!confirm('Replace your unconfirmed wording with the suggested edit?'))return
          box.value=value
          box.oninput()
          box.focus()
        }
      })
      if($('#work-suggest'))$('#work-suggest').onclick=()=>{
        search.value=''
        search.oninput()
        jump(index)
        box.value=item.suggestion
        box.oninput()
        box.focus()
      }
      const decide=action=>{
        const value=work.word?box.value:box.value.trim()
        if(action==='change'&&work.word&&/[\r\n\t]/.test(value))return message('Keep the Word revision on one line.',true)
        if(action==='change'&&(!value.trim()||value.trim()===work.rows[index]?.text.trim()))return message('Enter new wording first.',true)
        message('')
        const decision=action==='change'?{action,value}:{action}
        delete work.pending[key]
        work.decisions[key]=decision
        work.history.unshift({at:Date.now(),label:item.label,...decision})
        work.history.length=Math.min(work.history.length,100)
        dirty=true
        open(selected.find(unresolved)||item)
        progress()
      }
      $('#work-keep').onclick=()=>decide('keep')
      $('#work-change').onclick=()=>decide('change')
      $('#work-history').innerHTML=work.history.map(d=>`<li>${esc(new Date(d.at).toLocaleString())} · ${esc(d.label)} · ${esc(d.value||'No change')}</li>`).join('')
    }
    open(items.find(it=>it.key===active)||items.find(it=>Object.hasOwn(work.pending,it.key))||items.find(unresolved)||items[0])
  }

  function reviewTranslation(){
    $('#review-content').innerHTML=`<div class="work-bar">
      ${c.aiDisabled?'<span>Online AI is disabled for this case. Edit the translation manually.</span>':
        `<label class="work-check"><input type="checkbox" id="work-consent">Send each untranslated paragraph and matching glossary terms to the configured AI provider. Use fictional data only.</label>
        <button id="work-ai" disabled>Translate with AI</button><button id="work-stop" hidden>Stop</button>`}</div>
      <p id="work-ai-status" role="status"></p>
      ${work.terms.length?`<details><summary>Approved glossary</summary>${work.terms.map(([a,b])=>`<p>${esc(a)} → ${esc(b)}${work.originals?' ['+esc(a)+']':''}</p>`).join('')}</details>`:''}
      <div id="work-pairs">${work.rows.map((r,i)=>`<div class="work-grid">
        <div><small>${i+1} · ${work.sourceWord?r.cell?'Table cell':r.heading?'Heading':r.numbered?'List item':'Body':'Page '+esc(r.page)} · ${esc(work.from)}</small><div class="work-original" dir="${work.from==='Urdu'?'rtl':'auto'}">${esc(r.text)}</div></div>
        <div><label>${esc(work.to)}<small class="machine"></small><textarea dir="${work.to==='Urdu'?'rtl':'auto'}" rows="3" maxlength="30000" data-target="${i}"></textarea></label>
        <p class="warning"></p><label class="work-check"><input type="checkbox" data-checked="${i}"><span></span></label></div>
      </div>`).join('')}</div>`
    const refresh=[...$('#work-pairs').children].map((el,i)=>{
      const row=work.rows[i],box=el.querySelector('textarea'),check=el.querySelector('input')
      const update=()=>{
        if(box.value!==row.target)box.value=row.target
        el.querySelector('.machine').textContent=row.machine?'Machine-assisted':''
        const issues=drift(row,work)
        el.querySelector('p').textContent=issues.join(' · ')
        check.disabled=!row.target.trim()
        check.checked=row.checked
        el.querySelector('span').textContent=issues.length&&!check.disabled?'I checked these differences against the source':'Reviewed'
      }
      update()
      box.oninput=()=>{
        message('')
        row.target=box.value
        row.checked=false
        dirty=true
        update()
        progress()
      }
      check.onchange=()=>{row.checked=check.checked;dirty=true;message('');progress()}
      return update
    })
    if(c.aiDisabled)return
    const ai=$('#work-ai'),consent=$('#work-consent'),stop=$('#work-stop')
    consent.onchange=progress
    stop.onclick=()=>controller?.abort()
    ai.onclick=async()=>{
      if(!consent.checked||controller)return
      controller=new AbortController()
      const {signal}=controller
      stop.hidden=false
      ai.disabled=consent.disabled=$('#work-pairs').inert=true
      message('')
      progress()
      const status=$('#work-ai-status')
      try{
        for(const [i,row] of work.rows.entries()){
          if(row.target.trim())continue
          if(!host.isConnected)return
          status.textContent=`Translating paragraph ${i+1} of ${work.rows.length}…`
          row.target=await translateRow(row,work,c,signal)
          row.machine=true
          dirty=true
          refresh[i]()
        }
        status.textContent='Check each paragraph before marking it reviewed.'
      }catch(e){
        status.textContent=(signal.aborted?'Stopped.':e.message)+' Completed paragraphs are kept. Retry to fill blank paragraphs only.'
      }finally{
        controller=null
        stop.hidden=true
        consent.checked=false
        consent.disabled=$('#work-pairs').inert=false
        progress()
      }
    }
  }
  setup()
}
