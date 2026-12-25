import {change,items} from './matter-data.js'
import {field,pair} from './matter-forms.js'

// Only the contact's identity travels between cases. Service, representation,
// correspondence and evidence always belong to the original case.
export function linkPerson(source,person,target,role=person.role||'Client'){
  if(!source||!target||source.id===target.id||source.archived||target.archived||source.confidential||target.confidential)
    throw Error('Choose a different active, non-private case.')
  const existing=items(target,'people')
  if(existing.some(p=>(person.contactId&&person.contactId===p.contactId)||(p.title===person.title&&p.role===role)))
    throw Error('This party already appears in the destination. Choose the existing party instead.')
  const contactId=person.contactId||crypto.randomUUID()
  const party={id:crypto.randomUUID(),contactId,title:person.title,role,
    email:person.email||'',phone:person.phone||'',updated:Date.now()}
  // Persist both revisions together so a stale picker cannot create a broken link.
  const linked=change(source,'people',{...person,contactId})
  linked.activity=[{label:'Contact linked to another case',at:Date.now()},...(source.activity||[])].slice(0,50)
  return {record:change(target,'people',party),party,linked:[linked]}
}

export const clientFields=`<label>Client record<select id="client-choice">
  <option value="">Name only</option><option value="new">Add to Parties as a new client</option>
  </select></label>
  <div id="client-details" hidden>${pair(field('clientPhone','Client phone','','tel'),field('clientEmail','Client email','','email'))}</div>
  <p id="client-hint" hidden></p>`

export function bindClient(form,current,cases){
  const choice=form.querySelector('#client-choice')
  const hint=form.querySelector('#client-hint')
  const details=form.querySelector('#client-details')
  const {client,confidential}=form.elements
  const own=current?items(current,'people'):[]
  const candidates=[]
  const seen=new Set(own.map(p=>p.contactId).filter(Boolean))
  const eligible=p=>['Client','Represented party'].includes(p.role)
  const group=(label,rows)=>{
    if(!rows.length)return
    const section=document.createElement('optgroup')
    section.label=label
    for(const {c,p} of rows){
      const text=c===current?p.title+' · '+p.role:p.title+' · '+c.title+(c.number?' · '+c.number:'')
      const key=String(candidates.push({c,p})-1)
      section.append(new Option(text,key))
    }
    choice.append(section)
  }
  group('In this case',own.filter(eligible).map(p=>({c:current,p})))
  const localCount=candidates.length
  const other=[]
  for(const c of cases){
    if(c.id===current?.id||c.archived||c.confidential)continue
    for(const p of items(c,'people')){
      if(!eligible(p)||seen.has(p.contactId))continue
      if(p.contactId)seen.add(p.contactId)
      other.push({c,p})
    }
  }
  other.sort((a,b)=>a.p.title.localeCompare(b.p.title))
  let freeName=client.value
  const refresh=()=>{
    if(!client.readOnly)freeName=client.value
    const candidate=candidates[choice.value]
    client.readOnly=!!candidate
    client.value=candidate?candidate.p.title:freeName
    details.hidden=choice.value!=='new'
    for(const input of details.querySelectorAll('input'))input.disabled=details.hidden
    hint.textContent=candidate?(candidate.c===current
      ?'Edit the client name in Parties. Choosing Name only keeps the party in the case.'
      :'Name, phone and email sync across linked active cases. Service details stay separate.')
      :choice.value==='new'?'Enter the name in Client. Phone and email are optional.':''
    hint.hidden=!hint.textContent
  }
  const privacy=()=>{
    if(confidential.checked){
      if(candidates[choice.value]?.c!==current && candidates[choice.value])choice.value=''
      choice.querySelector('[data-external]')?.remove()
      candidates.length=localCount
    }else if(other.length&&!choice.querySelector('[data-external]')){
      group('Link from another case',other)
      choice.lastElementChild.dataset.external=''
    }
    refresh()
  }
  const initial=candidates.findIndex(({p})=>p.id===current?.clientPartyId)
  if(initial>=0)choice.value=String(initial)
  choice.onchange=refresh
  confidential.onchange=privacy
  privacy()

  return data=>{
    const {clientPhone,clientEmail,...fields}=data
    let record=current?{...current,...fields}:fields
    delete record.clientPartyId
    let linked=[],party
    if(choice.value==='new'){
      if(!fields.client)throw Error('Enter the client name.')
      party={id:crypto.randomUUID(),role:'Client',title:fields.client,phone:clientPhone,email:clientEmail,updated:Date.now()}
      record=change(record,'people',party)
    }else if(choice.value){
      const selected=candidates[choice.value]
      if(!selected)throw Error('Choose a client again.')
      if(selected.c===current)party=selected.p
      else ({record,party,linked}=linkPerson(selected.c,selected.p,record,'Client'))
    }
    if(party){
      record.clientPartyId=party.id
      record.client=party.title
    }
    return {record,linked}
  }
}
