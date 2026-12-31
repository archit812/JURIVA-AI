import {esc} from './desk-text.js'
import {today,dateLabel} from './model.js'
import {change,items,listing,listingKeys,scheduleText} from './matter-data.js'

const currency=paise=>(paise/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const normalized=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
const bill=(c,id)=>c.invoices?.find(x=>x.hearingId===id)
const clients=c=>items(c,'people').filter(p=>['Client','Represented party'].includes(p.role))

// User-entered rupees must map to whole paise without rounding an invoice.
export function invoicePaise(input){
  const value=String(input).trim()
  if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value))throw Error('Enter an amount with up to two decimal places.')
  const [whole,fraction='']=value.split('.')
  const paise=Number(whole)*100+Number(fraction.padEnd(2,'0'))
  if(!Number.isSafeInteger(paise)||paise<1||paise>99999999900)throw Error('Enter an amount between ₹0.01 and ₹999,999,999.')
  return paise
}

function nextListing(c,data,editing){
  if(editing||data.keepListing)return listing(c)
  return Object.fromEntries(listingKeys.map(k=>[k,data['next_'+k]||'']))
}

export function clientMessage(c,hearing,person){
  return `Dear ${person.title},\n\nCase: ${c.title}\nHearing on ${dateLabel(hearing.date)}: ${hearing.title}\nNext hearing: ${c.date?scheduleText(c):'Pending'}\n\nPlease confirm receipt.`
}

export function outcomeFields(c,row){
  const existing=bill(c,row.id)
  return `<section class="outcome-review">
    <h3>Review changes</h3>
    ${row.id?'':`<label class="row"><input type="checkbox" name="keepListing">Keep the current listing</label>`}
    <p data-listing></p>
    ${existing?`<p>Linked invoice · ${currency(existing.paise)} · ${existing.paid?'Paid':'Due '+dateLabel(existing.due)}. Edit charges in Billing.</p>`:`
      <label class="row"><input type="checkbox" name="charge">Create a hearing fee invoice</label>
      <div class="pair" data-fee hidden>
        <label>Fee (₹)<input type="number" name="fee" min=".01" max="999999999" step=".01" required></label>
        <label>Due date<input type="date" name="feeDue" value="${today(7)}" required></label>
      </div>`}
    <details><summary>Client update preview</summary><div class="copy" data-message></div></details>
    <p>Saving never sends a message. Review the recipient and wording from the saved hearing.</p>
  </section>`
}

export function bindOutcome(c,row,form){
  const controls=form.elements
  const recipient=clients(c).find(p=>p.id===c.clientPartyId)||clients(c)[0]
  function update(){
    for(const key of listingKeys){
      const element=controls.namedItem('next_'+key)
      if(element)element.disabled=!!controls.namedItem('keepListing')?.checked
    }
    const data=Object.fromEntries(new FormData(form))
    const next=nextListing(c,data,!!row.id)
    const fee=form.querySelector('[data-fee]')
    if(fee){
      fee.hidden=!data.charge
      for(const el of fee.querySelectorAll('input'))el.disabled=fee.hidden
    }
    form.querySelector('[data-listing]').textContent=(row.id||data.keepListing?'Unchanged · '+scheduleText(c):
      'Current · '+scheduleText(c)+'\nAfter saving · '+(next.date?scheduleText(next):'No next hearing scheduled'))
    form.querySelector('[data-message]').textContent=recipient?
      clientMessage({...c,...next},{...data,title:data.title||'…'},recipient):'Add a client or represented party in Parties to prepare an update.'
  }
  form.addEventListener('input',()=>{form.querySelector('#error').textContent='';update()})
  form.addEventListener('change',update)
  update()
}

// The outcome, next listing and optional fee share one case revision. Form-only
// billing and preview controls must never enter the hearing register or chat.
export function recordOutcome(c,row,data){
  const next=nextListing(c,data,!!row.id)
  if(!row.id&&!data.keepListing){
    if(!next.date&&[next.time,next.bench,next.room,next.purpose,next.itemNumber].some(Boolean))throw Error('Enter the next hearing date or clear the next listing.')
    if(next.date&&next.date<data.date)throw Error('The next hearing cannot precede this hearing.')
    if(next.date===data.date&&next.time&&data.time&&next.time<=data.time)throw Error('Choose a later time for a same-day hearing.')
  }
  const {title,date,time,room,bench,purpose,detail,source,page}=data
  const entry={...row,itemNumber:data.itemNumber||"",title,date,time,room,bench,purpose,detail,source,page,id:row.id||crypto.randomUUID(),updated:Date.now()}
  const duplicate=items(c,'hearings').find(h=>h.id!==row.id&&h.date===date&&normalized(h.title)===normalized(title)&&(!time||!h.time||h.time===time))
  if(duplicate)throw Error('This hearing outcome is already recorded. Edit that hearing to make changes or add a fee.')
  const updated=change({...c,...next},'hearings',entry)
  if(data.charge){
    if(bill(c,entry.id))throw Error('This hearing already has an invoice.')
    if(!data.feeDue)throw Error('Choose an invoice due date.')
    const invoice={id:crypto.randomUUID(),hearingId:entry.id,title:'Hearing fee · '+dateLabel(date),
      paise:invoicePaise(data.fee),due:data.feeDue,paid:false}
    updated.invoices=[...(c.invoices||[]),invoice]
  }
  return updated
}

export function outcomeActions(c,r){
  const invoice=bill(c,r.id)
  const options=clients(c)
  return `<div class="row outcome-actions">
    ${invoice?`<a href="#billing/${esc(c.id)}">Hearing fee · ${currency(invoice.paise)} · ${invoice.paid?'Paid':'Outstanding'} →</a>`:''}
    ${c.archived?'':options.length?options.map(p=>`<button type="button" class="flat" data-practice="hearing-client" data-cid="${esc(c.id)}" data-row="${esc(p.id)}" data-hearing="${esc(r.id)}">Update ${esc(p.title)}</button>`).join(''):
      `<a href="#case/${esc(c.id)}/file/people">Add a client →</a>`}
  </div>`
}
