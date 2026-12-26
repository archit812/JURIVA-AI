import {esc} from './desk-text.js'
import {icon} from './icons.js'
import {native,invoke} from './native.js'

const court=region=>region==='India'?'Supreme Court of India':region==='Delhi'?'Delhi High Court':'High Court of '+region
const format=n=>n.toLocaleString('en-IN')
const citation=r=>[r[4],r[3],r[5]].filter(Boolean).join(' · ')
const source=r=>'https://indian-'+(r[0]==='India'?'supreme':'high')+'-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/'+r[7]
const title=r=>r[2].replace(/ versus /i,' v. ')
const fields=['q','mode','court','judge','size','from','to']

async function preview(row,button){
  button.disabled=true
  const box=document.createElement('dialog')
  box.className='law-pdf'
  box.innerHTML='<div class="row"><button id="law-prev">Previous</button><span></span><button id="law-next">Next</button><button id="law-close">Close</button></div><p role="status">Loading public PDF…</p><img hidden alt="Court document page">'
  document.body.append(box)
  const $=s=>box.querySelector(s)
  const prev=$('#law-prev'),next=$('#law-next'),status=$('p'),image=$('img')
  box.onclose=()=>{box.remove();button.disabled=false}
  $('#law-close').onclick=()=>box.close()
  prev.disabled=next.disabled=true
  box.showModal()
  try{
    const bytes=new Uint8Array(await invoke('research_pdf',{key:row[7]}))
    let page=0
    async function show(n){
      if(!box.open)return
      prev.disabled=next.disabled=true
      try{
        const data=await invoke('page_image',bytes,{headers:{'x-page':String(n)}})
        if(!box.open)return
        image.src='data:image/png;base64,'+data
        image.hidden=false
        page=n
        $('span').textContent='Page '+page
        box.scrollTop=0
        status.textContent='Public archive copy · Later treatment unknown'
        next.disabled=false
      }catch{status.textContent=page?'No further page available or the page could not be rendered.':'Could not render this PDF.'}
      prev.disabled=page<=1
    }
    prev.onclick=()=>show(page-1)
    next.onclick=()=>show(page+1)
    await show(1)
  }catch(e){status.textContent=e.message}
}

