import {esc} from './desk-text.js'
import {native,invoke} from './native.js'
import {citationList,searchTexts,summary} from './research-reader.js'

export function checks(root,selected,send,open){
  const drafts=selected()?.drafts||[]
  root.innerHTML='<h2>Citation check</h2><p>Paste INSC, SCR, AIR (SC), SCC or CNR references. Only exact identifiers in the local index can match. An unresolved citation may be outside coverage. Check the judgment before relying on it.</p>'+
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

export function legislation(root,{acts,links},reader){
  root.innerHTML='<h2>Bare Acts</h2><p>Open an official PDF and search its text by section or phrase. These editions may omit amendments. Check commencement and the version applicable to your date.</p>'+
    '<div class="law-books"></div><h2>Selected section references</h2><p>Compare both texts and the BPR&amp;D table. A cross-reference does not imply identical wording or effect.</p><div class="law-links"></div>'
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
  for(const id of Object.keys(acts))root.querySelector('.law-books').append(button(id,1))
  for(const [old,num,p,next,section,q,source] of links){
    const row=document.createElement('div')
    row.append(button(old,p,old+' § '+num),button(next,q,next+' § '+section),button(next+'map',source,'Table · p. '+source))
    root.querySelector('.law-links').append(row)
  }
}

export function texts(root,reader){
  root.innerHTML='<h2>Opened texts</h2><p>Search the six most recent readable PDFs in this research session. Closing research clears the texts. Meaning search uses the English model on this Mac.</p><div></div>'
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

export function webResearch(root,{web},selected,save){
  root.innerHTML='<h2>Web research</h2><p>Check public records and regulatory updates directly. Sites receive your browsing activity. Keep case details out of searches. '+(native?'Select text and choose Review reference to bring it back here.':'Sites open in a new tab. Paste a reference below.')+'</p>'+
    '<div class="law-books"></div><p role="status"></p><form class="web-reference">'+
    '<label>Title<input required maxlength="180"></label><label>Public HTTPS link<input type="url" required maxlength="1000"></label>'+
    '<label>Source excerpt<textarea rows="4" maxlength="12000"></textarea></label><div></div><button class="primary">Save web reference</button><p role="status"></p></form>'
  const [links,status,form]=root.querySelectorAll('.law-books,[role=status],form')
  const [title,url,excerpt]=form.elements
  const message=form.lastChild
  const clear=summary(form.querySelector('div'),()=>excerpt.value)
  let active=true,opening=false
  form.oninput=()=>{clear();message.textContent=''}
  web.forEach(([name,start],index)=>{
    const b=document.createElement('button')
    b.textContent=name
    b.onclick=async()=>{
      if(!native){window.open(start,'_blank','noopener,noreferrer');return}
      if(opening)return
      if((title.value||url.value||excerpt.value)&&!window.confirm('A new selection will replace the unsaved web reference. Continue?'))return
      opening=true
      status.textContent='Research window open · review or close it to return'
      try{
        const ref=await invoke('research_web',{index})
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
    links.append(b)
  })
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
    const category=id==='notification'?'Notifications':id.endsWith('map')?'Section tables':id==='MRC'?'State Acts':'Central Acts'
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
