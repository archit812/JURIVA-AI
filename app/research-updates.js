import {invoke} from './native.js'

const providers={sebi:'SEBI · notices and orders',nclat:'NCLAT · insolvency appeals',nclt:'NCLT · insolvency orders',
  ibc:'IBBI · Code and amendments',regulations:'IBBI · regulations',circulars:'IBBI · circulars'}
const clean=s=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim()

// Never insert remote HTML into the webview or follow an arbitrary feed URL.
export function parseUpdates(provider,text){
  const items=[]
  if(provider==='sebi'){
    if(/<!DOCTYPE/i.test(text))throw Error('Unexpected feed format.')
    const xml=new DOMParser().parseFromString(text,'application/xml')
    for(const item of xml.querySelectorAll('rss channel item')){
      const get=k=>item.querySelector(k)?.textContent.trim()||''
      const title=get('title')
      let url
      try{url=new URL(get('link'))}catch{continue}
      if(title&&url.origin==='https://www.sebi.gov.in'&&!url.username&&!url.password)
        items.push({title,url:url.href,edition:'SEBI · '+get('pubDate')})
    }
  }else{
    const kind=['nclt','nclat'].includes(provider)?'order':'legalframwork'
    for(const row of text.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
      const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1])
      const match=row[1].match(/\bhref\s*=\s*["']?(?:https:\/\/(?:www\.)?ibbi\.gov\.in)?\/+uploads\/(order|legalframwork)\/([A-Za-z0-9_-]{1,110})\.pdf(?=["'\s>])/i)
      if(!match||match[1]!==kind||cells.length<3)continue
      const title=clean(cells[2].split(/<img/i)[0]),date=clean(cells[1])
      if(!title||!/\d{4}/.test(date))continue
      const id=match[2],url='https://ibbi.gov.in/uploads/'+kind+'/'+id+'.pdf'
      items.push({key:'ibbi:'+kind+':'+id,url,title,edition:providers[provider]+' · '+date})
    }
  }
  if(!items.length)throw Error('No readable listings. The page may be empty or its format may have changed.')
  return items.slice(0,200)
}

export function catalogueChanges(xml,folders,snapshot){
  if(/<!DOCTYPE/i.test(xml))throw Error('Unexpected archive format.')
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.querySelector('IsTruncated')?.textContent!=='false')throw Error('Incomplete archive listing.')
  const modified=new Map()
  for(const item of doc.querySelectorAll('Contents')){
    const key=item.querySelector('Key')?.textContent.match(/^metadata\/parquet\/(.+)\/metadata\.parquet$/)
    const date=item.querySelector('LastModified')?.textContent
    if(key&&date&&Number.isFinite(Date.parse(date)))modified.set(key[1],date.slice(0,10))
  }
  if(!modified.size)throw Error('No archive dates available.')
  return {missing:folders.filter(k=>!modified.has(k)),changed:folders.filter(k=>modified.get(k)>=snapshot),
    extra:[...modified.keys()].filter(k=>!folders.includes(k)),latest:[...modified.values()].sort().pop()}
}

export function watchSources(root,courts,snapshot){
  const check=document.createElement('button'),status=document.createElement('p'),details=document.createElement('div')
  check.textContent='Check court archive updates'
  status.setAttribute('role','status')
  status.textContent='Compares publication dates for the offline court index. No search terms are sent.'
  root.prepend(check,status,details)
  check.onclick=async()=>{
    check.disabled=true
    status.textContent='Comparing public archive listings…'
    const checks=await Promise.allSettled(['sc-index','hc-index'].map(async key=>{
      const folders=key==='sc-index'?Array.from({length:77},(_,i)=>'year='+(1950+i)):Object.keys(courts)
      const buffer=await invoke('research_data',{key,page:1})
      return catalogueChanges(new TextDecoder().decode(buffer),folders,snapshot)
    }))
    if(!root.isConnected)return
    const now=new Date().toLocaleString()
    const complete=checks.every(r=>r.status==='fulfilled')
    if(complete)details.replaceChildren()
    status.textContent=complete?'Checked '+now+' · Load a court year for newer metadata. The offline index is unchanged.':
      'Incomplete check at '+now+'. Previous results may be stale. Try again.'
    if(complete)checks.forEach(({value},i)=>{
      const p=document.createElement('p')
      p.textContent=(i?'High Courts · 2024':'Supreme Court')+' · latest archive file '+value.latest+
        ' · '+value.changed.length+' possibly updated · '+value.missing.length+' missing · '+value.extra.length+' additional partitions'
      if(value.changed.length||value.missing.length||value.extra.length)
        p.textContent+=' · '+[...value.changed,...value.missing,...value.extra].map(key=>courts[key]?courts[key]+' '+key.split('bench=')[1]:key).join(', ')
      details.append(p)
    })
    check.disabled=false
  }
}

