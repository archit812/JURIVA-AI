import {esc} from './desk-text.js'
import {native,invoke} from './native.js'
import {citationList,searchTexts,summary} from './research-reader.js'

export function checks(root,selected,send,open){
  const drafts=selected()?.drafts||[]
  root.innerHTML='<h2>Citation check</h2><p>Paste INSC, SCR, AIR (SC), SCC or CNR references. Only exact identifiers in the local index can match. An unresolved citation may be outside coverage, mistyped or fabricated. A match identifies a record only. Check the judgment before relying on it.</p>'+
    '<select aria-label="Check a draft" '+(drafts.length?'':'hidden')+'><option value="">Use a saved draft…</option>'+
    drafts.map((d,i)=>'<option value="'+i+'">'+esc(d.title)+'</option>').join('')+'</select>'+
    '<textarea rows="5" maxlength="150000" aria-label="Citations" placeholder="2017 INSC 801"></textarea><button>Check citations</button>'+
    '<p role="status"></p><div class="citations"></div>'
  const [draft,input,button,status,out]=root.querySelectorAll('select,textarea,button,[role=status],.citations')
  draft.onchange=()=>{input.value=drafts[draft.value]?.text||'';input.oninput()}
  let version=0
  input.oninput=()=>{version++;out.replaceChildren();status.textContent=''}
  button.onclick=()=>{
    const refs=citationList(input.value)
    input.oninput()
    if(!refs.length){status.textContent='Enter a citation first.';return}
    const id=version
    status.textContent='Checking local index…'
    send(refs,hits=>{
      if(version!==id)return
      status.textContent=hits.length+' distinct references checked · up to 60 per check · later treatment unverified'
      for(const {citation,total,matches} of hits){
        const item=document.createElement('section')
        const label=document.createElement('strong')
        label.textContent=citation+' · '+(!total?'Unresolved':total===1?'Index match':total+' possible records · showing '+matches.length)
        item.append(label)
        const note=document.createElement('p')
        note.textContent=total?'Check the original paragraph and later treatment separately.':'Do not rely on this reference until the original is located.'
        item.append(note)
        for(const r of matches){
          const b=document.createElement('button')
          b.textContent=r[2]+' · '+r[1]
          b.onclick=()=>open(r[7])
          item.append(b)
        }
        out.append(item)
      }
    })
  }
}

export function legislation(root,{acts,links,materials},reader){
  root.innerHTML='<h2>Bare Acts</h2><p>Open an official PDF and search its text by section or phrase. These editions may omit amendments. Check commencement and the version applicable to your date.</p>'+
    '<div class="law-books"></div><h2>Versions and amendments</h2><p>Selected editions and amendment publications through the chosen date. Publication dates alone do not establish which law applied.</p>'+
    '<div class="law-filters"><select aria-label="Legislation series"></select><label>Through <input type="date" aria-label="Published through"></label></div>'+
    '<div class="law-books editions"></div><h2>Selected section references</h2><input aria-label="Filter section references" placeholder="Act or section number" maxlength="80"><p>Compare both texts and the BPR&amp;D table. A cross-reference does not imply identical wording or effect.</p><div class="law-links"></div>'
  function button(id,page,label){
    const b=document.createElement('button')
    const doc={key:'act:'+id,...acts[id]}
    b.textContent=label||doc.title
    if(!label){
      const detail=document.createElement('small')
      detail.textContent=doc.edition
      b.append(detail)
    }
    b.onclick=()=>reader.show(doc,page)
    return b
  }
  for(const id of Object.keys(acts))if(!acts[id].series)root.querySelector('.law-books').append(button(id,1))
  const series=root.querySelector('select'),cutoff=root.querySelector('input[type=date]'),editions=root.querySelector('.editions')
  const versions=[...Object.entries(acts).map(([id,d])=>({...d,key:'act:'+id})),
    ...Object.entries(materials).map(([id,d])=>({...d,key:'material:'+id}))].filter(d=>d.series).sort((a,b)=>b.date.localeCompare(a.date))
  const names=[...new Set(versions.map(v=>v.series))].sort()
  for(const name of names)series.add(new Option(name,name))
  function render(){
    editions.replaceChildren()
    for(const doc of versions.filter(d=>d.series===series.value&&(!cutoff.value||d.date<=cutoff.value))){
      const link=document.createElement('button')
      link.textContent=doc.date+' · '+doc.kind
      const sub=document.createElement('small')
      sub.textContent=doc.title
      link.append(sub)
      link.onclick=()=>reader.show(doc)
      editions.append(link)
    }
    if(!editions.children.length)editions.textContent='No edition indexed for this period.'
  }
  series.onchange=cutoff.oninput=render
  series.value='Insolvency and Bankruptcy Code'
  render()
  const filter=root.querySelector('[aria-label="Filter section references"]')
  filter.oninput=()=>{
    const words=filter.value.toLowerCase().replace(/§|section/g,'').trim().split(/\s+/)
    for(const row of root.querySelectorAll('.law-links>div'))row.hidden=!words.every(w=>row.dataset.ref.includes(w))
  }
  for(const [old,num,p,next,section,q,source] of links){
    const row=document.createElement('div')
    row.dataset.ref=[old,num,next,section].join(' ').toLowerCase()
    row.append(button(old,p,old+' § '+num),button(next,q,next+' § '+section),button(next+'map',source,'Table · p. '+source))
    root.querySelector('.law-links').append(row)
  }
}

