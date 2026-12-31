import {esc} from './desk.js'
import {outcomeFields,bindOutcome,recordOutcome} from './hearing-outcome.js'
import {today} from './model.js'
import {groups,items,change,normalize,listing,pending,scheduleText} from './matter-data.js'

export function field(name,label,value='',type='text',attrs=''){
  const input=type==='textarea'
    ? `<textarea name="${name}" rows="3" maxlength="12000" ${attrs}>${esc(value)}</textarea>`
    : `<input name="${name}" type="${type}" maxlength="240" value="${esc(value)}" ${attrs}>`
  return `<label>${label}${input}</label>`
}
export function select(name,label,value,options){
  return `<label>${label}<select name="${name}">${options.map(opt=>{
    const [id,text]=Array.isArray(opt)?opt:[opt,opt]
    return `<option value="${esc(id)}" ${id===value?'selected':''}>${esc(text)}</option>`
  }).join('')}</select></label>`
}
export const pair=(left,right)=>`<div class="pair">${left}${right}</div>`
const check=(name,label,checked)=>`<label class="row"><input type="checkbox" name="${name}" ${checked?'checked':''}>${label}</label>`
const extra=(title,fields,open)=>`<details class="record-more" ${open?'open':''}><summary>${title}</summary>${fields}</details>`
export function scheduleFields(c,prefix=''){
  const f=(k,label,type)=>field(prefix+k,label,c[k],type)
  return pair(f('date','Next hearing','date'),f('time','Hearing time','time'))+
    `<p data-slot="${esc(c.id)}" role="status" hidden></p>`+
    pair(f('room','Courtroom'),f('bench','Bench'))+pair(f('itemNumber','Item number'),f('purpose','Purpose of hearing'))
}
export function schedule(c,modal,save){
  modal('Schedule hearing',scheduleFields(c)+'<p>Update the listing here. Use Record hearing to save an outcome and set the next date.</p>','Save listing',data=>{
    if(!data.date)throw Error('Enter a hearing date.')
    return save({...c,...data})
  })
}
function recordFields(c,key,r,editing,choose){
  const f=(k,label,type,attributes)=>field(k,label,r[k],type,attributes)
  const sel=(k,label,options)=>select(k,label,r[k],options)
  const day=(k,label)=>f(k,label,'date')
  const title=label=>f('title',label,'text','required autofocus')
  const doc=(k,label)=>sel(k,label,[['','None'],...c.docs.map(d=>[d.id,d.name])])
  const source=label=>pair(doc('source',label),f('page','Page','number','min="1" max="99999"'))
  const note=f('detail','Details','textarea')
  const date=f('date','Date','date','required')
  if(key==='people')return (r.contactId&&!c.confidential?check('unlink','Stop syncing this contact before saving',false)+'<p>Name, phone and email changes apply to all linked active cases.</p>':'')+title('Name')+
    pair(sel('role','Role',['Represented party','Opposing party','Client','Counsel','Witness','Court staff','Other']),f('phone','Phone','tel'))+
    f('email','Email','email')+pair(f('representative','Representative'),f('counsel','Counsel'))+
    extra('Authority, filings & service',f('authority','Authorization')+day('filed','Filing date')+
      pair(sel('service','Service',['Not recorded','Pending','Served','Returned','Not required']),day('served','Service date'))+
      f('method','Service method')+source('Proof of service'),editing)
  if(key==='events')return title('Event')+pair(date,sel('position','Fact status',['Unconfirmed','Agreed','Disputed']))+note+source('Evidence')
  if(key==='exhibits')return pair(f('number','Exhibit number','text','required'),sel('form','Document status',['Original','Copy','Certified copy','Electronic record']))+
    title('Description')+source('Source document')+f('witness','Proof witness')+check('bundle','Include in hearing index',r.bundle)+
    extra('Document history',pair(day('received','Received'),day('filed','Filed'))+
      pair(day('tendered','Tendered'),day('inspected','Original inspected'))+
      pair(day('certified','Certified'),sel('status','Paper copy',['Not recorded','Outstanding','On file','Returned','Not required'])),!!r.received)+
    extra('Admission & denial',pair(sel('position','Position',['Not recorded','Admitted','Denied','Partly admitted','Disputed']),day('decision','Recorded on'))+
      f('respondent','Party taking this position')+f('reason','Reason','textarea')+f('issue','Relevant issues')+doc('pleading','Linked pleading'),!!r.respondent)
  if(key==='tasks')return choose+title('Task')+pair(day('date','Due date'),sel('category','Category',['Preparation','Appointment','Client response','Court deadline','Limitation date','Document to carry','Question','Argument','Follow-up']))+
    pair(f('owner','Assigned to'),f('time','Due time','time'))+note+source('Related document')+check('bundle','Include in hearing checklist',r.bundle)
  if(key==='hearings')return '<div class="hearing-fields">'+title('Hearing outcome')+pair(date,f('time','Time','time'))+
    pair(f('room','Courtroom'),f('bench','Bench'))+pair(f('itemNumber','Item number'),f('purpose','Purpose'))+note+source('Order')+'</div><div class="hearing-next">'+
    (editing?'':extra('Next hearing · leave blank if pending',scheduleFields({id:c.id},'next_'),true))+outcomeFields(c,r)+'</div>'
  if(key==='closures')return title('Outcome')+date+note+source('Final order')+
    doc('certifiedFile','Certified copy')+sel('originals','Return of originals',['Pending','Returned','Not applicable'])+
    check('informed','Client informed',r.informed)+
    `<p>Closing archives this case as read-only and clears the next listing. ${pending(c).length} open tasks will leave the work queue. Restore the case to reopen it.</p>`
}

