import {adverseKeys,flagged} from './answer-review.js'
import {esc} from './desk-text.js'
import {today,dateLabel} from './model.js'
import {ordered,scheduleText} from './matter-data.js'
import {original,pages} from './document-engine.js'
import {native,invoke} from './native.js'

const clean=s=>String(s||'').replace(/\s+/g,' ').trim()
const join=parts=>parts.filter(Boolean).join(' · ')
const lines=parts=>parts.filter(Boolean).join('\n')
const argumentFields=[['position','Submission'],['opponent','Hypothetical objection'],['counter','Counterargument'],['reply','Rebuttal'],['alternative','Alternative'],['oral','Oral submission']]
const limit=(text,words)=>{
  const list=clean(text).split(' ')
  return list.length>words?list.slice(0,words).join(' ')+'…':list.join(' ')
}

export function oralBrief(objective,facts,issues){
  const points=key=>issues.map(r=>r[key]).filter(Boolean).join(' ')
  return [
    ['0:00 – 0:30   Opening',objective||'Identify the matter and the order sought.',55],
    ['0:30 – 1:30   Record',facts||'Identify the material facts and their sources.',110],
    ['1:30 – 3:30   Submissions',issues.map(r=>r.oral||r.position||r.title).join(' ')||'State the issues and supporting authorities.',220],
    ['3:30 – 4:30   Reply',lines(issues.flatMap(r=>[r.opponent&&(r.pleading?'Opposing position · ':'Hypothetical objection · ')+r.opponent,r.counter,r.reply]))||'Address the strongest objection.',110],
    ['4:30 – 5:00   Relief',points('alternative')||objective||'Restate the precise relief sought.',55]
  ].map(([label,body,n])=>label+'\n'+limit(body,n)).join('\n\n')
}

// No HTML from case records is interpreted. Measure in the final typeface and
// reserve a fixed width for each page reference before resolving it.
function sheets(host,c){
  let body
  const refs=[],starts=new Map()
  const add=(parent,tag,value)=>{
    const el=document.createElement(tag)
    el.textContent=value
    parent.append(el)
    return el
  }
  function next(){
    if(host.children.length>=200)throw Error('Choose a smaller bundle of up to 200 pages.')
    const sheet=add(host,'article','')
    sheet.className='packet-sheet'
    add(sheet,'div',join(['JURIVA',c.number||limit(c.title,10),dateLabel(today())])).className='packet-head'
    body=add(sheet,'div','')
    body.className='packet-copy'
    add(sheet,'div','Bundle p. '+host.children.length).className='packet-foot'
  }
  // A millimetre page can round to different integer CSS pixels in WebKit.
  const tooWide=el=>el.scrollWidth>el.clientWidth+1
  const fits=()=>body.lastElementChild.offsetTop+body.lastElementChild.offsetHeight<=body.clientHeight-36&&!tooWide(body)
  function put(tag,value){
    let node=add(body,tag,value)
    if(!fits()&&body.childElementCount>1){
      node.remove()
      next()
      node=add(body,tag,value)
    }
    return node
  }
  function paragraph(text){
    let rest=String(text||'').trim()
    while(rest){
      const node=add(body,'p',rest)
      if(fits())return
      let lo=0,hi=rest.length
      while(hi-lo>1){
        const mid=Math.floor((lo+hi)/2)
        node.textContent=rest.slice(0,mid)
        if(fits())lo=mid
        else hi=mid
      }
      const space=rest.lastIndexOf(' ',lo)
      if(space>lo*.75)lo=space
      if(lo&&/[\uD800-\uDBFF]/.test(rest[lo-1]))lo--
      if(lo)node.textContent=rest.slice(0,lo)
      else if(body.childElementCount>1)node.remove()
      else throw Error('Could not fit text on the selected page.')
      rest=rest.slice(lo).trimStart()
      next()
    }
  }
  return {
    start(title){next();put('h2',title)},
    block(title,value,key){
      if(!value)return
      const heading=put('h3',title)
      if(body.clientHeight-heading.offsetTop-heading.offsetHeight<50&&body.childElementCount>1){
        next()
        body.append(heading)
      }
      if(key)starts.set(key,host.children.length)
      paragraph(value)
    },
    ref(key,label){
      const node=put('div','')
      node.className='packet-link'
      const number=add(node,'b','p. 000')
      add(node,'span',label)
      if(!fits()){next();body.append(node)}
      refs.push({key,number})
    },
    async image(key,title,src){
      next()
      starts.set(key,host.children.length)
      put('h3',title)
      const image=add(body,'img','')
      image.alt=title
      image.src=src
      await image.decode()
      if(!fits())throw Error('Page image does not fit. Shorten the exhibit label.')
    },
    finish(){
      for(const {key,number} of refs){
        if(!starts.has(key))throw Error('Unresolved paper reference. Recheck the selected sources.')
        number.textContent='p. '+starts.get(key)
      }
      for(const el of host.querySelectorAll('.packet-copy')){
        if(el.scrollHeight>el.clientHeight||tooWide(el))throw Error('A page overflows. Reduce the selection and preview again.')
      }
    }
  }
}

