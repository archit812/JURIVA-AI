import {crossPlan,editCross} from './cross-examination.js'
import {findIssues} from './issue-finder.js'
import {checkedLaw as law,issueChecks} from './argument-review.js'
import {esc} from './desk-text.js'
import {dateLabel,sourceLabel} from './model.js'
import {items,ordered,link,late} from './matter-data.js'
import {field,select,pair,editEntry} from './matter-forms.js'
import {assist,assistFields} from './prep-assistant.js'
import {jump,pages} from './court-file.js'

const sections={record:'Case analysis',passage:'Evidence',assessment:'Assessment',argument:'Arguments',witness:'Witnesses'}
const names={passage:'passage',assessment:'assessment',argument:'issue',witness:'witness'}
const categories=['Strength','Weakness','Missing document','Inconsistent statements','Procedural gap']
const positions={position:'Our position',opponent:'Possible opposing position',counter:'Counterargument',reply:'Rebuttal',alternative:'Alternative position',oral:'Oral submissions'}
const profile={role:'Role and knowledge',comparison:'Statement comparison',questions:'Examination questions',notes:'Private examination notes'}
const rows=(c,kind)=>(c.preparation||[]).filter(r=>r.kind===kind)
const squash=text=>text.replace(/\s+/g,' ').trim()
const href=(c,key)=>'#case/'+esc(c.id)+'/prepare/'+key
const source=(c,r)=>r.source?jump(r.source,r.page||1,sourceLabel(c,r)||'Missing file'):''
const action=(key,label,id='')=>`<button type="button" data-prep="${key}" data-item="${esc(id)}">${esc(label)}</button>`
const text=(label,value)=>value?`<div class="prep-line"><small>${esc(label)}</small><div>${esc(value)}</div></div>`:''
const box=(title,body,tools='')=>`<section><div class="row"><h2>${esc(title)}</h2>${tools}</div>${body}</section>`
const empty=label=>`<p class="hint">${esc(label)}</p>`
const line=(title,detail,ref='')=>`<div class="prep-item"><strong>${esc(title)}</strong>${detail?`<p>${esc(detail)}</p>`:''}${ref}</div>`

// These are record checks, never inferences about the merits of a case.
export function checks(c){
  const issues=[]
  const flag=(key,reason,label)=>issues.push({key,reason,label})
  for(const r of items(c,'people')){
    if(['Pending','Returned'].includes(r.service))flag('people','Service '+r.service.toLowerCase(),r.title)
    if(r.service==='Served'&&!r.served)flag('people','Service date missing',r.title)
  }
  for(const r of items(c,'events')){
    if(!r.source||!r.page)flag('events','No pinpoint evidence',r.title)
    if(r.position==='Disputed')flag('events','Disputed event',r.title)
  }
  for(const r of items(c,'exhibits')){
    const title=r.number+' · '+r.title
    if(!r.source)flag('exhibits','Document missing',title)
    else if(!r.page)flag('exhibits','Page missing',title)
    if(r.status==='Outstanding')flag('exhibits','Paper copy outstanding',title)
    const responses=[r,...(r.responses||[])].map(x=>x.position)
    if(responses.includes('Admitted')&&responses.some(p=>['Denied','Disputed','Partly admitted'].includes(p)))
      flag('exhibits','Conflicting exhibit positions',title)
  }
  for(const r of items(c,'tasks'))if(late(r))flag('tasks','Overdue · '+dateLabel(r.date),r.title)
  for(const r of rows(c,'argument')){
    for(const reason of issueChecks(c,r))flag('argument',reason,r.title)
  }
  for(const r of rows(c,'assessment')){
    if(!r.resolved&&r.category!=='Strength')flag('assessment',r.category,r.title)
  }
  return issues
}

