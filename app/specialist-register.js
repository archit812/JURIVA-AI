import {esc} from './desk-text.js'
import {field,select,pair} from './matter-forms.js'
import {readSource} from './document-reader.js'
import {pages} from './document-engine.js'
import {native,invoke} from './native.js'
import {plans,methods,compute,units,money,resultText,checkAllocation,chain} from './specialist-plans.js'
import {addTasks,schedule} from './specialist-schedule.js'

const label=f=>typeof f==='string'?f:f[0]
const records=c=>c.specialistEntries||[]
const source=(c,row)=>c.docs.find(d=>d.id===row.source)
const order=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')
const civilDatePattern=/^\d{4}-\d\d-\d\d$/
function checkDate(s){
  if(s&&(!civilDatePattern.test(s)||s.startsWith('0000-')||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s))throw Error('Check the date.')
}
function summary(c,row,forDraft=false){
  const plan=plans[row.area]
  return [
    row.title+' · '+row.stage,row.date&&plan.when+' · '+row.date,
    ...Object.entries(plan.fields).map(([k,f])=>row.values[k]&&label(f)+' · '+row.values[k]),
    resultText(row),!forDraft&&row.detail,row.source&&source(c,row)?.name+' · p. '+row.page
  ].filter(Boolean).join('\n')
}
function overview(area,rows){
  if(area==='property')return chain(rows)
  if(area==='estates'){
    const assets=new Map()
    for(const row of rows)assets.set(row.title.trim().toLowerCase().replace(/\s+/g,' '),row)
    return [...assets.values()].map(row=>row.title+' · '+checkAllocation(row,rows))
  }
  if(!methods[area]||rows.length<2||area==='family')return []
  const totals=new Map()
  for(const row of rows){
    const group=totals.get(row.currency)||{}
    const result=compute(area,row.values)
    if(area==='insolvency'){
      for(const key of ['claimed','admitted','paid'])result[key]=units(row.values[key])
    }
    for(const [key,n] of Object.entries(result))group[key]=(group[key]||0n)+n
    totals.set(row.currency,group)
  }
  return [...totals].map(([currency,group])=>'Total · '+currency+' · '+Object.entries(group).map(([k,n])=>k+' '+money(n)).join(' · '))
}
function editor(c,area,rows,modal,save,existing,seed={}){
  const plan=plans[area],old=existing||seed,calc=methods[area]
  function control([key,f]){
    const raw=old.values?.[key]||'',name='v_'+key
    if(typeof f==='string')return ['reply','query','request','objection','ground','response'].includes(key)?
      field(name,f,raw,'textarea'):field(name,f,raw)
    const [title,type]=f
    if(type.includes('|'))return select(name,title,raw,type.split('|'))
    return field(name,title,raw,'text','inputmode="decimal" required placeholder="0"')
  }
  function build(data){
    if(!data.title||!plan.stages.includes(data.stage))throw Error('Enter a name and select the status.')
    checkDate(data.date)
    const values=Object.fromEntries(Object.keys(plan.fields).map(k=>[k,data['v_'+k]||'']))
    const row={id:existing?.id||crypto.randomUUID(),area,title:data.title,stage:data.stage,date:data.date,detail:data.detail,
      values,currency:data.currency||'',source:data.source,page:data.source?Number(data.page):0}
    if(calc&&!/^[A-Z]{3}$/.test(row.currency))throw Error('Enter a three-letter uppercase currency code.')
    if(row.source&&(!Number.isInteger(row.page)||row.page<1||row.page>99999||!source(c,row)))throw Error('Choose the source page.')
    if(!row.source&&data.page)throw Error('Choose a source file or clear the page.')
    return row
  }
  const inputs=Object.entries(plan.fields).map(control)
  const groups=[]
  for(let i=0;i<inputs.length;i+=2)groups.push(inputs[i+1]?pair(inputs[i],inputs[i+1]):inputs[i])
  let shown=''
  modal(plan.name,field('title',plan.subject,old.title,'text','required autofocus')+
    pair(field('date',plan.when,old.date,'date'),select('stage','Status',old.stage,plan.stages))+
    (calc?field('currency','Currency · two decimal places',old.currency||'INR','text','pattern="[A-Z]{3}" required'):'')+
    groups.join('')+field('detail','Internal notes · excluded from register drafts',old.detail,'textarea')+
    pair(select('source','Supporting file',old.source,[['','None'],...c.docs.map(d=>[d.id,d.name])]),
      field('page','Page',old.page||'','number','min="1" max="99999"'))+
    (calc?'<p>'+esc(calc)+' Estimate only. Check assumptions, eligibility and applicable rules.</p><div class="plan-preview" role="status"></div><label class="row"><input name="checked" type="checkbox" required>I checked the figures and assumptions.</label>':''),
    'Save entry',async data=>{
      const row=build(data)
      if(calc&&(!data.checked||!shown||shown!==fingerprint(row)))throw Error('Review the updated calculation.')
      if(row.source&&row.page>(await pages(c,source(c,row))).length)throw Error('Page outside this file.')
      const all=records(c)
      if(!existing&&all.length>=1000)throw Error('This case already has 1,000 specialist entries.')
      return save({...c,specialistEntries:existing?all.map(r=>r.id===existing.id?row:r):[...all,row]})
    })
  function fingerprint(row){return JSON.stringify([row.values,row.currency,row.title,resultText(row),checkAllocation(row,rows)])}
  const form=document.querySelector('dialog[open] form')
  const {page,source:file}=form.elements
  file.onchange=()=>{page.value=file.value?'1':''}
  if(!calc)return
  function refresh(){
    const box=form.querySelector('.plan-preview'),confirm=form.elements.namedItem('checked')
    shown=''
    confirm.checked=false
    try{
      const row=build(Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()])))
      shown=fingerprint(row)
      box.textContent=[resultText(row),checkAllocation(row,rows)].filter(Boolean).join('\n')
    }catch(e){box.textContent=e.message}
    confirm.disabled=!shown
  }
  form.addEventListener('input',e=>{if(e.target.name!=='checked')refresh()})
  refresh()
}