export function pageNumbers(input){
  const numbers=new Set()
  for(const part of input.split(',')){
    const match=part.trim().match(/^([1-9]\d{0,4})(?:\s*-\s*([1-9]\d{0,4}))?$/)
    if(!match)throw Error('Use page numbers or ranges such as 1, 3-5.')
    const first=Number(match[1]),last=Number(match[2]||first)
    if(last<first)throw Error('Put the lower page number first.')
    for(let n=first;n<=last;n++){
      numbers.add(n)
      if(numbers.size>100)throw Error('Choose up to 100 exhibit pages.')
    }
  }
  return [...numbers]
}

function choices(c){
  const options=[]
  function group(label,kind,list,caption,checked=()=>false){
    if(!list.length)return ''
    return `<fieldset><legend>${label}</legend>${list.map(r=>{
      const index=options.push({kind,r})-1
      return `<label><input type="checkbox" name="row${index}" ${checked(r)?'checked':''}>${esc(caption(r))}</label>${kind==='exhibits'?`<label class="packet-range">Pages<input name="pages${index}" maxlength="350" value="${esc(r.page||1)}" placeholder="1, 3-5"></label>`:''}`
    }).join('')}</fieldset>`
  }
  const selected=r=>r.bundle
  const notes=section=>c.notes.filter(n=>n.section===section&&!n.bookmark)
  const prep=kind=>(c.preparation||[]).filter(r=>r.kind===kind)
  const html=group('Case summary','summary',notes('Case summary'),r=>limit(r.text,20),()=>true)+
    group('Key facts','facts',notes('Key facts'),r=>limit(r.text,20))+
    group('Chronology','events',ordered(c,'events'),r=>join([dateLabel(r.date),r.title,r.position]))+
    group('Hearing history','history',ordered(c,'hearings'),r=>join([dateLabel(r.date),r.title]))+
    group('Issues and linked passages','issues',prep('argument'),r=>r.title)+
    group('Additional record passages','passages',prep('passage'),r=>r.title)+
    group('Additional saved authorities','law',(c.research||[]).filter(r=>r.evidence?.checked&&r.evidence.excerpt),r=>join([r.title,'PDF p. '+r.evidence.page]))+
    group('Exhibit pages','exhibits',ordered(c,'exhibits'),r=>join([r.number,r.title,r.source?c.docs.find(d=>d.id===r.source)?.name:'No file']),selected)+
    group('Pending tasks','tasks',ordered(c,'tasks').filter(t=>!t.done),r=>r.title,selected)
  return {html,options}
}

