import {mountClearance,preflight,displayChecks,versionKey} from './studio-clearance.js'
import {openLibrary} from './studio-library.js'
import {reviewBook,comparison} from './studio-review.js'
import {exportPage,saveWord} from './studio-export.js'
import {esc} from './desk-text.js'
import {icon} from './icons.js'
import {native,invoke} from './native.js'
import {makeEditor,fonts,sizes} from './studio-editor.js'
import {studioSave} from './studio-save.js'
import {previewPages} from './studio-pages.js'
import {mountSources,mountAssistant} from './studio-panes.js'

const button=(id,label,symbol)=>'<button id="studio-'+id+'" title="'+label+'" aria-label="'+label+'">'+(symbol?icon(symbol):label)+'</button>'
const tool=(key,label,content)=>'<button data-tool="'+key+'" title="'+label+'" aria-label="'+label+'">'+(content||label)+'</button>'
const options=items=>items.map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')
const markup=`
<div class="studio-top">
  ${button('exit','Back to drafts','arrow-left')}
  <div class="studio-heading"><span></span><input maxlength="180" aria-label="Draft title" placeholder="Untitled draft"></div>
  <span id="studio-status" role="status"></span>
  ${button('history','Versions','history')}${button('layout','Page layout','layout')}${button('preview','Preview','eye')}
  <button id="studio-library">Library</button><button id="studio-changes">Review</button><button id="studio-export">Export</button>
  <button id="studio-save">Save</button>
</div>
<div class="studio-bar">
  ${button('files','Case files','sidebar')}
  <div id="studio-tools">
    ${tool('undo','Undo','↶')}${tool('redo','Redo','↷')}<i></i>
    <select data-style="block" aria-label="Paragraph style">${options([['paragraph','Normal'],['title','Title'],['heading','Heading']])}</select>
    <select data-style="font" aria-label="Font">${options(fonts.map((s,i)=>[i,s]))}</select>
    <select data-style="size" aria-label="Font size">${options(sizes.map(s=>[s,s]))}</select><i></i>
    ${tool('bold','Bold','<b>B</b>')}${tool('italic','Italic','<em>I</em>')}${tool('underline','Underline','<u>U</u>')}${tool('strike','Strikethrough','<s>S</s>')}${tool('highlight','Highlight','<mark>A</mark>')}<i></i>
    <select data-style="align" aria-label="Alignment">${options([['left','Left'],['center','Center'],['right','Right'],['justify','Justify']])}</select>
    ${tool('bullets','Bulleted list','• ☰')}${tool('numbers','Numbered list','1. ☰')}${tool('table','Insert 3 by 3 table','▦')}
    ${tool('outdent','Decrease indent','⇤')}${tool('indent','Increase indent','⇥')}
    <input type="number" id="studio-start" min="1" max="9999" aria-label="List starting number" title="List starting number" hidden>
    <i></i>${button('find','Find and replace','search')}
  </div>
  <div id="studio-preview-tools" hidden><button id="studio-edit">Return to editing</button><button id="studio-print">Print / Save PDF</button></div>
  <button id="studio-track" aria-pressed="false">Track changes</button>
  <button id="studio-ai">${icon('chat')} Ask Juriva</button>
</div>
<div class="studio-extra">
  <div id="studio-table" hidden>${tool('addRow','Add row')}${tool('addColumn','Add column')}${tool('deleteRow','Delete row')}${tool('deleteColumn','Delete column')}${tool('deleteTable','Delete table')}</div>
  <div id="studio-findbar" hidden><input aria-label="Find text" placeholder="Find text"><input aria-label="Replacement" placeholder="Replace with"><button>Next</button><button>Replace</button><button>Replace all</button><span></span>${button('end-find','Close search','x')}</div>
  <div id="studio-layoutbar" hidden>
    <label>Margins<select name="margin"><option value="normal">25 mm</option><option value="wide">32 mm</option><option value="narrow">15 mm</option></select></label>
    <label>Line spacing<select name="spacing"><option>1</option><option>1.15</option><option>1.5</option><option>1.6</option><option>2</option></select></label>
    <input name="header" aria-label="Header" placeholder="Header" maxlength="90"><input name="footer" aria-label="Footer" placeholder="Footer" maxlength="90">
    <label><input type="checkbox" name="numbers"> Page numbers</label>${button('end-layout','Close layout','x')}
  </div>
  <div id="studio-alert" role="alert" hidden><span></span><button id="studio-discard" hidden>Leave without saving</button></div>
</div>
<div class="studio-work">
  <section id="studio-sources"></section>
  <div class="studio-desk"><div class="studio-scale">
    <div id="studio-document" class="studio-sheet"><div class="running-head"></div><div class="studio-prose"></div><div class="running-foot"><span></span><span></span></div></div>
    <div id="studio-pages" hidden></div>
  </div></div>
  <section id="studio-assist">
    <div class="studio-caption">Juriva AI ${button('hide-ai','Hide assistant','x')}</div>
    <div id="studio-thread"><div class="studio-intro"><h3>Ask about your draft</h3><p>Select text and attach it below. Review exactly what you send.</p></div></div>
    <div id="studio-request" hidden></div>
    <div id="studio-composer">
      <div id="studio-quote" hidden><span></span><button aria-label="Remove attachment">${icon('x')}</button></div>
      <select id="studio-intent" aria-label="AI task">
        <option value="">Ask a question</option><option value="Rewrite this passage.">Rewrite selection</option>
        <option value="Improve the legal wording.">Improve legal wording</option><option value="Shorten this passage.">Shorten</option>
        <option value="Expand this passage.">Expand</option><option value="Change the tone as instructed, defaulting to formal.">Change tone</option>
        <option value="explain">Explain selection</option>
        <option value="Correct grammar and spelling.">Correct errors</option>
        <option value="Translate this passage into Hindi, preserving citations, dates and names.">Hindi version</option>
        <option value="Keep the original passage and append the requested clause.">Add a clause</option>
      </select>
      <textarea id="studio-question" rows="3" maxlength="2000" placeholder="Ask a question…" aria-label="Draft question"></textarea>
      <div class="studio-actions"><button id="studio-attach">Attach selection</button><button id="studio-review">Review</button></div>
    </div>
  </section>
  <section id="studio-versions" hidden></section>
</div>
<div class="studio-bottom"><span id="studio-count"></span><span id="studio-info">A4 · Continuous editing</span><select id="studio-zoom" aria-label="Page zoom"><option value="fit">Fit width</option><option>75%</option><option>90%</option><option>100%</option><option>125%</option><option>150%</option></select></div>`