// Keep page matching local, including scanned documents with saved OCR.
export function notice(text){
  const value=pattern=>text.match(pattern)?.[1]?.trim().slice(0,240)||''
  const date=value(/\b(?:reply by|respond by|due date|response due)\s*[:–-]?\s*(\d{4}-\d\d-\d\d|\d{1,2}[./-]\d{1,2}[./-]\d{4})/i)
  const parts=date.split(/[./-]/)
  const iso=parts[0].length===4?date:parts.reverse().map(s=>s.padStart(2,'0')).join('-')
  let valid=''
  try{checkDate(iso);valid=iso}catch{}
  return {title:value(/\b(?:notice (?:number|no\.?|reference)|reference|DIN\b)\s*[:#–-]?\s*([^\n\r]+)/i),date:valid,
    values:{issuer:value(/(?:issuer|issued by|authority)\s*[:–-]\s*([^\n\r]+)/i),
      period:value(/(?:tax period|assessment year|financial year)\s*[:–-]?\s*([^\n\r]+)/i),
      query:value(/(?:query|adjustment|show cause|question)\s*[:–-]\s*([^\n\r]+)/i)},
    detail:'Check the extracted fields against the notice. Numeric dates use day/month/year or ISO.'}
}
function search(root,c,area,run,valid,create,locate){
  const box=root.querySelector('.plan-search')
  if(!box)return
  const input=box.querySelector('input'),out=box.querySelector('section')
  let job=0
  async function perform(){
    const ticket=++job,live=()=>valid()&&ticket===job&&box.isConnected
    const terms=input.value.trim()
    if(!terms)throw Error('Enter search terms first.')
    out.textContent='Searching case files…'
    const matches=[]
    let skipped=0,limited=false
    const add=(rows,doc,record)=>{
      const hits=locate(rows,terms)
      if(hits.length===40)limited=true
      for(const {match,start,...hit} of hits){
        matches.push({doc,record,hit})
        if(matches.length===60)break
      }
    }
    for(const doc of c.docs){
      let rows
      try{rows=await pages(c,doc)}catch{skipped++;continue}
      if(!live())return
      if(!rows.length||rows.some(s=>!s?.trim()))skipped++
      add(rows,doc)
      if(matches.length>=60)break
    }
    for(const r of c.research||[]){
      if(matches.length>=60)break
      add([[r.title,r.source,r.text].filter(Boolean).join('\n')],null,r)
    }
    if(!live())return
    out.textContent=matches.length+' matches'+(limited||matches.length===60?' · limit reached, narrow your search':'')+(skipped?' · '+skipped+' files partly or fully unreadable. Check OCR.':'')
    for(const {doc,record,hit} of matches){
      const item=document.createElement('article')
      item.innerHTML='<strong>'+esc(doc?doc.name+' · p. '+hit.page:record.title)+'</strong><p>'+esc(hit.quote)+'</p>'
      if(doc){
        const ref={...hit,source:doc.id}
        button(item,'Open page',()=>run(()=>readSource(c,ref)))
        button(item,area==='tax'?'Read notice':'Use source',()=>run(async()=>{
          const seed=area==='tax'?notice((await pages(c,doc))[hit.page-1]):{detail:hit.quote}
          if(live())create({...seed,source:doc.id,page:hit.page})
        }))
      }else button(item,'Use citation',()=>create({detail:[record.title,record.source,hit.quote].filter(Boolean).join('\n')}))
      out.append(item)
    }
  }
  input.oninput=()=>{job++;out.replaceChildren()}
  const start=()=>run(()=>perform().catch(e=>{out.replaceChildren();throw e}))
  box.querySelector('button').onclick=start
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();start()}}
}
function button(root,text,handler){
  const b=document.createElement('button')
  b.type='button'
  b.textContent=text
  b.onclick=handler
  root.append(b)
  return b
}