function overview(c){
  const edit=(key,label)=>`<a href="${link(c,key)}">${label||(c.archived?'View':'Manage')} →</a>`
  const dates=['events','hearings'].flatMap(key=>items(c,key).map(r=>({...r,key})))
    .sort((a,b)=>a.date.localeCompare(b.date))
  const summary=c.notes.filter(n=>n.section==='Case summary').map(n=>line(n.text,'',source(c,n))).join('')
  const chronology=dates.map(r=>line(r.title,[dateLabel(r.date),r.key==='hearings'?'Hearing':r.position,r.detail].filter(Boolean).join(' · '),source(c,r))).join('')
  const people=items(c,'people').map(r=>line(r.title,[r.role,r.service].filter(Boolean).join(' · '))).join('')
  const exhibits=ordered(c,'exhibits').map(r=>{
    const events=dates.filter(d=>r.source&&r.source===d.source).map(d=>d.title)
    const points=rows(c,'passage').filter(p=>p.source===r.source).map(p=>p.title+' (p. '+p.page+')')
    return line(r.number+' · '+r.title,[r.issue,r.position,r.witness&&'Proof witness · '+r.witness,
      ...(r.responses||[]).map(x=>[x.party,x.position,x.reason].filter(Boolean).join(' · ')),
      events.length&&'Same file · '+events.join(', '),points.length&&'Passages · '+points.join(', ')].filter(Boolean).join('\n'),source(c,r))
  }).join('')
  const gaps=checks(c)
  return `<div class="prep-columns"><div>
    ${box('Case overview',summary||empty('Add a case summary in Overview.'),`<a href="#case/${esc(c.id)}">Overview →</a>`)}
    ${box('List of dates',chronology||empty('Record events and hearings to build the chronology.'),edit('events','Events')+edit('hearings','Hearings'))}
    ${box('Evidence map',exhibits||empty('Link exhibits to documents in the case file.'),edit('exhibits'))}
    </div><div>
    ${box('Review points · '+gaps.length,gaps.map(g=>`<a class="prep-item" href="${['assessment','argument'].includes(g.key)?href(c,g.key):link(c,g.key)}"><small>${esc(g.reason)}</small>${esc(g.label)} →</a>`).join('')||empty('No flags in the recorded fields. Check completeness manually.'))}
    ${box('Parties & witnesses',people||empty('No people recorded.'),edit('people'))}
    </div></div>`
}

function reference(c,p){
  return `<div class="prep-ref"><strong>${esc(p.title)}</strong>${source(c,p)}<blockquote>${esc(p.quote)}</blockquote>
    <small data-check-passage="${esc(p.id)}">Checking against page text…</small></div>`
}
function authority(c,r){
  const e=r.evidence
  return `<div class="prep-ref"><strong>${esc(r.title)}</strong><p>${esc(r.source)} · PDF p. ${esc(e.page)} ${esc(e.locator)}</p>
    <blockquote>${esc(e.excerpt)}</blockquote><a href="#tool/research/${esc(c.id)}/courts/${esc(r.id)}">Review saved source →</a></div>`
}

// Point out differences for counsel to inspect. Distinct events can legitimately differ.
function comparison(c,facts){
  if(facts.length<2)return ''
  const tokens=facts.map(f=>f.quote.match(/\d+(?:[.,:/-]\d+)*|\b(?:never|no|not|none|denied|without)\b/gi)||[])
  const common=new Set(tokens[0].filter(t=>tokens.every(list=>list.includes(t))))
  const differences=tokens.map(list=>[...new Set(list.filter(t=>!common.has(t)))].slice(0,15))
  const numbers=differences.some(list=>list.length)
  const columns=facts.map((f,i)=>`<div>${line(f.title,f.quote,source(c,f))}
    ${numbers?text('Distinct figures or negatives',differences[i].join(', ')||'—'):''}</div>`).join('')
  return `<details class="prep-compare"><summary>Compare statements · ${facts.length}</summary>
    <p>Review the wording and context. Different figures or negatives alone do not establish a contradiction.</p>
    <div>${columns}</div></details>`
}

function followUp(c,r){
  const tasks=items(c,'tasks').filter(t=>t.prepId===r.id)
  const links=tasks.map(t=>`<a href="${link(c,'tasks')}">${t.done?'Done':'Open'} · ${esc(t.title)} →</a>`)
  if(!c.archived&&!r.resolved&&!tasks.some(t=>!t.done))links.push(action('follow','Create follow-up',r.id))
  return links.length?'<div class="row prep-follow">'+links.join('')+'</div>':''
}