export function texts(root,reader){
  root.innerHTML='<h2>Opened texts</h2><p>Search readable PDFs opened or indexed this session. Older texts drop out after 60 PDFs or 12 million characters. Closing research clears the texts. Meaning search uses the English model on this Mac.</p><div></div>'
  const docs=[...reader.shelf.values()]
  const list=root.lastChild
  for(const doc of docs){
    const b=document.createElement('button')
    b.textContent=doc.title
    b.onclick=()=>reader.show(doc)
    list.append(b)
  }
  if(!docs.length){list.textContent='Open a judgment or Act in the Mac app to begin.';return}
  const form=document.createElement('div')
  root.insertBefore(form,list)
  return searchTexts(form,()=>[...reader.shelf.values()],reader.show)
}

export function webResearch(root,{web},selected,save,reader){
  root.innerHTML='<h2>Web research</h2><p>Check public records and regulatory updates directly. Sites receive your browsing activity. Keep case details out of searches. '+(native?'Select text and choose Review reference to bring it back here.':'Sites open in a new tab. Paste a reference below.')+'</p>'+
    '<label>Research jurisdiction <select data-region><option value="in">India</option><option value="us">US federal</option><option value="ew">England &amp; Wales</option></select></label>'+
    '<form class="text-query"><input aria-label="Public web query"  required maxlength="280" placeholder="Public keywords only"><select aria-label="Search scope"><option value="official">Official Indian sites</option><option value="all">All sites</option></select><button>Search web</button></form>'+
    '<p>DuckDuckGo receives the typed query. The official filter adds government and court domains.</p>'+
    '<div class="law-books"></div><p role="status"></p><div data-memo hidden><p>Research preview · Local counsel review pending. Verify scope and currency before relying on a source.</p><button>Create research memo in Drafts</button></div><details class="web-side"><summary>Read alongside a draft or opened source</summary><select aria-label="Reference document"></select><pre></pre></details><form class="web-reference">'+
    '<label>Title<input required maxlength="180"></label><label>Public HTTPS link<input type="url" required maxlength="1000"></label>'+
    '<label>Source excerpt<textarea rows="4" maxlength="12000"></textarea></label><div></div><button class="primary">Save web reference</button><p role="status"></p></form>'
  const [links,status,form]=root.querySelectorAll('.law-books,[role=status],.web-reference')
  const side=root.querySelector('.web-side'),select=side.querySelector('select')
  const choices=[...(selected()?.drafts||[]),...[...reader.shelf.values()].map(d=>({title:d.title,text:d.pages.join('\n\n')}))]
  choices.forEach((d,i)=>select.add(new Option(d.title,i)))
  select.onchange=()=>{side.querySelector('pre').textContent=choices[select.value]?.text||'Open a readable PDF or choose a case with drafts first.'}
  select.onchange()
  const [title,url,excerpt]=form.elements
  const message=form.lastChild
  const clear=summary(form.querySelector('div'),()=>excerpt.value,selected())
  let active=true,opening=false
  form.oninput=()=>{clear();message.textContent=''}
  const webForm=root.querySelector('.text-query')
  webForm.onsubmit=e=>{
    e.preventDefault()
    const q=webForm.querySelector('input').value.trim()
    if(!q)return
    const query=q+(webForm.querySelector('select').value==='official'?' ('+filters[region.value]+')':'')
    browse(web.findIndex(([,url])=>url==='https://duckduckgo.com/'),query)
  }
  async function browse(index,query){
    const start=new URL(web[index][1])
    if(query)start.searchParams.set('q',query)
    if(!native){window.open(start.href,'_blank','noopener,noreferrer');return}
    if(opening)return
    if((title.value||url.value||excerpt.value)&&!window.confirm('A new selection will replace the unsaved web reference. Continue?'))return
    opening=true
    status.textContent='Research window open · review or close it to return'
    try{
      const ref=await invoke('research_web',{index,query})
      if(!active)return
      status.textContent=''
      if(!ref)return
      form.oninput()
      title.value=ref.title.slice(0,180)
      url.value=ref.url
      excerpt.value=ref.text
      title.focus()
    }catch(e){status.textContent=e.message}
    finally{opening=false}
  }
  const region=root.querySelector('[data-region]'),memo=root.querySelector('[data-memo]')
  const filters={in:'site:gov.in OR site:nic.in',us:'site:uscode.house.gov OR site:supremecourt.gov',ew:'site:legislation.gov.uk OR site:caselaw.nationalarchives.gov.uk'}
  const sources=()=>web.filter(([,url,area='in'])=>area===region.value&&url!=='https://duckduckgo.com/')
  region.onchange=()=>{
    links.replaceChildren()
    memo.hidden=region.value==='in'
    status.textContent=''
    webForm.querySelector('option').textContent=memo.hidden?'Official Indian sites':'Selected official sites'
    web.forEach(([name,url,area='in'],index)=>{
      if(area!==region.value&&url!=='https://duckduckgo.com/')return
      const b=document.createElement('button')
      b.textContent=name
      b.onclick=()=>browse(index)
      links.append(b)
    })
  }
  region.onchange()
  memo.querySelector('button').onclick=async({currentTarget:button})=>{
    const c=selected()
    if(!c){status.textContent='Choose a case to create a draft.';return}
    const title=region.selectedOptions[0].textContent+' · Research memo'
    const scope=region.value==='us'?'Federal court and circuit\nCode title and section':'Court and neutral citation\nTerritorial extent and commencement'
    const text=[title,'Working notes · Local counsel review pending','Question and material facts',scope,
      'Chronology and evidence','Authorities and later treatment',...sources().map(([name,url])=>name+' · '+url),
      'Conflicting authorities and unresolved issues','Local reviewer and review date'].join('\n\n')
    button.disabled=true
    try{
      await save(c,{drafts:[{id:crypto.randomUUID(),title,text},...(c.drafts||[])]})
      status.textContent='Memo saved in Drafts · '+c.title
    }catch(e){status.textContent=e.message}
    finally{button.disabled=false}
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const c=selected()
    if(!c){message.textContent='Choose a case to save this reference.';return}
    let link
    try{link=new URL(url.value)}catch{}
    if(link?.protocol!=='https:'||link.username||link.password||link.href.length>1000||!title.value.trim()){
      message.textContent='Use a title and public HTTPS link without credentials.'
      return
    }
    const record={id:crypto.randomUUID(),title:title.value.trim(),source:link.href,text:['Web reference saved '+new Date().toISOString(),excerpt.value.trim()].join('\n')}
    e.submitter.disabled=true
    try{
      await save(c,{research:[record,...(c.research||[])]})
      message.textContent='Saved to '+c.title
      form.reset()
      clear()
    }catch(error){message.textContent=error.message}
    finally{e.submitter.disabled=false}
  }
  return ()=>{active=false;clear()}
}

