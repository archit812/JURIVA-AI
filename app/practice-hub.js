import {esc,top} from './desk.js'
import {field,pair,select} from './matter-forms.js'
import {today,dateLabel} from './model.js'
import {items,change} from './matter-data.js'
import {native,invoke} from './native.js'
import {available,balance,credit,entry,money,payment,prepareInvoice,reminder,report,statement} from './ledger.js'
import {portalView,portalAction} from './client-portal.js'
import {courtView,courtAction} from './practice-court.js'

const button=(key,title,id='')=>`<button type="button" data-work="${key}" data-ref="${esc(id)}">${title}</button>`
const group=(heading,content)=>`<section class="work-group"><h2>${heading}</h2>${content}</section>`
const line=(name,value,actions='')=>`<div class="work-line"><div><strong>${esc(name)}</strong><p>${esc(value)}</p></div><div>${actions}</div></div>`
const clientRoles=['Client','Represented party']
const people=c=>items(c,'people').filter(p=>clientRoles.includes(p.role))
const normalize=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
const price=(name,label,value='')=>field(name,label,value,'number','min=".01" max="999999999" step=".01" required')
const required=(name,label,value='',type='text')=>field(name,label,value,type,'required')
const close=()=>document.querySelector('dialog[open]')?.close()

function finance(c,cases){
  const peers=cases.filter(x=>!x.confidential&&x.client&&normalize(c.client)===normalize(x.client))
  const metrics=[['revenue','Billed ex GST'],['cost','Expenses'],['profit','After expenses'],['received','Received'],['due','Outstanding'],['retainer','Unused retainer']]
  function figures(list){
    const totals=report(list)
    return `<div class="work-figures">${metrics.map(([key,label])=>`<div>${label}<strong>${money(totals[key])}</strong></div>`).join('')}</div>`
  }
  const unbilled=available(c)
  const editable=!c.archived
  return group('Matter finances',figures([c])+(c.confidential||!peers.length?'':`<details><summary>${esc(c.client)} · ${peers.length} ${peers.length===1?'case':'cases'} with this client name</summary>${figures(peers)}${peers.map(x=>line(x.title,'After expenses '+money(report([x]).profit))).join('')}</details>`)+
    '<p>After expenses uses billed amounts less GST and logged costs. It excludes overhead and unbilled time. Client totals omit private cases.</p>')+
    group('Time & charges',(editable?`<div class="work-controls">${c.timer?button('stop','Review timer')+button('discard','Discard timer'):button('start','Start timer')}${button('entry','Add entry')}${unbilled.length?button('bill','Prepare invoice'):''}</div>`:'')+
    (c.timer?`<p>Timing since ${esc(new Date(c.timer).toLocaleString())}</p>`:'')+
    (c.ledger||[]).slice().reverse().map(e=>line(e.title,[e.date,e.kind,e.minutes&&e.minutes+' min',money(e.paise),e.kind==='Retainer'?'Deposit':e.internal?'Internal':unbilled.includes(e)?'Unbilled':'Billed'].filter(Boolean).join(' · '),editable&&unbilled.includes(e)?button('remove','Remove',e.id):'')).join(''))+
    group('Invoices',`<a href="#billing/${esc(c.id)}">Billing & PDF exports →</a>`+
      (c.invoices||[]).map(r=>line(r.title,(r.paid?'Paid':money(balance(r))+' due '+dateLabel(r.due))+' · '+(r.serial||r.id),button('details','Details',r.id)+(editable&&!r.paid?button('collect','Record payment',r.id)+button('remind','Remind',r.id):''))).join(''))
}