function weaknessList(c,r){
  const flags=issueChecks(c,r)
  const points=rows(c,'assessment').filter(a=>a.issueId===r.id&&a.category!=='Strength'&&!a.resolved)
  const notices=flags.map(flag=>`<li>${esc(flag)}</li>`).join('')
  const notes=points.map(a=>`<div class="prep-item"><small>Private · ${esc(a.category)}</small><strong>${esc(a.title)}</strong>
    ${text('Next check',a.detail)}${c.archived?'':action('edit','Review weakness',a.id)}${followUp(c,a)}</div>`).join('')
  return `<div class="prep-weakness"><div class="row"><h3>Weakness review</h3>${c.archived?'':action('weakness','Add weakness',r.id)}</div>
    <ul>${notices}</ul>${notes}<small>Check the original passages and legal treatment. These cues do not predict the outcome.</small></div>`
}

function card(c,r,index,list){
  const edit=c.archived?'':action('edit','Edit',r.id)+action('remove','Remove',r.id)
  if(r.kind==='passage'){
    const uses=c.preparation.filter(x=>x.facts?.includes(r.id)).map(x=>x.title)
    return box(r.title,source(c,r)+`<blockquote>${esc(r.quote)}</blockquote><small data-check-passage="${esc(r.id)}">Checking against page text…</small>`+text('Used in',uses.join(' · ')),edit)
  }
  const argument=r.kind==='argument'
  const fields=argument?{...positions,opponent:r.pleading?'Opposing position · pleading linked':'Hypothetical opposing position'}:r.kind==='witness'?profile:{detail:r.category}
  const ordering=argument&&!c.archived?((index?action('up','Move up',r.id):'')+(index<list.length-1?action('down','Move down',r.id):'')):''
  const parent=r.issueId&&rows(c,'argument').find(a=>a.id===r.issueId)
  const assessment=r.kind==='assessment'?text('Review status',r.resolved?'Resolved':'Open')+
    (parent?`<a href="${href(c,'argument')}">Issue · ${esc(parent.title)} →</a>`:'')+followUp(c,r):''
  const facts=r.facts.map(id=>rows(c,'passage').find(p=>p.id===id))
  const refs=facts.map(f=>f?(r.pleading===f.id?'<small>Opposing pleading</small>':'')+reference(c,f):empty('Missing evidence link')).join('')
  const sources=law(c)
  const citations=ids=>(ids||[]).map(id=>sources.find(a=>a.id===id)).map(a=>a?authority(c,a):empty('Authority unavailable for reliance · review Research')).join('')
  const contrary=r.contrary?.length?'<h3>Contrary authorities</h3>'+citations(r.contrary):''
  const strategy=Object.entries(fields).map(([key,label])=>text(label,r[key])).join('')
  const prompts=r.kind==='witness'&&facts.length&&facts.every(Boolean)?`<details><summary>Suggested questions for review</summary>${facts.map((f,i)=>f?line(sourceLabel(c,f),
    'What did you personally observe in relation to “'+f.title+'”? What was the basis for this statement?'+
    (i?' How does this account relate to your account in '+facts[0].title+' ('+sourceLabel(c,facts[0])+')?':'')):'').join('')}</details>`:''
  const compare=(argument||r.kind==='witness')&&facts.every(Boolean)?comparison(c,facts):''
  return box(argument?(index+1)+'. '+r.title:r.title,compare+`<div class="prep-columns"><div>${strategy}${r.kind==='witness'?crossPlan(c,r,facts):''}${prompts}${assessment}${argument?weaknessList(c,r):''}</div><div>
    <h3>Record passages</h3><div class="prep-refs">${refs||empty('No evidence linked.')}</div>
    ${argument?'<h3>Legal authorities</h3>'+(citations(r.authorities)||empty('No saved passages linked.'))+contrary:''}</div></div>`,(argument&&!c.archived&&!c.aiDisabled?action('simulate','Simulate opposition',r.id):'')+ordering+edit)
}