export function openStudio(c,id,write,refresh,startPreview=false){
  if(c.archived)throw Error('Restore the case to edit drafts.')
  const entry=c.drafts?.find(d=>d.id===id)
  if(id&&!entry)throw Error('Draft unavailable. Reload the case.')
  const box=document.createElement('dialog')
  box.className='studio'
  box.setAttribute('aria-label','Drafting studio')
  box.innerHTML=markup
  const $=q=>box.querySelector(q), all=q=>[...box.querySelectorAll(q)]
  const title=$('.studio-heading input'),sheet=$('#studio-document'),layout=$('#studio-layoutbar')
  const desk=$('.studio-desk'),sources=$('#studio-sources'),assist=$('#studio-assist'),versions=$('#studio-versions')
  const alert=$('#studio-alert'),status=$('#studio-status'),preview=$('#studio-pages')
  const header=layout.querySelector('[name=header]'),footer=layout.querySelector('[name=footer]')
  const numbers=layout.querySelector('[name=numbers]'),margin=layout.querySelector('select')
  const spacing=layout.querySelector('[name=spacing]')
  const settings=()=>({spacing:Number(spacing.value),header:header.value,footer:footer.value,numbers:numbers.checked,margin:margin.value})
  const setFields=data=>{
    title.value=data?.title||''
    setLayout(data?.layout||{})
  }
  function setLayout(page){
    spacing.value=String(page.spacing||1.6)
    if(!spacing.value)spacing.value='1.6'
    header.value=page.header||''
    footer.value=page.footer||''
    numbers.checked=page.numbers!==false
    margin.value=['normal','wide','narrow'].includes(page.margin)?page.margin:'normal'
  }
  $('.studio-heading span').textContent=c.title
  setFields(entry)
  const report=(message,error=false)=>{
    status.textContent=error?'Not saved':message
    alert.hidden=!error
    $('#studio-discard').hidden=!error
    if(error){
      alert.firstChild.textContent=message
      $('#studio-discard').hidden=false
    }
  }
  const error=e=>{
    alert.hidden=false
    alert.firstChild.textContent=e.message||String(e)
  }
  let editor,closing=false,tracking=false
  const clearance=structuredClone(entry?.clearance||{events:[]})
  const plain=()=>({title:title.value.trim()||'Untitled draft',text:editor.text()})
  const reviewData=()=>({...plain(),document:editor.snapshot(),layout:settings(),reviews:book.read()})
  const store=studioSave(c,entry,full=>full?{...reviewData(),clearance:structuredClone(clearance)}:plain(),write,report)
  const update=()=>{
    sheet.dataset.margin=margin.value
    sheet.style.setProperty('--leading',spacing.value)
    const count=book.count()
    $('#studio-changes').textContent='Review'+(count?' · '+count:'')
    sheet.firstChild.textContent=header.value
    sheet.lastChild.firstChild.textContent=footer.value
    sheet.lastChild.lastChild.textContent=numbers.checked?'1':''
    const n=editor.text().match(/\S+/gu)?.length||0
    $('#studio-count').textContent=n+(n===1?' word':' words')
  }
  const selection=()=>{
    book.selection()
    const ui=editor.status()
    for(const el of all('[data-style]'))el.value=String(ui[el.dataset.style])
    for(const el of all('[data-tool]'))el.classList.toggle('chosen',ui.active.includes(el.dataset.tool))
    $('#studio-start').hidden=!ui.start
    $('#studio-start').value=ui.start||1
    $('#studio-table').hidden=tracking||sheet.hidden||!ui.table
    $('#studio-attach').disabled=!ui.selected
    $('#studio-ai').classList.toggle('chosen',!assist.hidden)
  }
  const changed=()=>{update();store.changed();$('#studio-clearance,#export-checks')?.refresh?.()}
  const book=reviewBook(entry?.reviews,()=>editor,changed,versions,openPanel,error)
  editor=makeEditor(sheet.querySelector('.studio-prose'),entry,changed,selection,book,error)
  document.body.append(box)
  box.showModal()
  const assistant=mountAssistant(assist,book.suggest,error,c)
  $('#studio-start').onchange=e=>{
    if(e.target.validity.valid&&e.target.value)editor.action('start',e.target.valueAsNumber)
    else selection()
  }
  mountSources(sources,c,text=>{
    if(tracking||sheet.hidden)return error(Error('Return to editing and finish tracking before inserting a reference.'))
    const {view}=editor
    view.dispatch(view.state.tr.insertText(' ['+text+']',view.state.selection.to).scrollIntoView())
    view.focus()
  })
  const track=$('#studio-track')
  function toggleTracking(enable){
    try{editor.tracking(enable)}catch(e){error(e);return}
    tracking=enable
    track.setAttribute('aria-pressed',String(enable))
    track.classList.toggle('chosen',enable)
    track.textContent=enable?'Finish tracking':'Track changes'
    $('#studio-ai').disabled=enable
    $('#studio-tools').inert=enable
    if(enable){
      assistant.clear()
      assist.hidden=versions.hidden=find.hidden=true
    }
    $('#studio-info').textContent=enable?'Tracking text · Finish to review':'A4 · Continuous editing'
    selection()
  }
  track.onclick=()=>{
    const wasTracking=tracking
    toggleTracking(!tracking)
    if(wasTracking)book.show()
  }
  box.addEventListener('click',event=>{
    if($('#studio-discard').hidden)alert.hidden=true
    if(tracking&&event.target.closest('#studio-preview,#studio-library,#studio-history,#studio-changes,#studio-export,#studio-find'))
      toggleTracking(false)
  },true)
  function showSide(panel,open){
    if(open&&panel===versions)assist.hidden=true
    if(open&&panel===assist)versions.hidden=true
    if(open&&box.clientWidth<1050){
      if(panel===sources)assist.hidden=versions.hidden=true
      else sources.hidden=true
    }
    panel.hidden=!open
    selection()
  }
  sources.hidden=box.clientWidth<1130
  assist.hidden=box.clientWidth<=1020
  title.oninput=layout.oninput=changed
  $('#studio-files').onclick=()=>showSide(sources,sources.hidden)
  $('#studio-ai').onclick=()=>showSide(assist,assist.hidden)
  $('#studio-hide-ai').onclick=()=>showSide(assist,false)
  $('#studio-attach').onclick=()=>{
    const target=editor.selection(),text=target.text
    if(text.length>30000)return error(Error('Select up to 30,000 characters for AI review.'))
    if(text)assistant.attach(target)
  }
  for(const el of all('[data-tool]')){
    el.onmousedown=e=>e.preventDefault()
    el.onclick=()=>editor.action(el.dataset.tool)
  }
  for(const el of all('[data-style]'))el.onchange=()=>editor.action(el.dataset.style,el.value)

  const find=$('#studio-findbar'),[query,replacement]=all('#studio-findbar input')
  const [next,replace,replaceAll]=all('#studio-findbar button')
  function search(value,all){
    const matches=editor.find(query.value,value,all)
    find.querySelector('span').textContent=matches+(matches===1?' match':' matches')
  }
  next.onclick=()=>search()
  replace.onclick=()=>search(replacement.value)
  replaceAll.onclick=()=>search(replacement.value,true)
  query.onkeydown=e=>{if(e.key==='Enter')search()}
  $('#studio-find').onclick=()=>{
    find.hidden=false
    query.value=editor.selection().text.slice(0,250)||query.value
    query.select()
  }
  $('#studio-end-find').onclick=()=>{find.hidden=true;editor.focus()}
  $('#studio-layout').onclick=()=>{layout.hidden=!layout.hidden}
  $('#studio-end-layout').onclick=()=>{layout.hidden=true}
  const scale=$('.studio-scale')
  function resize(){
    const value=$('#studio-zoom').value
    const zoom=value==='fit'?Math.max(.3,Math.min(1,(desk.clientWidth-46)/794)):parseInt(value)/100
    scale.style.zoom=String(zoom)
  }
  const compact=matchMedia('(max-width:1020px)')
  function collapse(){
    if(compact.matches){
      sources.hidden=assist.hidden=versions.hidden=true
      selection()
    }
  }
  compact.addEventListener('change',collapse)
  const observer=new ResizeObserver(resize)
  observer.observe(desk)
  $('#studio-zoom').onchange=resize
  function openPanel(label){
    if(!preview.hidden)edit()
    versions.innerHTML='<div class="studio-caption">'+label+' '+button('panel-close','Close panel','x')+'</div>'
    $('#studio-panel-close').onclick=()=>showSide(versions,false)
    versions.scrollTop=0
    showSide(versions,true)
  }
  $('#studio-changes').onclick=book.show
  $('#studio-library').onclick=()=>openLibrary(versions,c,editor,title,openPanel,error,settings,page=>{
    setLayout(page)
    layout.hidden=false
    changed()
  }).catch(error)
  function output(tracked,clearHighlights=false){
    const {doc}=editor.selection()
    const copy=exportPage(doc,tracked?book.edits(doc):[])
    if(clearHighlights)for(const mark of copy.querySelectorAll('mark'))mark.replaceWith(...mark.childNodes)
    return copy
  }
  const signoff=()=>{
    openPanel('Reviewer & sign-off')
    versions.insertAdjacentHTML('beforeend','<div id="studio-clearance"></div>')
    mountClearance($('#studio-clearance'),c,clearance,reviewData,async()=>{
      store.changed()
      await store.flush(true)
    },error)
  }
  let printCopy
  const noteOutput=async(data,format,tracked,remove)=>{
    const key=await versionKey({...data,required:clearance.events[0]?.required||''})
    clearance.exports=[{key,at:Date.now(),format,tracked,remove},...(clearance.exports||[])].slice(0,50)
    store.changed()
    await store.flush()
  }
  $('#studio-export').onclick=()=>{
    openPanel('Export draft')
    versions.insertAdjacentHTML('beforeend','<div class="studio-form"><button id="studio-signoff">Reviewer &amp; sign-off</button><div id="export-checks"></div>'+
      '<select id="export-mode" aria-label="Export copy"><option value="clean">Clean copy</option><option value="tracked">Tracked copy</option></select>'+
      '<p>Working copies may be exported before sign-off. Clean copies contain accepted text only. Tracked copies include pending edits. Both omit private comments and review history.</p>'+
      '<label><input type="checkbox" id="export-no-marks"> Omit text highlights in this copy</label>'+
      '<button id="export-word">Save Word document</button><button id="export-pdf">Preview PDF / Print</button><p role="status" id="export-status"></p></div>')
    const checks=$('#export-checks')
    checks.refresh=()=>{
      const required=clearance.events[0]?.required||''
      checks.innerHTML=displayChecks(preflight(c,reviewData(),required))
    }
    checks.refresh()
    $('#studio-signoff').onclick=signoff
    const remove=()=>$('#export-no-marks').checked
    const tracked=()=>$('#export-mode').value==='tracked'
    const save=$('#export-word'),message=$('#export-status')
    save.onclick=async()=>{
      save.disabled=true
      message.textContent=''
      try{
        const data=reviewData(),mode=tracked(),clean=remove()
        const done=await saveWord(output(mode,clean),data.layout,data.title,mode)
        if(done)await noteOutput(data,'Word copy',mode,clean)
        message.textContent=done?'Word copy exported':'Cancelled'
      }catch(e){error(e)}finally{save.disabled=false}
    }
    $('#export-pdf').onclick=()=>showPreview(tracked(),remove())
  }
  function edit(){
    preview.hidden=true
    preview.replaceChildren()
    sheet.hidden=false
    $('#studio-tools').hidden=false
    $('#studio-preview-tools').hidden=true
    track.hidden=false
    $('#studio-layout').disabled=false
    $('#studio-info').textContent='A4 · Continuous editing'
    selection()
  }
  $('#studio-edit').onclick=edit
  $('#studio-preview').onclick=()=>showPreview(false)
  function showPreview(tracked,remove=false){
    versions.hidden=true
    if(!preview.hidden)return edit()
    find.hidden=layout.hidden=true
    preview.hidden=false
    sheet.hidden=true
    $('#studio-tools').hidden=true
    $('#studio-preview-tools').hidden=false
    track.hidden=true
    $('#studio-layout').disabled=true
    $('#studio-table').hidden=true
    desk.scrollTop=0
    try{
      scale.style.zoom='1'
      printCopy={data:reviewData(),tracked,remove}
      const count=previewPages(preview,output(tracked,remove),settings())
      $('#studio-info').textContent='A4 · '+count+(count===1?' page':' pages')+(tracked?' · Tracked':' · Clean')
    }catch(e){edit();error(e)}finally{resize()}
  }
  $('#studio-print').onclick=async()=>{
    try{
      const {data,tracked,remove}=printCopy
      if(native)await invoke('print_brief')
      else window.print()
      await noteOutput(data,'Print dialog opened',tracked,remove)
    }catch(e){error(e)}
  }
  function history(){
    const checkpoints=store.versions()
    versions.innerHTML='<div class="studio-caption">Versions '+button('end-history','Close versions','x')+'</div>'+
      '<button id="version-signoff">Reviewer &amp; sign-off</button>'+
      '<p>Up to 12 versions stay with this draft. Restoring keeps the current version.</p><button id="studio-checkpoint">Save version</button>'+
      checkpoints.map((v,i)=>'<div class="studio-version"><b>'+esc(v.label)+'</b><p>'+esc(new Date(v.at).toLocaleString())+'</p><p>'+esc(v.title)+'</p><div>'+esc(v.text.slice(0,220))+'</div><button data-compare="'+i+'">Compare</button> <button data-restore="'+i+'">Restore</button></div>').join('')
    $('#version-signoff').onclick=signoff
    $('#studio-end-history').onclick=()=>showSide(versions,false)
    $('#studio-checkpoint').onclick=async()=>{
      try{await store.flush(true);history()}catch(e){error(e)}
    }
    for(const el of all('[data-compare]'))el.onclick=()=>{
      const v=checkpoints[Number(el.dataset.compare)]
      const container=el.parentElement.querySelector('div')
      container.innerHTML=comparison(v.text,editor.text())
      container.classList.add('studio-diff')
    }
    for(const el of all('[data-restore]'))el.onclick=async()=>{
      const version=checkpoints[Number(el.dataset.restore)]
      if(!confirm('Restore this version? Your current draft will be kept in Versions.'))return
      try{
        await store.flush()
        store.remember()
        edit()
        setFields(version)
        book.restore(version.reviews)
        editor.restore(version)
        await store.flush()
        history()
      }catch(e){error(e)}
    }
  }
  $('#studio-history').onclick=()=>{
    const open=versions.hidden||!$('#studio-checkpoint')
    history()
    showSide(versions,open)
  }
  $('#studio-save').onclick=async()=>{
    try{await store.flush();if(!versions.hidden&&$('#studio-checkpoint'))history()}catch(e){error(e)}
  }
  async function exit(discard=false){
    if(closing)return
    closing=true
    box.inert=true
    try{
      if(!discard)await store.flush()
      box.close()
    }catch(e){closing=false;box.inert=false;error(e)}
  }
  $('#studio-exit').onclick=()=>exit()
  $('#studio-discard').onclick=()=>{if(confirm('Leave without saving your latest changes?'))exit(true)}
  box.oncancel=e=>{e.preventDefault();exit()}
  box.onkeydown=e=>{
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing)return
    if(e.key.toLowerCase()==='p'){
      e.preventDefault()
      if(preview.hidden)$('#studio-preview').click()
      else $('#studio-print').click()
    }
    if(e.key.toLowerCase()==='s'){e.preventDefault();$('#studio-save').click()}
    if(e.key.toLowerCase()==='f'&&!sheet.hidden){e.preventDefault();$('#studio-find').click()}
  }
  const flush=()=>store.flush().catch(()=>{})
  const navigate=()=>exit()
  addEventListener('hashchange',navigate)
  addEventListener('blur',flush)
  box.onclose=()=>{
    removeEventListener('hashchange',navigate)
    removeEventListener('blur',flush)
    store.stop()
    assistant.clear()
    observer.disconnect()
    compact.removeEventListener('change',collapse)
    editor.destroy()
    box.remove()
    refresh()
  }
  report(entry?'Saved locally':'New draft')
  update()
  selection()
  resize()
  if(startPreview)$('#studio-preview').click()
  else if(entry)editor.focus()
  else title.focus()
}