function financeAction(key,id,ctx){
  const {c,cases,modal,save}=ctx
  const row=c.invoices?.find(x=>x.id===id)
  if(key==='details')return modal('Invoice details',`<p>Reference · ${esc(row.id)}</p><pre class="work-preview">${esc(statement(row))}</pre>`,'Done',close)
  if(c.archived)throw Error('Restore this case before editing.')
  if(key==='start')return save({...c,timer:Date.now()})
  if(key==='discard')return modal('Discard timer?','<p>This time will not be billed.</p>','Discard',()=>save({...c,timer:null}))
  if(key==='remove'&&available(c).some(x=>x.id===id))return modal('Remove unbilled entry?','','Remove',()=>save({...c,ledger:c.ledger.filter(x=>x.id!==id)}))
  if(key==='entry'||key==='stop'){
    const stop=key==='stop'
    const minutes=stop?Math.max(1,Math.ceil((Date.now()-c.timer)/60000)):''
    return modal('Review entry',pair(select('kind','Type','Hourly',stop?['Hourly']:['Hourly','Fixed fee','Expense','Retainer']),required('date','Date',today(),'date'))+
      required('title','Description')+pair(price('amount','Amount or hourly rate (₹)'),field('minutes','Minutes for hourly work',minutes,'number','step="1"'))+
      '<label class="row"><input name="internal" type="checkbox">Expense only · absorb this cost</label>','Save entry',data=>
      save({...c,timer:stop?null:c.timer,ledger:[...(c.ledger||[]),entry(data)]}))
  }
  if(key==='bill'){
    const rows=available(c)
    modal('Prepare invoice',rows.map((e,i)=>`<label class="row"><input type="checkbox" name="line${i}" checked>${esc(e.title)} · ${money(e.paise)}</label>`).join('')+
      pair(required('serial','Invoice number'),required('title','Description','Professional services'))+
      pair(required('issued','Issue date',today(),'date'),required('due','Due date',today(7),'date'))+
      required('supplier','Supplier and address')+required('customer','Client, address and GSTIN if applicable',c.client)+
      pair(field('gstin','Supplier GSTIN'),field('place','Place of supply'))+
      pair(field('sac','Service code'),select('tax','Tax type','IGST',['IGST','CGST + SGST']))+
      field('rate','Total GST % on selected entries','0','number','required min="0" max="100" step=".01"')+
      '<p>Check tax treatment and rounding before issuing. Group different rates on separate invoices.</p><pre class="work-preview" data-summary></pre>','Create invoice',data=>{
        if(cases.some(x=>x.invoices?.some(r=>r.serial&&normalize(r.serial)===normalize(data.serial))))throw Error('Invoice number already used.')
        const invoice=review(data)
        return save({...c,invoices:[...(c.invoices||[]),invoice]})
      })
    const form=document.querySelector('dialog[open] form')
    const review=data=>prepareInvoice(c,data,rows.filter((_,i)=>data['line'+i]).map(x=>x.id))
    form.oninput=()=>{
      const out=form.querySelector('[data-summary]')
      try{out.textContent=statement(review(Object.fromEntries(new FormData(form))))}
      catch(e){out.textContent=e.message}
    }
    form.oninput()
    return
  }
  if(key==='collect'){
    modal('Record payment',`<p>Due ${money(balance(row))} · Retainer ${money(credit(c))}</p>`+
      pair(select('kind','Method','Bank',['Bank','Cash','Retainer',...(native?['Razorpay']:[])]),price('amount','Received (₹)',(balance(row)/100).toFixed(2)))+
      required('reference','Receipt or payment ID')+`<div data-gateway hidden><p>Verify a captured INR payment against invoice ${esc(row.id)} in Razorpay notes.invoice_id. Credentials go to Razorpay for this lookup only.</p>${field('merchant','Live key ID','','text','autocomplete="off"')}${field('secret','Secret','','password','autocomplete="off"')}</div>`,'Verify & record',async data=>{
        const next=payment(c,row,data,cases)
        if(data.kind==='Razorpay'){
          const paid=next.invoices.find(x=>x.id===id).payments.at(-1)
          form.elements.secret.value=''
          await invoke('verify_receipt',{merchant:data.merchant,secret:data.secret,reference:data.reference,invoice:id,amount:paid.paise})
        }
        await save(next)
      })
    const form=document.querySelector('dialog[open] form')
    form.onchange=()=>{form.querySelector('[data-gateway]').hidden=form.elements.kind.value!=='Razorpay'}
    return
  }
  if(key==='remind')return compose(ctx,reminder(c,row))
}