function suggestions(c){
  const disputed=items(c,'events').filter(e=>e.position==='Disputed').map(e=>e.title)
  const issues=items(c,'exhibits').flatMap(e=>[e.issue,...(e.responses||[]).map(x=>x.issue)])
  const existing=new Set(rows(c,'argument').map(x=>x.title))
  return [...new Set([...disputed,...issues])].filter(title=>title&&!existing.has(title))
}
export function preparation(c,tab){
  const key=Object.hasOwn(sections,tab)?tab:'record'
  const nav=Object.entries(sections).map(([k,label])=>`<a href="${href(c,k)}" ${key===k?'aria-current="page"':''}>${label}</a>`).join('')
  const messages={
    passage:'Select text from a case document. Check the original before relying on extracted or corrected text.',
    assessment:'Record strengths, weaknesses, missing documents, conflicting accounts and procedural gaps.',
    argument:'Link record passages and checked authorities. Review weak points beside each argument. Private assessments stay out of the court bundle.',
    witness:'Compare accounts side by side and prepare questions for each witness.'
  }
  const head=`<div class="row"><nav class="register-tabs">${nav}</nav><a class="btn" href="#packet/${esc(c.id)}">Court bundle</a>
    ${key==='argument'&&!c.archived?action('find-issues','Find issues'):''}
    ${key!=='record'&&!c.archived?action(key,'Add '+names[key]):''}</div>`
  const issues=key==='argument'&&!c.archived?suggestions(c):[]
  const suggested=issues.length?`<details><summary>Potential issues from disputed events and exhibits · ${issues.length}</summary>
    ${issues.map((title,i)=>action('suggest',title,String(i))).join('')}</details>`:''
  return `<div class="prep no-print">${head}
    <p>${messages[key]||'Review recorded facts and open questions.'} Only selected issues and passages enter the numbered bundle.</p>
    ${suggested}${key==='record'?overview(c):rows(c,key).map((r,i,list)=>card(c,r,i,list)).join('')||empty('No '+sections[key].toLowerCase()+' entries yet.')}</div>`
}

export async function checkPassages(c,root){
  const docs=new Map()
  for(const node of root.querySelectorAll('[data-check-passage]')){
    if(!node.isConnected)return
    const f=rows(c,'passage').find(r=>r.id===node.dataset.checkPassage)
    try{
      if(!docs.has(f.source))docs.set(f.source,await pages(c,c.docs.find(d=>d.id===f.source)))
      const page=docs.get(f.source)[Number(f.page)-1]||''
      node.textContent=squash(page).includes(f.quote)?'Matches current page text':'Text changed · check the original'
    }catch{node.textContent='Page unavailable · check the original'}
    if(node.textContent!=='Matches current page text'){
      node.setAttribute('role','alert')
      const list=node.closest('section')?.querySelector('.prep-weakness ul')
      if(list){
        const hint=document.createElement('li')
        hint.textContent=node.textContent+' · '+f.title
        list.prepend(hint)
      }
    }
  }
}

function choose(legend,key,records,selected,label,help){
  const list=records.map((r,i)=>`<label><input type="checkbox" name="${key}-${i}" ${selected?.includes(r.id)?'checked':''}>
    <span>${esc(label(r))}</span></label>`).join('')
  return `<fieldset class="prep-choices"><legend>${legend}</legend>${list||empty(help)}</fieldset>`
}

function loadPage(c){
  const form=document.querySelector('dialog[open] form')
  const {source,page,quote}=form.elements
  const preview=form.querySelector('[data-page-preview]')
  const insert=form.querySelector('[data-insert]')
  let token=0
  async function refresh(){
    const request=++token
    preview.value='Reading page…'
    insert.disabled=true
    try{
      const lines=await pages(c,c.docs.find(d=>d.id===source.value))
      if(request!==token||!form.isConnected)return
      const line=lines[Number(page.value)-1]
      preview.value=line||'No readable text on this page.'
      insert.disabled=!line
    }catch(e){if(request===token)preview.value=e.message}
  }
  insert.onclick=()=>{
    const selected=preview.value.slice(preview.selectionStart,preview.selectionEnd)
    if(!selected.trim()){preview.focus();return}
    quote.value=squash(selected)
    quote.focus()
  }
  source.onchange=()=>{page.value='1';refresh()}
  page.oninput=refresh
  refresh()
}