// Assemble only selected fields. Never project complete case objects into print.
async function compose(c,form,options,host){
  const data=new FormData(form)
  const get=kind=>options.filter((o,i)=>o.kind===kind&&data.has('row'+i)).map(o=>o.r)
  const issues=get('issues'),objective=data.get('objective').trim()
  const sources=new Map(),links=new Map(),docs=new Map()
  const facts=get('facts').map(r=>r.text).concat(get('events').map(r=>join([dateLabel(r.date),r.position,r.title,r.detail])))
  const summary=get('summary').map(r=>r.text)
  const record=id=>(c.preparation||[]).find(p=>p.kind==='passage'&&p.id===id)
  const authority=id=>(c.research||[]).find(r=>r.id===id&&r.evidence?.checked)
  async function page(r){
    const d=c.docs.find(x=>x.id===r.source)
    if(!d)throw Error('Link the selected source to a document in this case.')
    if(!host.isConnected)throw Error('Preview closed.')
    if(!docs.has(d.id))docs.set(d.id,await pages(c,d))
    const n=Number(r.page||1),text=docs.get(d.id)[n-1]
    if(text===undefined)throw Error('Page '+n+' unavailable in '+d.name+'.')
    return {d,n,text,label:d.name+' · original p. '+n}
  }
  async function evidence(p){
    if(!p||!clean(p.quote))throw Error('Missing evidence. Check this issue in Preparation.')
    const key='F'+p.id
    if(!sources.has(key)){
      const {text,label}=await page(p)
      if(!clean(text).includes(clean(p.quote)))throw Error('Text changed in '+label+'. Review the saved passage first.')
      sources.set(key,{label:join(['Record',p.title,label]),text:p.quote})
    }
    return key
  }
  const adverse=adverseKeys(c)
  function judgment(r){
    if(flagged(adverse,r))throw Error('Remove the overruled or reversed authority in Preparation before generating this packet.')
    const e=r?.evidence
    if(!e?.checked||!e.key||!clean(e.excerpt)||!Number.isInteger(e.page)||e.page<1)throw Error('Check the missing authority in Research.')
    const key='L'+r.id
    sources.set(key,{label:join(['Authority',r.title,'PDF p. '+e.page,e.locator]),text:lines([r.source,e.excerpt])})
    return key
  }
  for(const issue of issues){
    const keys=[]
    for(const id of issue.facts)keys.push(await evidence(record(id)))
    for(const id of [...issue.authorities,...(issue.contrary||[])])keys.push(judgment(authority(id)))
    links.set(issue.id,keys)
  }
  for(const p of get('passages'))await evidence(p)
  for(const r of get('law'))judgment(r)
  let total=0
  for(const [i,{kind,r}] of options.entries()){
    if(kind!=='exhibits'||!data.has('row'+i))continue
    for(const number of pageNumbers(data.get('pages'+i))){
      if(++total>100)throw Error('Choose up to 100 exhibit pages.')
      const {d,n,text,label}=await page({...r,page:number})
      const image=/\.(pdf|png|jpe?g)$/i.test(d.name)
      if(!image&&!clean(text))throw Error('No readable text in '+label)
      sources.set('E'+i+'-'+n,{label:join([r.number,r.title,label]),text,image:image?{d,n}:null})
    }
  }
  await document.fonts.ready
  if(!host.isConnected)return
  const out=sheets(host,c)
  out.start(c.title)
  out.block('Listing',join([c.court,c.number,c.stage,scheduleText(c)]))
  out.block('Today’s objectives',objective)
  const synopsis=join([c.kind,c.stage,issues.length&&'Issues: '+issues.map(r=>r.title).join(', '),
    facts.length&&limit(lines(facts),70),get('history')[0]?.title])
  out.block('Case summary',lines(summary)||synopsis)
  out.block('Hearing history',lines(get('history').map(h=>join([dateLabel(h.date),h.title,h.detail]))))
  out.block('Important facts',lines(facts))
  out.block('Pending tasks',lines(get('tasks').map(r=>join([r.date&&dateLabel(r.date),r.title]))))
  if(issues.length)out.start('Argument note')
  for(const r of issues){
    out.block(r.title,lines(argumentFields.map(([k,label])=>{
      if(k==='opponent'&&r.pleading)label='Opposing position · pleading linked'
      return r[k]&&label+' — '+r[k]
    }))||'Issue for discussion')
    for(const key of links.get(r.id)){
      const role=key==='F'+r.pleading?'Opposing pleading':r.contrary?.includes(key.slice(1))&&key.startsWith('L')?'Contrary authority':''
      out.ref(key,join([role,sources.get(key).label]))
    }
  }
  if(data.has('oral')){
    out.start('Five-minute oral brief')
    out.block('Speaking outline',oralBrief(objective,lines(facts)||lines(summary),issues))
  }
  if(sources.size){
    out.start('Evidence and authority index')
    for(const [key,s] of sources)out.ref(key,s.label)
    let section=''
    for(const [key,s] of sources){
      if(!host.isConnected)return
      if(s.image){
        await out.image(key,s.label,await original(c,s.image.d,s.image.n))
        section=''
      }else{
        const next={F:'Record passages',L:'Legal authorities',E:'Exhibit text'}[key[0]]
        if(section!==next)out.start(next)
        section=next
        out.block(s.label,s.text,key)
      }
    }
  }
  out.finish()
}

export function mountPacket(root,c){
  const {html,options}=choices(c)
  root.innerHTML=`<div class="no-print"><a class="back" href="#brief/${esc(c.id)}">← Hearing brief</a>
    <h1>Court bundle</h1><p>${esc(c.title)} · Select what to take to court. Linked passages follow their issues. Check originals and the full preview before printing.</p></div>
    <div class="packet-layout"><form class="no-print">
      <label>Today’s objectives<textarea name="objective" rows="3" maxlength="2000">${esc(c.purpose||'')}</textarea></label>
      <label><input type="checkbox" name="oral" checked> Five-minute oral brief</label>
      ${html}<p>Enter exhibit pages such as 1, 3-5. Word and text files use extracted text. Saved authorities include excerpts only. Selections last for this visit.</p>
      <button class="primary">Preview bundle</button><p role="alert"></p>
    </form><div class="packet-output">
      <div class="row no-print" hidden><strong></strong><button type="button">Print / Save PDF</button></div>
      <div class="packet-pages"></div></div></div>`
  const form=root.querySelector('form'),pages=root.querySelector('.packet-pages')
  const bar=pages.previousElementSibling,notice=form.querySelector('[role=alert]')
  let version=0
  function invalidate(){
    version++
    bar.hidden=true
    pages.replaceChildren()
    notice.textContent=''
  }
  form.oninput=invalidate
  form.onsubmit=async e=>{
    e.preventDefault()
    invalidate()
    const token=version
    const host=document.createElement('div')
    pages.append(host)
    host.className='packet-building'
    notice.textContent='Checking sources and numbering pages…'
    try{
      await compose(c,form,options,host)
      if(token!==version||!root.isConnected)return
      host.className='packet-ready'
      bar.hidden=false
      bar.firstChild.textContent=host.children.length+(host.children.length===1?' page':' pages')+' · A4'
      notice.textContent=''
      bar.scrollIntoView({block:'nearest'})
    }catch(err){
      if(token===version){invalidate();notice.textContent=err.message}
    }
  }
  bar.querySelector('button').onclick=async()=>{
    if(bar.hidden||!pages.querySelector('.packet-ready'))return
    try{if(native)await invoke('print_brief');else window.print()}
    catch(err){notice.textContent=err.message}
  }
}