function compose({c,modal,save},body=''){
  const contacts=people(c)
  modal('Review client message',select('recipient','Recipient','',[['','Choose a client'],...contacts.map(p=>[p.id,[p.title,p.phone,p.email].filter(Boolean).join(' · ')])])+
    select('channel','Action','Copy',['Copy',...(native?['Mail draft','WhatsApp draft']:[])])+
    required('body','Message',body,'textarea')+'<p>Review before handing off. Drafts still need sending in the other app. A copy is recorded here as a draft.</p>','Continue',async data=>{
      const p=contacts.find(x=>x.id===data.recipient)
      if(!p||!data.body)throw Error('Select a client in Parties and enter a message.')
      if(data.channel==='Mail draft'){
        if(!p.email)throw Error('Add an email address in Parties.')
        await invoke('client_email',{recipient:p.email,subject:'Case update',body:data.body})
      }else if(data.channel==='WhatsApp draft'){
        await invoke('whatsapp_draft',{number:(p.phone||'').replace(/[()\s+-]/g,''),body:data.body})
      }else await navigator.clipboard.writeText(data.body)
      return log(c,save,{date:today(),who:p.title,kind:data.channel+' · draft',body:data.body})
    })
}
function log(c,save,row){
  return save({...c,communications:[{...row,id:crypto.randomUUID(),at:Date.now()},...(c.communications||[])]})
}
function clients(c,cases){
  const check=[...items(c,'people'),...(c.client?[{title:c.client,role:'Client'}]:[])]
  const matches=[]
  for(const other of cases.filter(x=>x!==c&&!x.confidential&&!c.confidential)){
    const roles=[...items(other,'people')]
    if(other.client&&!roles.some(p=>normalize(p.title)===normalize(other.client)))roles.push({title:other.client,role:'Client'})
    for(const p of roles){
      const match=check.find(q=>['title','email','contactId'].some(k=>normalize(q[k])&&normalize(q[k])===normalize(p[k]))||
        (p.phone?.replace(/\D/g,'').length>=7&&p.phone.replace(/\D/g,'')===q.phone?.replace(/\D/g,'')))
      if(match)matches.push(line(p.title,match.role+' here · '+p.role+' in '+other.title+(other.archived?' (archived)':''),`<a href="#case/${esc(other.id)}/file/people">Review</a>`))
    }
  }
  return group('Profiles & conflict review',`<a href="#case/${esc(c.id)}/file/people">Manage parties →</a>`+
    people(c).map(p=>line(p.title,[p.role,p.phone,p.email].filter(Boolean).join(' · '))).join('')+
    '<p>Potential matches across active and archived cases by name, linked profile, phone or email. Private cases are excluded. Verify identities and roles manually.</p>'+matches.join(''))+
    group('Appointments',`<a href="#case/${esc(c.id)}/file/tasks">Manage in tasks →</a> ${c.archived?'':button('appointment','Add appointment')}`+
      items(c,'tasks').filter(t=>t.category==='Appointment').map(t=>line(t.title,[t.date,t.time,t.done?'Completed':''].join(' '))).join(''))+
    group('Communication history',(c.archived?'':button('compose','Prepare update')+button('log','Log contact'))+
      (c.communications||[]).map(r=>line(r.who+' · '+r.kind,r.date+' · '+r.body)).join(''))
}
function clientAction(key,ctx){
  const {c,save,modal}=ctx
  if(c.archived)throw Error('Restore this case first.')
  if(key==='compose')return compose(ctx)
  if(key==='log')return modal('Log contact',required('who','Contact',c.client)+pair(select('kind','Channel','Call',['Call','Email','WhatsApp','Meeting','Letter']),required('date','Contact date',today(),'date'))+required('body','Record','','textarea'),'Save record',data=>log(c,save,data))
  if(key==='appointment')return modal('Add appointment',required('title','Meeting')+pair(required('date','Date',today(),'date'),required('time','Time','','time')),'Save appointment',data=>{
    if(!data.title||items(c,'tasks').some(t=>t.date===data.date&&t.time===data.time&&!t.done))throw Error('Check the title or choose an available time.')
    return save(change(c,'tasks',{...data,id:crypto.randomUUID(),category:'Appointment',bundle:false,updated:Date.now()}))
  })
}

export function mountPractice(host,cases,id,source,api){
  const c=cases.find(x=>x.id===id)
  const sections={court:['Court & filing',courtView,courtAction],clients:['Clients',clients,(key,id,ctx)=>clientAction(key,ctx)],
    exchange:['Client portal',portalView,portalAction],finance:['Time & fees',finance,financeAction]}
  const tab=Object.hasOwn(sections,source)?source:'court'
  const [,draw,act]=sections[tab]
  const ctx={...api,c,cases,host,button,group,line,required,close}
  host.innerHTML=top('Practice',`<a href="#case/${esc(id)}">Back to case</a>`)+`<div class="practice-body"><h1>${esc(c.title)}</h1>
    <nav>${Object.entries(sections).map(([key,[title]])=>`<a href="#practice/${esc(id)}/${key}" ${key===tab?'aria-current="page"':''}>${title}</a>`).join('')}</nav>
    ${draw(c,cases,ctx)}</div>`
  host.onclick=e=>{
    const el=e.target.closest('[data-work]')
    if(el)api.run(()=>act(el.dataset.work,el.dataset.ref,ctx))
  }
}
