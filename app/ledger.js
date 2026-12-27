import {invoicePaise} from './hearing-outcome.js'
import {today} from './model.js'

export const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0})
const sum=(rows,key)=>rows.reduce((n,x)=>n+key(x),0)
export const received=r=>r.paid?r.paise:sum(r.payments||[],p=>p.paise)
export const balance=r=>r.paise-received(r)
export const credit=c=>sum(c.ledger||[],x=>x.kind==='Retainer'?x.paise:0)-
  sum(c.invoices||[],r=>sum(r.payments||[],p=>p.kind==='Retainer'?p.paise:0))
export const locked=r=>!!(r.lines||r.payments?.length)
export function available(c){
  const billed=new Set((c.invoices||[]).flatMap(r=>r.lines||[]))
  return (c.ledger||[]).filter(e=>e.kind!=='Retainer'&&!billed.has(e.id)&&!e.internal)
}
export function entry(data){
  const {kind,title,date}=data
  if(!title||!date||!['Hourly','Fixed fee','Expense','Retainer'].includes(kind))throw Error('Check the description, date and type.')
  const amount=invoicePaise(data.amount)
  const minutes=kind==='Hourly'?Number(data.minutes):0
  if(kind==='Hourly'&&(!Number.isInteger(minutes)||minutes<1||minutes>1440))throw Error('Enter 1 to 1,440 whole minutes.')
  const paise=minutes?Math.round(amount*minutes/60):amount
  if(!paise||paise>99999999900)throw Error('Check the calculated fee.')
  return {id:crypto.randomUUID(),date,title,kind,minutes,rate:minutes?amount:0,paise,internal:kind==='Expense'&&!!data.internal}
}
export function prepareInvoice(c,data,ids){
  const lines=available(c).filter(e=>ids.includes(e.id))
  if(!lines.length||lines.length!==ids.length)throw Error('Select unbilled entries only.')
  const base=sum(lines,e=>e.paise)
  const rate=Number(data.rate)
  if(!/^\d{1,3}(\.\d{1,2})?$/.test(data.rate)||rate>100)throw Error('Check the GST percentage.')
  const bp=Math.round(rate*100)
  const split=data.tax==='CGST + SGST'
  const tax=split?2*Math.round(base*bp/20000):Math.round(base*bp/10000)
  if(base+tax>99999999900)throw Error('Invoice amount exceeds the limit.')
  if(!data.title||!data.serial||!data.supplier||!data.customer||!data.due||!data.issued||data.due<data.issued)
    throw Error('Check the parties, invoice number, description and dates.')
  if(rate&&(!data.gstin||!data.place||!data.sac))throw Error('Enter the supplier GSTIN, place of supply and service code.')
  const {title,serial,supplier,customer,due,issued,gstin,place,sac}=data
  return {id:crypto.randomUUID(),title,serial,supplier,customer,due,issued,gstin,place,sac,base,rate,tax,split,
    paise:base+tax,paid:false,lines:ids,details:lines.map(e=>[e.date,e.title,e.minutes?e.minutes+' min @ '+money(e.rate)+'/h':e.kind,money(e.paise)].join(' · '))}
}
export function payment(c,row,data,cases){
  if(!row||row.paid)throw Error('Choose an unpaid invoice.')
  const paise=invoicePaise(data.amount)
  if(paise>balance(row))throw Error('Amount exceeds the outstanding balance.')
  const {kind,reference}=data
  if(kind==='Retainer'&&paise>credit(c))throw Error('Insufficient retainer balance.')
  if(!reference||cases.some(x=>x.invoices?.some(r=>r.payments?.some(p=>p.reference.toLowerCase()===reference.toLowerCase()))))
    throw Error('Enter a unique receipt reference.')
  const paid=paise===balance(row)
  const at=Date.now()
  const payments=[...(row.payments||[]),{kind,reference,at,paise}]
  return {...c,invoices:c.invoices.map(r=>r.id===row.id?{...row,payments,paid,paidAt:paid?at:null}:r)}
}
export function statement(r){
  return [r.serial&&'Invoice no. '+r.serial,r.issued&&'Issued '+r.issued,r.supplier,r.gstin&&'Supplier GSTIN '+r.gstin,
    r.customer&&'Bill to '+r.customer,r.place&&'Place of supply '+r.place,r.sac&&'SAC '+r.sac,
    ...(r.details||[]),r.base&&'Subtotal '+money(r.base),
    r.tax?(r.split?`CGST ${r.rate/2}% ${money(r.tax/2)} · SGST ${r.rate/2}% ${money(r.tax/2)}`:`IGST ${r.rate}% ${money(r.tax)}`):'',
    'Total INR '+(r.paise/100).toFixed(2),...(r.payments||[]).map(p=>[new Date(p.at).toLocaleDateString('en-IN'),p.kind,p.reference,money(p.paise)].join(' · ')),
    'Received '+money(received(r))+' · Balance '+money(balance(r))].filter(Boolean).join('\n')
}
export function report(cases){
  const rows=cases.flatMap(c=>c.invoices||[])
  const revenue=sum(rows,r=>r.paise-(r.tax||0))
  const cost=sum(cases,c=>sum(c.ledger||[],e=>e.kind==='Expense'?e.paise:0))
  return {revenue,cost,profit:revenue-cost,received:sum(rows,received),due:sum(rows,balance),retainer:sum(cases,credit)}
}
export const reminder=(c,r)=>`Dear ${c.client||'Client'},\n\nPlease arrange payment of ${money(balance(r))} for ${r.title}, due ${r.due}.\nInvoice reference: ${r.serial||r.id}.\n\nPlease share the payment reference if already paid.`
