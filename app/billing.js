import {balance,received,locked,statement} from './ledger.js'
import {invoicePaise} from './hearing-outcome.js'
import {esc,top} from './desk.js'
import {dateLabel,today} from './model.js'
import {native,invoke} from './native.js'

const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0})
const flows=rows=>rows.flatMap(c=>(c.invoices||[]).map(r=>({...r,c}))).sort((a,b)=>a.due.localeCompare(b.due))
const total=rows=>money(rows.reduce((n,r)=>n+(r.paid?r.paise:balance(r)),0))
const status=r=>r.paid?'paid':r.due<today()?'overdue':'pending'
const labels={all:'All invoices',outstanding:'Outstanding',received:'Received',overdue:'Overdue',pending:'Pending',paid:'Paid'}
const accepts=(state,r)=>state==='all'||(state==='received'?received(r)>0:state==='outstanding'?!r.paid:status(r)===state)

export function totals(cases,scope='all'){
  const rows=flows(cases)
  return `<div class="totals">${['outstanding','overdue','received'].map(key=>
    `<a href="#billing/${scope}/${key}"><span>${labels[key]}</span><strong>${key==='received'?money(rows.reduce((n,r)=>n+received(r),0)):total(rows.filter(r=>accepts(key,r)))}</strong></a>`).join('')}</div>`
}

export function page(cases,action,id){
  const focus=cases.find(c=>c.id===id)
  const list=focus?[focus]:cases
  return top('Billing',list.some(c=>!c.archived)?action('invoice','plus','Add invoice','primary'):'')+`<div class="practice-body">
    <div class="row"><h1>${focus?esc(focus.title):'Invoices'}</h1>${focus?'<a href="#billing">All invoices</a>':''}</div>
    ${totals(list,focus?.id)}
    <div class="invoice-tools">
      <input type="search" id="invoice-search" aria-label="Find invoice" placeholder="Find a client, case or invoice" autocomplete="off">
      <select id="invoice-state" aria-label="Payment status">${Object.entries(labels).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select>
      <output id="invoice-count"></output>
    </div>
    <section class="block invoices"></section>
    <p>Open a case ledger to bill time, record partial payments and review receipts. Outstanding includes overdue invoices.</p></div>`
}

export function bind(cases,action,id,state,query=''){
  const find=document.querySelector('#invoice-search'),filter=document.querySelector('#invoice-state')
  const focus=cases.find(c=>c.id===id)
  const rows=flows(focus?[focus]:cases)
  filter.value=Object.hasOwn(labels,state)?state:'all'
  find.value=query
  function draw(){
    const q=find.value.toLowerCase().trim()
    const visible=rows.filter(r=>accepts(filter.value,r)&&(!q||((focus||!r.c.confidential)&&
      [r.title,r.id,r.c.title,r.c.number,r.c.client].some(v=>v?.toLowerCase().includes(q)))))
    document.querySelector('#invoice-count').textContent=visible.length+' · '+(filter.value==='received'?money(visible.reduce((n,r)=>n+received(r),0)):total(visible))
    document.querySelector('.invoices').innerHTML=visible.map(r=>{
      const state=status(r)
      const stamp=r.paid&&r.paidAt?new Date(r.paidAt).toLocaleDateString('en-IN'):''
      const edit=!r.c.archived&&!r.paid&&!locked(r)?action('edit-invoice','pen','Edit invoice','icon',r.id):''
      const pdf=native?action('invoice-pdf','doc',r.paid?'Save receipt':'Save invoice','icon',r.id):''
      return `<div class="invoice" data-invoice-case="${esc(r.c.id)}">
        <a href="#case/${r.c.id}">${esc(r.c.title)}<em>${esc(r.title)}</em></a>
        <span>${esc(r.c.client)}</span><span>Due ${dateLabel(r.due)}</span><strong>${money(filter.value==='received'?received(r):r.paid?r.paise:balance(r))}${!r.paid&&received(r)?`<em>of ${money(r.paise)}</em>`:""}</strong>
        <span><span class="stage-dot" data-stage="${state==='pending'?'Open':labels[state]}">${labels[state]}</span>${stamp?`<em>${stamp}</em>`:''}</span>
        <div class="invoice-actions"><a href="#practice/${esc(r.c.id)}/finance">Ledger</a>${edit}${pdf}${locked(r)?"":r.c.archived?'Archived':action('settle',r.paid?'history':'check',r.paid?'Mark unpaid':'Mark paid','',r.id)}</div></div>`
    }).join('')||`<p>${rows.length?'No matching invoices.':'No invoices yet. Add an invoice to an active case to get started.'}</p>`
  }
  find.oninput=draw
  filter.onchange=()=>{
    history.replaceState(null,'','#billing/'+(focus?.id||'all')+'/'+filter.value)
    draw()
  }
  draw()
}

export function handle(key,id,cases,caseId,modal,update,notify){
  const current=cases.find(c=>c.id===caseId)
  const row=current?.invoices?.find(r=>r.id===id)
  if(key!=='invoice'&&!row)throw Error('Invoice unavailable. Reopen Billing.')
  if(key==='invoice-pdf'){
    const body=[current.title,current.number,current.client,row.title,statement(row),
      'Reference '+row.id,'Due '+dateLabel(row.due),row.paid?(row.paidAt?'Paid on '+new Date(row.paidAt).toLocaleDateString('en-IN'):'Paid · date not recorded'):'Outstanding']
    return invoke('export_pdf',{title:row.paid?'Payment receipt':'Invoice',body:body.filter(Boolean).join('\n')})
      .then(saved=>{if(saved)notify(row.paid?'Receipt saved':'Invoice saved')})
  }
  if(row&&locked(row))throw Error('Manage this invoice in the ledger.')
  if(current?.archived)throw Error('Restore this case before editing invoices.')
  const replace=edited=>update({...current,invoices:current.invoices.map(r=>r.id===id?edited:r)})
  if(key==='settle')return replace({...row,paid:!row.paid,paidAt:row.paid?null:Date.now()})
  if(row?.paid)throw Error('Paid invoices cannot be edited.')
  modal(row?'Edit invoice':'Add invoice',`${row?`<p>${esc(current.title)}</p>`:`<label>Case<select name="caseId" required>${cases.filter(c=>!c.archived).map(c=>`<option value="${c.id}" ${caseId===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select></label>`}
    <label>Description<input name="title" required maxlength="160" value="${esc(row?.title)}"></label>
    <div class="pair"><label>Amount (₹)<input name="amount" type="number" min=".01" max="999999999" step=".01" value="${row?(row.paise/100).toFixed(2):''}" required></label>
    <label>Due date<input name="due" type="date" value="${esc(row?.due||today(7))}" required></label></div>`,'Save invoice',data=>{
    if(!data.title)throw Error('Enter an invoice description.')
    const paise=invoicePaise(data.amount)
    const fields={title:data.title,due:data.due,paise}
    if(row)return replace({...row,...fields})
    const c=cases.find(c=>c.id===data.caseId&&!c.archived)
    if(!c)throw Error('Choose an active case.')
    return update({...c,invoices:[...(c.invoices||[]),{...fields,id:crypto.randomUUID(),paid:false}]})
  })
}