export async function mountLaw(main,cases,origin,modal,persist,preset){
  const scope=origin.slice(1)
  const targets=cases.filter(c=>!c.archived&&(scope?c.id===scope:!c.confidential))
  const $=s=>main.querySelector(s)
  main.innerHTML='<div class="desk-top"><a class="path" href="#tool/research'+origin+'">'+icon('arrow-left')+'Saved material</a>'+
    (scope?'<a href="#case'+origin+'/research">Back to case</a>':'')+'</div>'+
    '<div class="research-body law-library"><div class="row"><h1>Indian courts</h1><button id="coverage">Coverage & sources</button></div>'+
    '<p id="law-meta">Opening local index…</p><div id="law-coverage" hidden></div>'+
    '<form id="law-form"><div class="research-find"><label class="search">'+icon('search')+
    '<input type="search" name="q" aria-label="Search Indian courts" maxlength="240" placeholder="Party, citation, topic or question" autocomplete="off"></label>'+
    '<select name="mode" aria-label="Search method"><option value="smart">Smart search</option><option value="keyword">Keywords</option><option value="party">Party name</option><option value="citation">Citation or CNR</option></select>'+
    '<button class="primary" disabled>Search</button></div>'+
    '<div class="law-filters"><select name="court" aria-label="Court and jurisdiction"><option value="">All courts and jurisdictions</option></select>'+
    '<input name="judge" maxlength="120" placeholder="Judge or bench" aria-label="Judge or bench members">'+
    '<select name="size" aria-label="Listed judges"><option value="">Any bench</option><option value="1">1 listed judge</option><option value="2">2 listed judges</option><option value="3">3+ listed judges</option></select>'+
    '<label>From <input type="date" name="from"></label><label>To <input type="date" name="to"></label><button type="reset">Clear</button></div></form>'+
    '<div class="law-saves"><select id="law-case" aria-label="Save to case"></select><button id="keep-query">Save search</button>'+
    '<select id="law-history" aria-label="Saved searches"></select><button id="remove-query">Remove</button></div>'+
    '<div class="row"><p id="law-count" role="status"></p><button id="law-back" hidden>Back to results</button></div>'+
    '<div class="research-grid"><div><section class="find-list" aria-label="Court results"></section><div class="law-nav"></div></div>'+
    '<section class="reading" aria-label="Court record" hidden></section></div></div>'
  const form=$('#law-form'),list=$('.find-list'),reader=$('.reading'),count=$('#law-count')
  const target=$('#law-case'),history=$('#law-history'),back=$('#law-back')
  const selected=()=>targets.find(c=>c.id===target.value)
  const params=()=>Object.fromEntries(fields.map(k=>[k,form.elements.namedItem(k).value.trim()]))
  const label=p=>[p.q,p.court,p.judge,p.size&&p.size+' listed',p.from,p.to].filter(Boolean).join(' · ')||'All records'
  const coverage=$('#law-coverage')
  $('#coverage').onclick=()=>{coverage.hidden=!coverage.hidden}
  $('.law-saves').hidden=!targets.length
  target.innerHTML=(!scope?'<option value="">Choose case to save…</option>':'')+
    targets.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.title)+'</option>').join('')
  let worker,resource,checked,request=0,ready=false,stopped=false,page=0,related='',current,previous
  main.closeSearch=()=>{
    stopped=true
    worker?.terminate()
    if(resource)URL.revokeObjectURL(resource)
    document.querySelector('.law-pdf[open]')?.close()
  }
  function saved(){
    const c=selected(),saved=c?.courtSearches||[]
    history.innerHTML='<option value="">Saved searches ('+saved.length+')</option>'+saved.map((s,i)=>'<option value="'+i+'">'+esc(label(s))+'</option>').join('')
    history.disabled=!saved.length
    $('#keep-query').disabled=!c||!ready
    $('#remove-query').hidden=true
    if(current)display(current)
  }
  target.onchange=saved
  saved()
  async function save(c,changes){
    const updated=await persist({...c,...changes})
    if(!stopped){Object.assign(c,updated);saved()}
  }
  $('#keep-query').onclick=async()=>{
    const c=selected(),query=params()
    if(!c||!valid(query))return
    const existing=c.courtSearches||[]
    if(existing.some(q=>fields.every(k=>q[k]===query[k])))return message('Already saved in this case.')
    if(existing.length>=50)return message('Remove a saved search before adding another.')
    try{await save(c,{courtSearches:[query,...existing]})}catch(e){message(e.message)}
  }
  $('#remove-query').onclick=async()=>{
    const c=selected()
    if(!c||history.value==='')return
    try{await save(c,{courtSearches:c.courtSearches.filter((_,i)=>i!==Number(history.value))})}catch(e){message(e.message)}
  }
  history.onchange=()=>{
    $('#remove-query').hidden=history.value===''
    const item=selected()?.courtSearches?.[history.value]
    if(!item)return
    for(const k of fields)form.elements.namedItem(k).value=item[k]||''
    run()
  }
  function message(text){count.textContent=text}
  function valid(p){
    if(p.from&&p.to&&p.from>p.to){message('Choose a start date on or before the end date.');return false}
    return true
  }
  function run(index=0,near='',open=''){
    const query=params()
    if(!ready||!valid(query))return
    page=index
    related=near
    back.hidden=!related
    message('Searching…')
    worker.postMessage({...query,id:++request,page,related,open})
  }
  form.onsubmit=e=>{e.preventDefault();run()}
  form.onreset=()=>queueMicrotask(()=>run())
  form.onchange=e=>{if(e.target.name!=='q')run()}
  form.elements.namedItem('q').onsearch=()=>run()
  back.onclick=()=>run(previous||0)
  function display(row){
    current=row
    reader.hidden=false
    const [region,date,,,,,judge,key,tags]=row
    const c=selected(),already=c?.research?.some(r=>r.courtKey===key)
    for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===key))
    reader.innerHTML='<div class="row"><span>'+icon('book')+esc(court(region))+'</span><span>'+date+'</span></div>'+
      '<h2>'+esc(title(row))+'</h2><p>'+esc(citation(row))+'</p>'+
      '<div class="law-bench"><em>Judges listed in source</em>'+esc(judge||'Unavailable')+'</div>'+
      (tags.length?'<p>Topic hints · '+esc(tags.join(' · '))+'</p>':'')+
      '<div class="reference"><em>Later treatment unknown</em>Check the original document and subsequent decisions before relying on this result.</div>'+
      '<div class="row">'+(native?'<button id="law-open">Open PDF</button>':'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(source(row))+'">Open PDF</a>')+
      '<button id="law-similar">Related records</button>'+
      (targets.length?'<button class="primary" id="law-save" '+(c&&!already?'':'disabled')+'>'+(already?'Saved to case':'Save to case')+'</button>':'')+
      '</div><p>Open PDF requests this public document from the AWS archive. Search terms stay on this device.</p>'
    if(native)$('#law-open').onclick=e=>preview(row,e.currentTarget)
    $('#law-similar').onclick=()=>{
      if(!related)previous=page
      run(0,key)
    }
    if($('#law-save'))$('#law-save').onclick=()=>{
      if(!c||already)return
      const text=[title(row),court(region)+' · '+date,citation(row),'Judges listed · '+(judge||'Unavailable'),
        'Archive index checked '+checked+'. Later treatment unknown.',source(row)].join('\n')
      modal('Save to case','<p>'+esc(c.title)+'</p><p>'+esc(title(row))+'</p><label>Research note<textarea name="note" maxlength="4000" rows="4"></textarea></label>',
        'Save reference',async({note})=>{
          if(stopped||c!==selected()||c.research?.some(x=>x.courtKey===key))throw Error('Check the case and try again.')
          const entry={id:crypto.randomUUID(),courtKey:key,title:title(row).slice(0,180),source:citation(row),text:text+(note?'\n\n'+note:'')}
          await save(c,{research:[entry,...(c.research||[])]})
          if(!stopped)document.querySelector('#dialog-title')?.closest('dialog')?.close()
        })
    }
  }
  function results({rows,count:total,concepts}){
    message(format(total)+(related?' related by topic or party terms':total===1?' result':' results')+
      (!related&&concepts.length?' · Topic hints: '+concepts.join(', '):''))
    reader.hidden=true
    current=null
    list.innerHTML=rows.map((r,i)=>'<button data-key="'+esc(r[7])+'" data-index="'+i+'"><span><strong>'+esc(title(r))+'</strong><em>'+
      esc(court(r[0]))+' · '+r[1]+'</em><em>'+esc(r[4]||r[3]||r[5])+'</em></span>'+icon('chev-right')+'</button>').join('')||
      '<div class="no-records">No match in this snapshot. Try fewer filters or check other sources.</div>'
    list.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      display(rows[Number(b.dataset.index)])
      if(matchMedia('(max-width:780px)').matches)reader.scrollIntoView({block:'nearest'})
    }
    list.scrollTop=0
    if(rows.length)display(rows[0])
    $('.law-nav').innerHTML=total>20?'<button id="prev-results">Previous</button><span>Page '+(page+1)+' of '+format(Math.ceil(total/20))+'</span><button id="next-results">Next</button>':''
    if(total>20){
      $('#prev-results').disabled=!page
      $('#next-results').disabled=(page+1)*20>=total
      $('#prev-results').onclick=()=>run(page-1,related)
      $('#next-results').onclick=()=>run(page+1,related)
    }
  }
  function fail(){
    ready=false
    $('#law-meta').textContent='Could not load the local court index. Reopen research or rebuild the data pack.'
    form.querySelector('button').disabled=true
    worker?.terminate()
  }
  try{
    const [script,pack,topics]=await Promise.all(['law-worker.js','india-courts.bin','law-topics.json'].map(file=>fetch('./'+file)))
    if(!script.ok||!pack.ok||!topics.ok)throw Error()
    const bytes=await pack.arrayBuffer(),map=await topics.json(),js=await script.text()
    if(stopped)return
    resource=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
    worker=new Worker(resource)
    worker.onerror=fail
    worker.onmessage=({data})=>{
      if(stopped)return
      if(data.error)return fail()
      if(!data.ready){
        if(data.id===request)results(data)
        return
      }
      checked=data.checked
      $('#law-meta').textContent=format(data.total)+' documents · 4 courts · Metadata checked '+checked+' · Partial coverage'
      coverage.innerHTML=Object.entries(data.stats).map(([region,s])=>{
        form.elements.namedItem('court').add(new Option(court(region),region))
        return '<p>'+esc(court(region))+' · '+format(s.count)+' documents · '+s.oldest+' to '+s.newest+' · '+format(s.tagged)+' with topic hints</p>'
      }).join('')+'<p>Search covers metadata, not full texts. Topic hints use keyword families from titles and available descriptions. Related records share topics or party terms. Bench counts use listed names and may be incomplete. A missing result says nothing about legal validity.</p>'+
      '<p>Indian Supreme Court Judgments and Indian High Court Judgments · Dattam Labs via AWS Open Data · CC BY 4.0. Adapted, deduplicated and tagged. <a href="./court-sources.txt" target="_blank" rel="noopener" id="law-credits">Source credits</a></p>'
      $('#law-credits').onclick=async event=>{
        event.preventDefault()
        const details=document.createElement('p')
        details.className='law-credits'
        coverage.append(details)
        $('#law-credits').hidden=true
        try{details.textContent=await (await fetch('./court-sources.txt')).text()}catch{details.textContent='Source credits unavailable.'}
      }
      ready=true
      form.querySelector('button').disabled=false
      saved()
      run(0,'',preset)
    }
    worker.postMessage({bytes,map},[bytes])
  }catch{fail()}
}