export function mountRegister(root,c,area,{modal,run,store,valid,locate,draft}){
  const plan=plans[area],rows=records(c).filter(x=>x.area===area).sort(order)
  const open=!c.archived
  const totalsFor=group=>{
    if(group.length!==rows.length&&['property','estates'].includes(area))return ['Partial register. Check the full register for ownership and allocation gaps.']
    return overview(area,group)
  }
  const local={ip:'Search marks in saved files',tax:'Read a notice',arbitration:'Search awards and saved research',constitutional:'Search authorities and saved research'}[area]
  const save=async next=>{
    if(root.querySelector('fieldset').disabled)throw Error('Save your finding first.')
    await store(next)
    const section=document.querySelector('.specialist .plan')
    if(section&&section.dataset.area===area){section.open=true;section.scrollIntoView({block:'nearest'})}
  }
  const create=seed=>editor(c,area,rows,modal,save,null,seed)
  let visible=rows,draftButton
  root.dataset.area=area
  root.innerHTML=`<summary>${esc(plan.name)} <span>${rows.length} ${rows.length===1?'entry':'entries'}</span></summary>
    <fieldset><div class="plan-actions"></div>
    ${local&&open?`<div class="plan-search"><label>${esc(local)}<input maxlength="180" placeholder="Terms separated by commas" value="${area==='tax'?'notice,assessment,reply,DIN':''}"></label><button>Search case</button><section></section></div>`:''}
    <div class="plan-totals"></div><div class="plan-rows"></div></fieldset>`
  const actions=root.querySelector('.plan-actions'),list=root.querySelector('.plan-rows')
  if(open){
    button(actions,'Add entry',()=>create()).className='primary'
    button(actions,'Build schedule',()=>schedule(c,area,modal,save))
    draftButton=button(actions,'Draft · '+plan.output,()=>draft(plan,visible,()=>totalsFor(visible),r=>summary(c,r,true)))
    draftButton.disabled=!rows.length
    if(area==='ip'){
      const info=document.createElement('p')
      info.textContent='Search IP India in a private Mac window. Complete verification there, then copy public details into a new entry. Juriva sends no case fields.'
      button(actions,'Open IP India',()=>run(async()=>{
        if(!native)throw Error('Open the Mac app to search IP India.')
        await invoke('trademark_portal')
      }))
      actions.after(info)
    }
    if(area==='constitutional'||area==='arbitration')actions.insertAdjacentHTML('beforeend','<a href="#tool/research/'+esc(c.id)+'/courts">Search Indian courts</a>')
    search(root,c,area,run,valid,create,locate)
  }
  const totals=root.querySelector('.plan-totals')
  if(!rows.length){list.textContent=open?'Add the first entry or start from the review topics below.':'No entries saved.';return}
  const filter=document.createElement('input')
  filter.type='search'
  filter.placeholder='Filter '+plan.name.toLowerCase()
  filter.setAttribute('aria-label',filter.placeholder)
  list.before(filter)
  function draw(){
    const term=filter.value.trim().toLowerCase()
    list.replaceChildren()
    visible=[]
    for(const row of rows){
      let text
      try{text=summary(c,row)}catch{text=row.title+' · Invalid figures. Check this entry.'}
      if(!text.toLowerCase().includes(term))continue
      visible.push(row)
      const item=document.createElement('article')
      item.innerHTML=`<strong>${esc(row.title)}</strong><span>${esc(row.stage)} · ${esc(row.date||'Undated')}</span><p>${esc(text.substring(text.indexOf('\n')+1))}</p>`
      const controls=document.createElement('div')
      controls.className='plan-controls'
      item.append(controls)
      if(row.source)button(controls,'Open source',()=>run(()=>readSource(c,row)))
      if(open){
        button(controls,'Edit',()=>editor(c,area,rows,modal,save,row))
        button(controls,'Schedule task',()=>modal('Follow-up task',field('title','Task',(plan.name+' · '+row.title).slice(0,240),'text','required')+
          field('date','Due date',row.date,'date','required')+'<p>Check the date. Saved tasks are separate snapshots.</p>','Add to tasks',data=>{
            if(!data.title||!data.date)throw Error('Check the task and date.')
            return save(addTasks(c,[{title:data.title,date:data.date,detail:plan.name+' · '+row.stage,source:row.source,page:row.page?String(row.page):''}]))
          }))
        button(controls,'Remove',()=>modal('Remove entry','<p>Remove '+esc(row.title)+'? Existing drafts and tasks will stay in this case.</p>','Remove entry',()=>save({...c,specialistEntries:records(c).filter(r=>r.id!==row.id)})))
      }
      list.append(item)
    }
    try{totals.textContent=totalsFor(visible).join('\n')}catch{totals.textContent='Check the saved figures before use.'}
    if(draftButton){
      draftButton.disabled=!visible.length
      draftButton.textContent='Draft · '+plan.output+(rows.length>1?' ('+visible.length+')':'')
    }
    if(!list.children.length)list.textContent='No matching entries.'
  }
  filter.oninput=draw
  draw()
}