export function handlePreparation(btn,c,modal,commit){
  if(c.archived)return
  const {prep,item}=btn.dataset
  if(prep==='find-issues')return findIssues(c,modal,commit)
  const entries=c.preparation||[]
  const suggestion=prep==='suggest'?suggestions(c)[Number(item)]:null
  const target=entries.find(x=>x.id===item)
  if(prep.startsWith('cross-'))return editCross(c,target,btn,modal,commit)
  if(prep==='follow'&&target?.kind==='assessment'&&!target.resolved){
    if(items(c,'tasks').some(t=>t.prepId===item&&!t.done))throw Error('This point already has an open task.')
    return editEntry(c,'tasks',null,modal,commit,[],{prepId:item,category:'Follow-up',title:'Review case preparation point'})
  }
  const issues=rows(c,'argument')
  if((prep==='up'||prep==='down')&&target?.kind==='argument'){
    const neighbour=issues[issues.indexOf(target)+(prep==='up'?-1:1)]
    if(neighbour)return commit({...c,preparation:entries.map(x=>x===target?neighbour:x===neighbour?target:x)})
    return
  }
  const weakness=prep==='weakness'&&target?.kind==='argument'?target:null
  const simulate=prep==='simulate'&&target?.kind==='argument'&&!c.aiDisabled
  const row=prep==='edit'||prep==='remove'||simulate?target:null
  const kind=weakness?'assessment':suggestion?'argument':row?.kind||prep
  if(!Object.hasOwn(names,kind))return
  const linked=row&&entries.some(x=>x.facts?.includes(item))
  if(prep==='remove'){
    if(linked)throw Error('Unlink this passage from all preparation entries before removing it.')
    if(entries.some(x=>x.issueId===item))throw Error('Unlink this issue from its assessments first.')
    const tasks=items(c,'tasks')
    const keep=tasks.some(t=>t.prepId===item)
    return modal('Remove '+names[kind]+'?',`<p>${esc(row.title)}${keep?' · Linked tasks will remain in Tasks.':''}</p>`,'Remove',()=>{
      const next={...c,preparation:entries.filter(x=>x.id!==item)}
      if(keep)next.register={...c.register,tasks:tasks.map(t=>{
        if(t.prepId!==item)return t
        const {prepId,...rest}=t
        return rest
      })}
      return commit(next)
    })
  }
  const facts=rows(c,'passage'),authorities=law(c)
  const name=names[kind]
  const labels={argument:'Issue',passage:'What does this passage show?',assessment:'Review point',witness:'Witness name'}
  const f=(k,label)=>field(k,label,row?.[k],'textarea')
  let fields=field('title',labels[kind],suggestion||row?.title,'text','required autofocus')
  if(kind==='passage'){
    if(!c.docs.length)throw Error('Add a document to this case first.')
    fields+=pair(select('source','Document',row?.source,c.docs.map(d=>[d.id,d.name])),
      field('page','Page',row?.page||'1','number','min="1" max="99999" required'))+
      `<label>Page text<textarea rows="7" data-page-preview readonly></textarea></label>
      <button type="button" data-insert>Use selected text</button>`+
      f('quote','Exact passage')+(linked?'<p>Only the label can change while the passage is linked.</p>':'')
  }else{
    if(kind==='assessment')fields+=select('category','Type',weakness?'Weakness':row?.category,categories)+
      select('issueId','Related issue',weakness?.id||row?.issueId,[['','Whole case'],...issues.map(r=>[r.id,r.title])])+
      f('detail','Assessment and next step')+`<label class="row"><input type="checkbox" name="resolved" ${row?.resolved?'checked':''}>Resolved</label>`
    else if(kind==='witness')fields+=Object.entries(profile).map(([k,label])=>f(k,label)).join('')
    else fields+='<div class="issue-fields">'+Object.entries(positions).map(([k,label])=>f(k,label)).join('')+'</div>'
    const caption=r=>r.title+' · '+sourceLabel(c,r)
    fields+=choose('Record passages','facts',facts,row?.facts||weakness?.facts,caption,'Save passages under Evidence first.')
    if(kind==='argument'){
      const cite=r=>r.title+' · PDF p. '+r.evidence.page+' · '+r.evidence.excerpt.slice(0,100)
      fields+=select('pleading','Opposing pleading from selected passages',row?.pleading,[['','None · treat objections as hypothetical'],...facts.map(r=>[r.id,caption(r)])])+
        choose('Supporting authorities','law',authorities,row?.authorities,cite,'Save checked passages in Research first.')+
        (authorities.length?choose('Contrary authorities','contrary',authorities,row?.contrary,cite,''):'')
      if(row&&[...row.authorities,...row.contrary||[]].some(id=>!authorities.some(a=>a.id===id))){
        fields+='<label><input type="checkbox" name="unlink" required> Remove unavailable or adversely treated authorities when saving</label>'
      }
    }
  }
  if(kind!=='passage')fields+=assistFields(kind,c.aiDisabled)
  if(kind==='argument')fields+=field('weakness','New private weakness and next check (optional)','','textarea')+
    '<small>Saving creates a linked assessment. Existing assessments stay separate.</small>'
  const path=location.hash
  modal((row?'Edit ':'Add ')+name,fields,'Save '+name,async data=>{
    if(!data.title)throw Error('Complete the first field before saving.')
    const next={id:row?.id||crypto.randomUUID(),kind,title:data.title}
    if(kind==='passage'){
      const quote=squash(data.quote)
      if(!quote||quote.length>12000)throw Error('Select a passage of up to 12,000 characters.')
      const {source,page}=data
      if(linked&&(row.source!==source||row.page!==page||row.quote!==quote))throw Error('Unlink this passage before changing its evidence.')
      const lines=await pages(c,c.docs.find(d=>d.id===source))
      if(!squash(lines[Number(page)-1]||'').includes(quote))throw Error('The passage must match the selected page.')
      Object.assign(next,{source,page,quote})
    }else{
      const checked=(list,key)=>list.filter((_,i)=>data[key+'-'+i]).map(r=>r.id)
      next.facts=checked(facts,'facts')
      if(kind==='assessment')Object.assign(next,{category:data.category,detail:data.detail,issueId:data.issueId,resolved:!!data.resolved})
      else for(const k of Object.keys(kind==='witness'?profile:positions))next[k]=data[k]
      if(kind==='witness'&&row?.cross){
        if(row.cross.some(step=>step.facts.some(id=>!next.facts.includes(id))))
          throw Error('Update the linked cross-examination questions before removing a passage.')
        next.cross=row.cross
      }
      if(kind==='argument'){
        next.authorities=checked(authorities,'law')
        next.contrary=checked(authorities,'contrary')
        next.pleading=data.pleading
        if(next.pleading&&!next.facts.includes(next.pleading))throw Error('Select the opposing pleading under Record passages too.')
        if(next.authorities.some(id=>next.contrary.includes(id)))throw Error('Choose one role for each authority.')
      }
    }
    if(path!==location.hash||!activeForm.isConnected||!activeForm.closest('dialog[open]'))return
    const preparation=row?entries.map(x=>x.id===item?next:x):[next,...entries]
    if(kind==='argument'&&data.weakness)preparation.push({id:crypto.randomUUID(),kind:'assessment',category:'Weakness',
      title:('Check · '+data.title).slice(0,240),detail:data.weakness,issueId:next.id,resolved:false,facts:next.facts})
    return commit({...c,preparation})
  })
  const activeForm=document.querySelector('dialog[open] form')
  if(kind==='passage')loadPage(c)
  else{
    if(simulate){
      activeForm.querySelector('.prep-assist').open=true
      activeForm.elements.destination.value='simulate'
    }
    assist(activeForm,c,kind,facts,authorities)
    if(simulate)activeForm.elements.destination.focus()
  }
}