export function editEntry(c,key,id,modal,save,choices=[],defaults={}){
  if(!Object.hasOwn(groups,key)||c.archived)throw Error('Open an active case to edit its file.')
  const editing=!!id
  const row=editing?items(c,key).find(r=>r.id===id):
    key==='hearings'?{...listing(c),date:c.date||today()}:key==='closures'?{date:today()}:defaults
  if(!row)throw Error('This entry is no longer available.')
  const name=groups[key][1]
  const title=key==='closures'?'Close matter':key==='hearings'&&!editing?'Record hearing':(editing?'Edit ':'Add ')+name
  const choose=choices.length?select('caseId','Case',c.id,choices.map(v=>[v.id,v.title])):''
  const privacy=key==='tasks'&&defaults.prepId?'<p>Use a task name suitable for the case register. Private assessment notes stay in Preparation.</p>':''
  modal(title,privacy+recordFields(c,key,row,editing,choose),key==='closures'?'Close and archive':'Save '+name,data=>{
    const target=choices.length?choices.find(v=>v.id===data.caseId):c
    if(!target||target.archived)throw Error('Choose an active case.')
    delete data.caseId
    if(!data.title)throw Error('Enter a '+name+'.')
    if(data.page&&!data.source)throw Error('Choose the document for this page.')
    if(key==='exhibits'&&(!data.number||items(c,key).some(x=>x.id!==id&&normalize(x.number)===normalize(data.number))))throw Error('Use a unique exhibit number in this case.')
    if(key==='tasks'&&row.limitation){
      for(const k of ['date','category','detail'])data[k]=row[k]
    }
    if(key==='tasks'&&data.time&&!data.date)throw Error('Choose a due date for this time.')
    if(data.category==='Limitation date'&&!data.date)throw Error('Enter the limitation date.')
    if(key==='people'&&data.service==='Served'&&!data.served)throw Error('Enter the date of service.')
    if(key==='tasks'||key==='exhibits')data.bundle=!!data.bundle
    if(key==='closures')data.informed=!!data.informed
    let next=target
    if(key==='hearings')return save(recordOutcome(target,row,data))
    const entry={...row,...data,id:row.id||crypto.randomUUID(),updated:Date.now()}
    if(key==='people'){
      if(entry.unlink||target.confidential)delete entry.contactId
      delete entry.unlink
    }
    if(key==='closures'){
      if(target.date)entry.previousListing=scheduleText(target)
      next={...target,...listing({}),archived:true,closed:true,pinned:false}
    }
    next=change(next,key,entry)
    return save(next)
  })
  const form=document.querySelector('dialog form')
  if(key==='tasks'&&row.limitation){
    for(const k of ['date','category','detail'])form.elements[k].disabled=true
    form.querySelector('.fields').insertAdjacentHTML('afterbegin','<p>Use Recalculate deadline in Tasks to change this reviewed date and its basis.</p>')
  }
  if(key==='hearings')bindOutcome(c,row,form)
  if(choices.length){
    const picker=form.elements.namedItem('caseId')
    const source=form.elements.namedItem('source')
    picker.onchange=()=>{
      const chosen=choices.find(v=>v.id===picker.value)
      source.innerHTML=`<option value="">None</option>`+chosen.docs.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')
      form.elements.namedItem('page').value=''
    }
  }
  form.addEventListener('invalid',event=>{
    const section=event.target.closest('details')
    if(section)section.open=true
  },true)
}