export function updates(root,reader,selected,save,cache){
  root.innerHTML='<h2>Official updates</h2><p>Fetch a public listing from SEBI or IBBI. Filtering stays on this device. Coverage is limited to the displayed feed or page.</p>'+
    '<div class="law-filters"><select aria-label="Update source"></select><button>Check now</button>'+
    '<input type="search" placeholder="Filter this page" aria-label="Filter updates" maxlength="120">'+
    '<label><input type="checkbox"> Refresh hourly while open</label></div>'+
    '<p role="status"></p><div class="law-books"></div><div class="law-nav"><button>Previous</button><button>Next page</button></div>'
  const [source,refresh,query,auto,status,list,prev,next]=root.querySelectorAll('select,button,input,[role=status],.law-books')
  Object.entries(providers).forEach(([key,name])=>source.add(new Option(name,key)))
  const nav=prev.parentNode
  let page=1,id=0,timer,busy=false
  const current=()=>source.value+'-'+page
  function render(error=''){
    const snapshot=cache.get(current())
    const items=snapshot?.items||[]
    nav.hidden=source.value==='sebi'
    refresh.disabled=busy
    prev.disabled=busy||page===1
    next.disabled=busy||page>=1000||!items.length
    const hits=items.filter(item=>(item.title+' '+item.edition).toLowerCase().includes(query.value.trim().toLowerCase()))
    status.textContent=(busy?'Checking… ':error?error+' ':'')+(snapshot?
      'Last successful check '+snapshot.at.toLocaleString()+' · Page '+page+' · '+hits.length+' of '+items.length+' entries':
      'No successful check for page '+page+'.')
    list.replaceChildren()
    for(const item of hits){
      const card=document.createElement('div'),open=document.createElement('button'),detail=document.createElement('small')
      open.textContent=item.title
      detail.textContent=item.edition
      open.append(detail)
      open.onclick=async()=>{
        if(item.key)return reader.show(item)
        try{await invoke('research_web',{index:6,article:item.url})}
        catch(e){status.textContent=e.message}
      }
      card.append(open)
      const c=selected()
      if(c){
        const keep=document.createElement('button')
        keep.disabled=!!c.research?.some(r=>r.source===item.url)
        keep.textContent=keep.disabled?'Saved':'Save reference'
        keep.onclick=async()=>{
          if(selected()!==c)return
          keep.disabled=true
          const record={id:crypto.randomUUID(),title:item.title.slice(0,180),source:item.url,text:[item.edition,item.title,item.url].join('\n')}
          try{await save(c,{research:[record,...(c.research||[])]});keep.textContent='Saved'}
          catch(e){status.textContent=e.message;keep.disabled=false}
        }
        card.append(keep)
      }
      list.append(card)
    }
  }
  async function load(){
    if(busy)return
    const key=source.value,token=++id
    busy=true
    render()
    try{
      const bytes=await invoke('research_data',{key,page})
      if(id!==token)return
      const items=parseUpdates(key,new TextDecoder().decode(bytes))
      if(cache.size>=30)cache.delete(cache.keys().next().value)
      cache.set(current(),{items,at:new Date()})
      busy=false
      render()
    }catch(e){if(id===token){busy=false;render('Update failed. '+e.message)}}
  }
  source.onchange=()=>{id++;busy=false;page=1;query.value='';render();if(auto.checked)load()}
  refresh.onclick=load
  query.oninput=()=>render()
  prev.onclick=()=>{page--;load()}
  next.onclick=()=>{page++;load()}
  auto.onchange=()=>{
    clearInterval(timer)
    if(auto.checked){load();timer=setInterval(load,3600000)}
  }
  render()
  return ()=>{id++;clearInterval(timer)}
}
