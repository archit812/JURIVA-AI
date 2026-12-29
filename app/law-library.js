import {esc} from './desk-text.js'
import {icon} from './icons.js'
import {invoke,native} from './native.js'
import {createReader,laterMentions} from './research-reader.js'
import {updates,watchSources} from './research-updates.js'
import {checks,legislation,library,texts,webResearch} from './research-tools.js'

const court=region=>({
  India:'Supreme Court of India',Delhi:'Delhi High Court',Gauhati:'Gauhati High Court',
  'Bombay at Goa':'Bombay High Court at Goa'
})[region]||'High Court of '+region
const format=n=>n.toLocaleString('en-IN')
const citation=r=>[r[4],r[3],r[5]].filter(Boolean).join(' · ')
const source=r=>'https://indian-'+(r[0]==='India'?'supreme':'high')+'-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/'+r[7]
const title=r=>r[2].replace(/ versus /i,' v. ')
const fields=['q','mode','court','bench','judge','size','from','to']

export async function mountLaw(main,cases,origin,modal,persist,preset,acts=false){
  const scope=origin.slice(1)
  const locations={
    arghccis:'Itanagar',asghccis:'Guwahati',azghccis:'Aizawl',nlghccis:'Kohima',
    calcutta_appellate_side:'Kolkata · Appellate',calcutta_original_side:'Kolkata · Original',
    calcutta_circuit_bench_at_jalpaiguri:'Jalpaiguri',calcutta_circuit_bench_at_port_blair:'Port Blair',
    jammuhc:'Jammu',kashmirhc:'Srinagar',mphc_db_gwl:'Gwalior',mphc_db_ind:'Indore',mphc_db_jbp:'Jabalpur',
    hcaurdb:'Aurangabad',hcbgoa:'Goa',kolhcdb:'Kolhapur',newas:'Mumbai · Appellate',newos:'Mumbai · Original',
    newos_spl:'Mumbai · Special',testcase:'Nagpur',karhcdharwad:'Dharwad',karhckalaburagi:'Kalaburagi',
    karnataka_bng_old:'Bengaluru',hc_cis_mas:'Chennai',mdubench:'Madurai',jaipur:'Jaipur',
    rhcjodh240618:'Jodhpur',cisdb_16012018:'Prayagraj',cishclko:'Lucknow'
  }
  const locationOf=key=>locations[key.split('bench=')[1]?.split('/')[0]]
  const targets=cases.filter(c=>!c.archived&&(scope?c.id===scope:!c.confidential))
  const $=s=>main.querySelector(s)
  main.innerHTML='<div class="desk-top"><a class="path" href="#tool/research'+origin+'">'+icon('arrow-left')+'Saved material</a>'+
    (scope?'<a href="#case'+origin+'/research">Back to case</a>':'')+'</div>'+
    '<div class="research-body law-library"><div class="row"><h1>Indian courts</h1><button id="coverage">Coverage & sources</button></div>'+
    '<p id="law-meta">Opening local index…</p><div id="law-coverage" hidden></div>'+
    '<div class="law-modes" aria-label="Research tools"></div>'+
    '<form id="law-form"><div class="research-find"><label class="search">'+icon('search')+
    '<input type="search" name="q" aria-label="Search Indian courts" maxlength="240" placeholder="Party, citation, topic or question" autocomplete="off"></label>'+
    '<select name="mode" aria-label="Search method"><option value="smart">Smart search</option><option value="semantic">By meaning</option><option value="keyword">Keywords</option><option value="party">Party name</option><option value="citation">Citation or CNR</option></select>'+
    '<button class="primary" disabled>Search</button></div>'+
    '<div class="law-filters"><select name="court" aria-label="Court and jurisdiction"><option value="">All courts and jurisdictions</option></select>'+
    '<select name="bench" aria-label="Bench location" hidden><option value="">All locations</option></select>'+
    '<input name="judge" maxlength="120" placeholder="Judge or bench" aria-label="Judge or bench members">'+
    '<select name="size" aria-label="Listed judges"><option value="">Any bench</option><option value="1">1 listed judge</option><option value="2">2 listed judges</option><option value="3">3+ listed judges</option></select>'+
    '<label>From <input type="date" name="from"></label><label>To <input type="date" name="to"></label><button type="reset">Clear</button></div></form>'+
    (native?'<div class="law-filters" id="archive-controls"><label>Archive year <input aria-label="Archive year" type="number" min="1950" max="2026" value="2026"></label>'+
    '<button id="archive-load">Load court year</button><button hidden id="archive-stop">Use offline index</button>'+
    '<small role="status">Choose a court and location above. Only that selection and year go to AWS.</small></div>':'')+
    '<div class="law-saves"><select id="law-case" aria-label="Save to case"></select><button id="keep-query">Save search</button>'+
    '<select id="law-history" aria-label="Saved searches"></select><button id="remove-query">Remove</button></div>'+
    (native?'<div id="batch" class="law-filters"><button disabled>Index this page</button><small role="status">Download the visible PDFs for local full-text search. Public file IDs go to AWS.</small></div>':'')+
    '<section id="law-panel" hidden></section>'+
    '<div class="row"><p id="law-count" role="status"></p><button id="law-back" hidden>Back to results</button></div>'+
    '<div class="research-grid"><div><section class="find-list" aria-label="Court results"></section><div class="law-nav"></div></div>'+
    '<section class="reading" aria-label="Court record" hidden></section></div></div>'
  const form=$('#law-form'),list=$('.find-list'),reader=$('.reading'),count=$('#law-count')
  const target=$('#law-case'),history=$('#law-history'),back=$('#law-back')
  const selected=()=>targets.find(c=>c.id===target.value)
  const params=()=>Object.fromEntries(fields.map(k=>[k,form.elements.namedItem(k).value.trim()]))
  const label=p=>[p.q,p.court,p.archive?.slice(5,9),locations[p.bench],p.judge,p.size&&p.size+' listed',p.from,p.to].filter(Boolean).join(' · ')||'All records'
  const coverage=$('#law-coverage')
  $('#coverage').onclick=()=>{coverage.hidden=!coverage.hidden}
  $('.law-saves').hidden=!targets.length
  target.innerHTML=(!scope?'<option value="">Choose case to save…</option>':'')+
    targets.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.title)+'</option>').join('')
  let worker,resource,checked,request=0,ready=false,stopped=false,page=0,related='',current,previous
  const pdf=createReader(selected,save),panel=$('#law-panel'),tabs=$('.law-modes')
  const modes=['Courts','Citation check','Bare Acts','Opened texts','Web research','Source library',...(native?['Official updates']:[])]
  const cache=new Map()
  let batch,visibleRows=[]
  if(native){
    const button=$('#batch button'),progress=$('#batch small')
    button.onclick=async()=>{
      if(batch){batch.abort();return}
      const docs=visibleRows.slice()
      batch=new AbortController()
      const {signal}=batch
      button.textContent='Stop indexing'
      let done=0,failed=0
      for(const row of docs){
        if(signal.aborted)break
        progress.textContent='Reading '+(done+1)+' of '+docs.length+'…'
        try{
          if(!await pdf.collect({key:row[7],courtRow:row.slice(0,9),title:title(row),citation:citation(row),date:row[1],url:source(row)},signal))failed++
        }catch{if(signal.aborted)break;failed++}
        done++
      }
      const available=docs.filter(r=>pdf.shelf.has(r[7])).length
      progress.textContent=(signal.aborted?'Stopped. ':'')+available+' of '+docs.length+' available in Opened texts · '+failed+' unreadable or unavailable.'
      button.textContent='Index this page'
      button.disabled=!visibleRows.length
      batch=null
    }
  }
  let offline,archiveWorker,archivePath='',offlineDate,offlineLabel,model,map,archiveSerial=0
  let catalogue,dispose,mode=0,pending,serial=0
  tabs.innerHTML=modes.map((name,i)=>'<button disabled aria-pressed="'+(i===0)+'">'+name+'</button>').join('')
  const courtSelect=form.elements.namedItem('court'),benchSelect=form.elements.namedItem('bench')
  function locationsForCourt(value=''){
    const options=Object.entries(catalogue?.courts||{}).filter(([,name])=>name===courtSelect.value)
    benchSelect.replaceChildren(new Option('All locations',''))
    benchSelect.hidden=options.length<2
    for(const [path] of options)benchSelect.add(new Option(locationOf(path)||courtSelect.value,path.split('bench=')[1]))
    if(value)benchSelect.value=value
  }
  function switchTo(index){
    dispose?.()
    dispose=pending=null
    panel.replaceChildren()
    mode=index
    Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
    if(native)$('#batch').hidden=$('#archive-controls').hidden=index!==0
    if(index!==0)batch?.abort()
    for(const el of [form,count.parentNode,$('.research-grid'),history,$('#keep-query')])el.hidden=index!==0
    $('#remove-query').hidden=index!==0||history.value===''
    panel.hidden=index===0
    if(index===1)checks(panel,selected,(checks,receive)=>{
      pending=receive
      worker.postMessage({checks,id:++serial})
    },key=>{
      switchTo(0)
      clearFilters()
      run(0,'',key)
    })
    if(index===5)library(panel,catalogue,pdf)
    if(index===2)legislation(panel,catalogue,pdf)
    if(index===3)dispose=texts(panel,pdf)
    if(index===4)dispose=webResearch(panel,catalogue,selected,save,pdf)
    if(index===6)dispose=updates(panel,pdf,selected,save,cache)
  }
  Array.from(tabs.children).forEach((b,i)=>b.onclick=()=>{if(i!==mode)switchTo(i)})
  main.closeSearch=()=>{
    stopped=true
    batch?.abort()
    archiveWorker?.terminate()
    offline?.terminate()
    worker?.terminate()
    if(resource)URL.revokeObjectURL(resource)
    dispose?.()
    pdf.clear()
  }
  function saved(){
    const c=selected(),saved=c?.courtSearches||[]
    history.innerHTML='<option value="">Saved searches ('+saved.length+')</option>'+saved.map((s,i)=>'<option value="'+i+'">'+esc(label(s))+'</option>').join('')
    history.disabled=!saved.length
    $('#keep-query').disabled=!c||!ready
    $('#remove-query').hidden=true
    if(current)display(current)
  }
  target.onchange=()=>{saved();if([1,4,6].includes(mode))switchTo(mode)}
  saved()
  async function save(c,changes){
    const updated=await persist({...c,...changes})
    if(!stopped){Object.assign(c,updated);saved()}
  }
  $('#keep-query').onclick=async()=>{
    const c=selected(),query=params()
    if(!c||!valid(query))return
    if(archivePath)query.archive=archivePath
    const existing=c.courtSearches||[]
    if(existing.some(q=>q.archive===query.archive&&fields.every(k=>(q[k]||'')===query[k])))return message('Already saved in this case.')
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
    const goa=item.court==='Bombay at Goa'
    if(goa)courtSelect.value='Bombay'
    locationsForCourt(goa?'hcbgoa':item.bench)
    if(archivePath!==(item.archive||'')){
      ++request
      useOffline()
      if(item.archive){
        if(native)$('#archive-controls input').value=item.archive.slice(5,9)
        message('This search used an online archive. Load the selected court year to run it.')
        list.replaceChildren()
        $('.research-grid .law-nav').replaceChildren()
        current=null
        visibleRows=[]
        if(native)$('#batch button').disabled=true
        reader.hidden=true
        return
      }
    }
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
    batch?.abort()
    page=index
    related=near
    back.hidden=!related
    message('Searching…')
    worker.postMessage({...query,id:++request,page,related,open})
  }
  function useOffline(){
    ++archiveSerial
    archiveWorker?.terminate()
    archiveWorker=null
    archivePath=''
    worker=offline
    checked=offlineDate
    if(offlineLabel)$('#law-meta').textContent=offlineLabel
    if(native){
      $('#archive-load').disabled=!ready
      $('#archive-stop').hidden=true
      $('#archive-controls small').textContent='Choose a court and location above. Only that selection and year go to AWS.'
    }
  }
  if(native){
    const load=$('#archive-load'),stop=$('#archive-stop'),status=$('#archive-controls small')
    load.disabled=true
    stop.onclick=()=>{useOffline();run()}
    load.onclick=async()=>{
      const year=$('#archive-controls input').value,region=courtSelect.value
      const paths=Object.keys(catalogue.courts).filter(k=>catalogue.courts[k]===region)
      const folder=paths.length===1?paths[0]:paths.find(k=>k.endsWith('bench='+benchSelect.value))
      if(!/^\d{4}$/.test(year)||year<'1950'||year>'2026'||!region||region!=='India'&&!folder){
        status.textContent='Choose a court, a location if listed, and a year from 1950 to 2026.'
        return
      }
      useOffline()
      run()
      const serial=archiveSerial,path=folder?folder.replace('2024',year):'year='+year
      load.disabled=true
      stop.hidden=false
      status.textContent='Requesting metadata from AWS…'
      const failed=()=>{
        if(stopped||serial!==archiveSerial)return
        useOffline()
        status.textContent='Archive unavailable or unreadable. The offline snapshot is still active.'
        run()
      }
      try{
        const file=await invoke('research_data',{key:path,page:1})
        if(stopped||serial!==archiveSerial)return
        status.textContent='Indexing court year…'
        const w=archiveWorker=new Worker(resource)
        w.onerror=failed
        w.onmessage=({data})=>{
          if(!data.archive)return failed()
          if(stopped||serial!==archiveSerial)return
          worker=w
          archivePath=path
          checked=new Date().toISOString().slice(0,10)
          w.onmessage=event=>event.data.error?failed():offline.onmessage(event)
          $('#law-meta').textContent=[court(region),locationOf(path),year,format(data.total)+' records',data.first+' to '+data.last,'Fetched '+checked].filter(Boolean).join(' · ')
          status.textContent='Search and citation checks use only this archive. '+data.excluded+' rows excluded. PDF availability unconfirmed.'
          load.disabled=false
          run()
        }
        w.postMessage({file,path,region,model,map},[file])
      }catch{failed()}
    }
  }
  form.onsubmit=e=>{e.preventDefault();run()}
  function clearFilters(){
    for(const k of fields)form.elements.namedItem(k).value=k==='mode'?'smart':''
    locationsForCourt()
    history.value=''
    $('#remove-query').hidden=true
  }
  form.onreset=e=>{e.preventDefault();useOffline();clearFilters();run()}
  form.onchange=e=>{if(e.target===courtSelect||e.target===benchSelect)useOffline();if(e.target===courtSelect)locationsForCourt();if(e.target.name!=='q')run()}
  form.elements.namedItem('q').onsearch=()=>run()
  back.onclick=()=>run(previous||0)
  function display(row){
    current=row
    reader.hidden=false
    const [region,date,,,,,judge,key,tags]=row
    const c=selected(),already=c?.research?.some(r=>r.courtKey===key)
    for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===key))
    reader.innerHTML='<div class="row"><span>'+icon('book')+esc([court(region),locationOf(key)].filter(Boolean).join(' · '))+'</span><span>'+esc(date)+'</span></div>'+
      '<h2>'+esc(title(row))+'</h2><p>'+esc(citation(row))+'</p>'+
      '<div class="law-bench"><em>Judges listed in source</em>'+esc(judge||'Unavailable')+'</div>'+
      (tags.length?'<p>Topic hints · '+esc(tags.join(' · '))+'</p>':'')+
      (row[9]?.length?'<p>Matching metadata · '+esc(row[9].join(' · '))+'</p>':'')+
      '<div class="reference"><em>Later treatment unknown</em>Check the original document and subsequent decisions before relying on this result.</div>'+
      '<div class="row">'+(native?'<button id="law-open">Open PDF</button>':'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(source(row))+'">Open PDF</a>')+
      '<button id="law-similar">Related records</button>'+
      (targets.length?'<button class="primary" id="law-save" '+(c&&!already?'':'disabled')+'>'+(already?'Saved to case':'Save to case')+'</button>':'')+
      '</div><p>Open PDF requests this public document from the AWS archive. Search terms stay on this device.</p>'
    if(native)$('#law-open').onclick=()=>pdf.show({key,courtRow:row.slice(0,9),title:title(row),citation:citation(row),date,url:source(row)})
    if(native){
      const mentions=document.createElement('button')
      mentions.textContent='Check opened judgments for mentions'
      mentions.onclick=()=>{
        const hits=laterMentions(row,pdf.shelf.values())
        const results=document.createElement('div')
        results.className='passage-hits'
        const status=document.createElement('p')
        status.textContent=hits.length?hits.length+' possible mentions · inspect the surrounding text.':
          'No matching citation found in later opened texts. Coverage is limited to recognized formats and readable pages.'
        results.append(status)
        for(const hit of hits.slice(0,50)){
          const b=document.createElement('button')
          b.textContent=hit.doc.title+' · p. '+hit.page+' · '+hit.term
          b.onclick=()=>pdf.show(hit.doc,hit.page,hit.term)
          results.append(b)
        }
        mentions.replaceWith(results)
      }
      reader.append(mentions)
    }
    for(const item of c?.research||[]){
      if(item.evidence?.prior!==key)continue
      const assessment=document.createElement('p')
      assessment.textContent='Lawyer assessment · '+item.evidence.treatment+' · '+item.title+' · p. '+item.evidence.page
      if(native&&item.evidence.courtRow){
        const r=item.evidence.courtRow,open=document.createElement('button')
        open.textContent='Inspect cited passage'
        open.onclick=()=>pdf.show({key:r[7],title:title(r),citation:citation(r),date:r[1],courtRow:r,url:source(r)},item.evidence.page,item.evidence.excerpt,item.evidence.digest)
        assessment.append(' ',open)
      }
      reader.append(assessment)
    }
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
          const entry={id:crypto.randomUUID(),courtKey:key,courtRow:row.slice(0,9),decisionDate:date,title:title(row).slice(0,180),source:citation(row),text:text+(note?'\n\n'+note:'')}
          await save(c,{research:[entry,...(c.research||[])]})
          if(!stopped)document.querySelector('#dialog-title')?.closest('dialog')?.close()
        })
    }
  }
  function results({rows,count:total,concepts,nearby}){
    message(format(total)+(related?' related by topic or party terms':total===1?' result':' results')+
      (!related&&concepts.length?' · Topic hints: '+concepts.join(', '):'')+
      (!related&&params().mode==='semantic'?' · Metadata only'+(nearby.length?' · Also searched: '+nearby.join(', '):''):''))
    visibleRows=rows
    if(native&&!batch)$('#batch button').disabled=!rows.length
    reader.hidden=true
    current=null
    list.innerHTML=rows.map((r,i)=>'<button data-key="'+esc(r[7])+'" data-index="'+i+'"><span><strong>'+esc(title(r))+'</strong><em>'+
      esc(court(r[0]))+' · '+esc(r[1])+'</em><em>'+esc(r[4]||r[3]||r[5])+'</em></span>'+icon('chev-right')+'</button>').join('')||
      '<div class="no-records">No match in this snapshot. Try fewer filters or check other sources.</div>'
    list.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      display(rows[Number(b.dataset.index)])
      if(matchMedia('(max-width:780px)').matches)reader.scrollIntoView({block:'nearest'})
    }
    list.scrollTop=0
    if(rows.length)display(rows[0])
    if(preset?.evidence&&rows[0]?.[7]===preset.evidence.key&&native){
      const r=rows[0]
      pdf.show({key:r[7],courtRow:r.slice(0,9),title:title(r),citation:citation(r),date:r[1],url:source(r)},preset.evidence.page,preset.evidence.excerpt,preset.evidence.digest)
    }
    preset=null
    $('.research-grid .law-nav').innerHTML=total>20?'<button id="prev-results">Previous</button><span>Page '+(page+1)+' of '+format(Math.ceil(total/20))+'</span><button id="next-results">Next</button>':''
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
    archiveWorker?.terminate()
    offline?.terminate()
    worker?.terminate()
  }
  try{
    const [script,pack,topics,sources,reports]=await Promise.all(['law-worker.js','india-courts.bin','law-topics.json','law-sources.json','law-reports.json'].map(file=>fetch('./'+file)))
    if(!script.ok||!pack.ok||!topics.ok)throw Error()
    catalogue=await sources.json()
    catalogue.reports=await reports.json()
    map=await topics.json()
    const bytes=await pack.arrayBuffer(),js=await script.text()
    const engine=native?await (await fetch('./vendor/archive.js')).text():''
    if(stopped)return
    resource=URL.createObjectURL(new Blob([engine,'\n',js],{type:'text/javascript'}))
    offline=worker=new Worker(resource)
    worker.onerror=fail
    worker.onmessage=({data})=>{
      if(stopped)return
      if(data.error)return fail()
      if(data.checks){
        if(data.id===serial)pending?.(data.checks)
        return
      }
      if(!data.ready){
        if(data.id===request)results(data)
        return
      }
      model=data.model
      offlineDate=checked=data.checked
      // Restore decision dates for records saved by the initial index.
      for(const c of targets)for(const r of c.research||[]){
        if(r.courtKey&&data.dates[r.courtKey])r.decisionDate=data.dates[r.courtKey]
      }
      $('#law-meta').textContent=format(data.total)+' documents · '+Object.keys(data.stats).length+' courts · Metadata checked '+checked+' · Partial coverage'
      coverage.innerHTML=Object.entries(data.stats).sort(([a],[b])=>a.localeCompare(b)).map(([region,s])=>{
        form.elements.namedItem('court').add(new Option(court(region),region))
        return '<p>'+esc(court(region))+' · '+format(s.count)+' documents · '+s.oldest+' to '+s.newest+' · '+format(s.tagged)+' with topic hints</p>'
      }).join('')+'<p>Search covers metadata, not full texts. Topic hints use keyword families from titles and available descriptions. By meaning uses a limited legal vocabulary and words that occur in similar contexts across the index. Related records use these terms and uncommon title words. These suggestions can be unrelated. Bench counts use listed names and may be incomplete. A missing result says nothing about legal validity.</p>'+
      '<p>Indian Supreme Court Judgments and Indian High Court Judgments · Dattam Labs via AWS Open Data · CC BY 4.0. Adapted, deduplicated and tagged. <a href="./court-sources.txt" target="_blank" rel="noopener" id="law-credits">Source credits</a></p>'
      if(native)watchSources(coverage,catalogue.courts,checked)
      $('#law-credits').onclick=async event=>{
        event.preventDefault()
        const details=document.createElement('p')
        details.className='law-credits'
        coverage.append(details)
        $('#law-credits').hidden=true
        try{details.textContent=await (await fetch('./court-sources.txt')).text()}catch{details.textContent='Source credits unavailable.'}
      }
      offlineLabel=$('#law-meta').textContent
      ready=true
      if(native)$('#archive-load').disabled=false
      for(const b of tabs.children)b.disabled=false
      form.querySelector('button').disabled=false
      saved()
      const key=preset?.courtKey||preset?.evidence?.key
      const cached=preset?.courtRow||preset?.evidence?.courtRow
      if(acts){switchTo(2);run()}else if(key?.startsWith('ibbi:')&&preset?.evidence?.document){
        switchTo(6)
        if(native)pdf.show({...preset.evidence.document,key},preset.evidence.page,preset.evidence.excerpt,preset.evidence.digest)
        run()
      }else if(cached&&cached[7]===key){
        results({rows:[cached],count:1,concepts:[],nearby:[]})
        message('Saved reference · use Search for fresh results')
      }else if(/^(act|material|report):/.test(key)){
        const [kind,id]=key.split(':')
        const doc=catalogue[kind+'s'][id]
        if(doc){
          switchTo(kind==='act'?2:5)
          if(native)pdf.show({...doc,key},preset.evidence.page,preset.evidence.excerpt,preset.evidence.digest)
        }
        run()
      }else run(0,'',key)
    }
    const prior=[...new Set(targets.flatMap(c=>(c.research||[]).map(r=>r.courtKey).filter(Boolean)))]
    worker.postMessage({bytes,map,prior},[bytes])
  }catch{fail()}
}