export function library(root,{acts,materials,reports},reader){
  const entries=[]
  for(const [id,doc] of Object.entries(acts)){
    const category=doc.kind==='Amendment'?'Amendments':id==='notification'?'Notifications':id.endsWith('map')?'Section tables':id==='MRC'?'State Acts':'Central Acts'
    entries.push({key:'act:'+id,category,id,...doc})
  }
  for(const [id,doc] of Object.entries(materials))entries.push({key:'material:'+id,...doc})
  for(const [id,doc] of Object.entries(reports))entries.push({key:'report:'+id,category:'Law Commission',...doc})
  root.innerHTML='<h2>Source library</h2><p>Search titles, references and editions on this device. Open a PDF to read the original. Coverage is selective. Check for amendments and later decisions.</p>'+
    '<div class="law-filters"><input type="search" aria-label="Find a source" placeholder="Title, reference or year" maxlength="160">'+
    '<select aria-label="Source type"><option value="">All sources</option></select></div>'+
    '<p role="status"></p><div class="law-books"></div><button>Show more</button>'
  const [input,filter,status,list,more]=root.querySelectorAll('input,select,[role=status],.law-books,button')
  for(const name of [...new Set(entries.map(x=>x.category))].sort())filter.add(new Option(name,name))
  const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{M}\d]+/gu,' ').trim()
  const text=entries.map(d=>normalize([d.category,d.id,d.title,d.edition].join(' ')))
  let hits,offset
  function append(){
    for(const doc of hits.slice(offset,offset+18)){
      const button=document.createElement('button'),detail=document.createElement('small')
      button.textContent=doc.title
      detail.textContent=doc.edition
      button.append(detail)
      button.onclick=()=>reader.show(doc)
      list.append(button)
    }
    offset+=18
    more.hidden=offset>=hits.length
  }
  function search(){
    const terms=normalize(input.value).split(' ')
    hits=entries.filter((d,i)=>(!filter.value||filter.value===d.category)&&terms.every(t=>text[i].includes(t)))
    status.textContent=hits.length+' PDF links'+(filter.value==='Law Commission'?
      ' · Reports 1–287 and 289. No entry for 288 in the source list. Some reports have multiple parts or languages.':'')
    list.replaceChildren()
    offset=0
    append()
  }
  input.oninput=filter.onchange=search
  more.onclick=append
  search()
}
