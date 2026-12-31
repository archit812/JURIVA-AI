import {defaults,eventTimes,readTiming,timingFields} from './reminder-time.js'
import {native,invoke} from './native.js'
import {personal} from './recovery.js'
import {pending,scheduleText} from './matter-data.js'
import {getFile} from './store.js'
import {pages} from './document-engine.js'
import {describe,today} from './model.js'
import {esc} from './desk-text.js'
import {field,select,pair,schedule} from './matter-forms.js'
import {deadline,calculate} from './deadline.js'

const errors=new Map()
export function calendarEvents(c){
  const events={}
  if(!c.calendarEnabled||c.archived)return events
  function add(key,row,title){
    if(!row.date)return
    const {start,alarms}=c.calendarTiming?eventTimes(row,readTiming(c.calendarTiming)):
      {start:Date.parse(row.date+'T'+(row.time||'09:00'))}
    if(!Number.isFinite(start))throw Error('Check hearing and task dates.')
    if(start>=Date.now())events[key]={start,title,...(alarms?{alarms}:{})}
  }
  add('hearing',c,'Juriva hearing')
  for(const t of pending(c))add('task-'+t.id,t,t.category==='Appointment'?'Juriva appointment':'Juriva deadline')
  return events
}
export async function syncCalendar(c,previous,notify){
  if(!native||!personal()||(!c.calendarEnabled&&!previous?.calendarEnabled))return
  try{
    const events=calendarEvents(c)
    // The settings dialog already applied an explicit toggle before persisting.
    if(previous&&(previous.calendarEnabled!==c.calendarEnabled||JSON.stringify(previous.calendarTiming)!==JSON.stringify(c.calendarTiming))&&c.archived===previous.archived){
      errors.delete(c.id)
      return
    }
    if(previous&&!errors.has(c.id)&&JSON.stringify(events)===JSON.stringify(calendarEvents(previous)))return
    await invoke('sync_calendar',{cid:c.id,events,authorize:false})
    errors.delete(c.id)
  }catch(e){
    errors.set(c.id,e.message)
    setTimeout(()=>notify('Case saved. Calendar may be out of date. Retry in Practice.'),600)
  }
}
export function matchLines(c,text){
  const ids=[c.cnr,c.number].map(x=>String(x||'').trim().toUpperCase()).filter(x=>x&&/\d/.test(x))
  if(!ids.length)throw Error('Add a case number or CNR first.')
  const patterns=ids.map(s=>new RegExp('(?:^|[^A-Z0-9/])'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s*')+'(?=$|[^A-Z0-9/])'))
  return [...new Set(text.split(/\r?\n/).filter(line=>patterns.some(re=>re.test(line.toUpperCase()))))].slice(0,25).map(s=>s.slice(0,400))
}
async function publicPDF(url){
  return new Uint8Array(await invoke('court_pdf',{url}))
}
async function listText(url){
  const rows=await invoke('case_pages',await publicPDF(url),{headers:{'x-format':'pdf','x-layout':'1'}})
  const text=rows.map(r=>typeof r==='string'?r:r.text).join('\n')
  if(!text.trim())throw Error('Unreadable list. Import the PDF and run OCR or paste text manually.')
  return text
}
const checked=new Map()
export function monitorLists(getCases,notify){
  let busy=false
  async function check(){
    if(busy||!personal()||!native)return
    busy=true
    try{
      const watching=getCases().filter(x=>!x.archived&&x.watchUrl)
      for(const url of new Set(watching.map(c=>c.watchUrl))){
        let text
        try{text=await listText(url)}catch{notify('Court list unavailable. Check manually in Practice.');continue}
        for(const c of getCases().filter(x=>!x.archived&&x.watchUrl===url)){
          const rows=matchLines(c,text)
          if(rows.length&&checked.get(c.id)!==rows.join('\n'))notify('Cause list match · '+c.title+' · Review in Practice')
          checked.set(c.id,rows.join('\n'))
        }
      }
    }finally{busy=false}
  }
  const run=()=>check().catch(e=>notify(e.message))
  setTimeout(run,10000)
  setInterval(run,30*60000)
}
export function courtView(c,cases,{button,group,line}){
  const mac=native&&personal()
  const disabled=c.archived
  return group('Hearing & reminders',line(c.number||'Next listing',scheduleText(c),disabled?'':button('schedule','Edit listing')+button('match','Check cause list'))+
    (disabled?'':button('holidays','Court holidays')+button('deadline','Calculate deadline')+(mac?button('calendar',c.calendarEnabled?'Manage Calendar':'Sync with Calendar')+button('order','Retrieve order')+button('watch','Monitor list'):''))+
    `<p>Holidays · ${esc(c.holidays||'None recorded')}${c.watchUrl?'\nWatching '+esc(c.watchUrl):''}${errors.has(c.id)?'\n'+esc(errors.get(c.id)):''}</p>
    <p>Use Edit case for the official eCourts status lookup. You can also add orders and text lists under Documents.</p>`)+
    group('E-filing review',`<p>Check PDF readability, size, filenames and the court’s filing requirements. Verify your final bundle against the court portal before submission.</p>${disabled?'':button('check','Check filing')} <a href="#packet/${esc(c.id)}">Prepare numbered PDF →</a>`+
      (c.filings||[]).map(f=>line(f.date,f.result)).join(''))
}
const links='<p>Direct public HTTPS PDF links on sci.gov.in, ecourts.gov.in, delhihighcourt.nic.in, bombayhighcourt.nic.in or hcmadras.tn.gov.in. No redirects or signed-in sessions.</p>'
export async function courtAction(key,id,{c,modal,save,host,required}){
  if(c.archived)throw Error('Restore the case first.')
  if(key==='schedule')return schedule(c,modal,save)
  if(key==='deadline')return deadline([c],modal,save)
  if(key==='holidays')return modal('Court holidays',field('holidays','Closure dates for this case · YYYY-MM-DD',c.holidays,'textarea'),'Save holidays',({holidays})=>{
    calculate({start:today(),days:1,holidays})
    return save({...c,holidays:[...new Set(holidays.split(/[\s,]+/).filter(Boolean))].sort().join(', ')})
  })
  if(key==='calendar'){
    modal('Mac Calendar',
    '<p>One-way sync to your default calendar, which may be shared. Juriva requests full calendar access. Future hearings and open tasks use generic titles. Untimed events start at 9 am or the later morning alert. Delivery depends on Calendar settings.</p>'+
    select('mode','Sync for this case','on',[['on',c.calendarEnabled?'Refresh reminders':'Enable reminders'],['off','Disable and remove linked events']])+
    '<fieldset data-timing><legend>Calendar alerts for this case</legend>'+timingFields(c.calendarEnabled&&!c.calendarTiming?
      {...defaults,zone:'local',before:'',morning:'',quietStart:'',quietEnd:''}:c.calendarTiming||defaults)+'</fieldset>',
    'Apply',async data=>{
      const next={...c,calendarEnabled:data.mode==='on'}
      if(next.calendarEnabled)next.calendarTiming=readTiming(data)
      await invoke('sync_calendar',{cid:c.id,events:calendarEvents(next),authorize:true})
      try{await save(next);errors.delete(c.id)}catch(e){
        await invoke('sync_calendar',{cid:c.id,events:calendarEvents(c),authorize:false})
        throw e
      }
    })
    const form=document.querySelector('dialog[open] [data-timing]').form
    form.elements.mode.onchange=()=>{
      const fields=form.querySelector('[data-timing]')
      fields.hidden=fields.disabled=form.elements.mode.value==='off'
    }
    return
  }
  if(key==='order')return modal('Retrieve order',links+required('url','Order PDF URL','','url')+required('title','Save as','Court order '+today()),'Retrieve PDF',async data=>{
    const bytes=await publicPDF(data.url)
    if(!data.title||/[\\/:\0]/.test(data.title))throw Error('Enter a file name.')
    const file=new File([bytes],data.title.replace(/\.pdf$/i,'')+'.pdf',{type:'application/pdf'})
    const doc={...describe(file),sourceUrl:data.url}
    return save({...c,docs:[...c.docs,doc]},[[doc.id,file]])
  })
  if(key==='watch')return modal('Monitor public list',links+field('url','PDF URL · clear to stop monitoring',c.watchUrl,'url')+
    '<p>Check now and every 30 minutes while Juriva is open and unlocked. Your case number stays on this device. Confirm matches before updating any dates.</p>','Save monitor',async({url})=>{
      const matches=url?matchLines(c,await listText(url)):[]
      if(url&&host.isConnected){
        return modal('Monitor public list',`<p>${matches.length?'Review matches in Check cause list.':'No current match. Check the list manually.'}</p><pre class="work-preview">${esc(matches.join('\n'))}</pre>`,'Start monitoring',()=>{
          checked.set(c.id,matches.join('\n'))
          return save({...c,watchUrl:url})
        })
      }
      checked.delete(c.id)
      await save({...c,watchUrl:url})

    })
  if(key==='match'){
    const choices=[['','Paste text'],...(c.watchUrl?[['watch','Monitored PDF']]:[]),...c.docs.map(d=>[d.id,d.name])]
    return modal('Check cause list',select('source','List',c.watchUrl?'watch':'',choices)+field('text','Or paste list text','','textarea')+field('date','Date printed on list','','date','required'),'Find matches',async data=>{
      const doc=c.docs.find(d=>d.id===data.source)
      const text=doc?(await pages(c,doc)).join('\n'):data.source==='watch'?await listText(c.watchUrl):data.text
      const matches=matchLines(c,text)
      if(!matches.length)throw Error('No exact identifier match. Check the list and formatting manually.')
      if(!host.isConnected)return
      modal('Review listing',`<pre class="work-preview">${esc(matches.join('\n'))}</pre><p>Current · ${esc(scheduleText(c))}</p>`+
        pair(required('date','Proposed date',data.date,'date'),field('time','Time','','time'))+
        field('bench','Bench')+field('room','Room')+field('purpose','Purpose')+
        '<label class="row"><input type="checkbox" name="checked" required>I verified the case and date. Blank listing fields will be cleared.</label>','Update listing',({checked,...next})=>save({...c,...next}))
    })
  }
  if(key==='check'){
    const docs=c.docs.filter(d=>/\.pdf$/i.test(d.name))
    if(!docs.length)throw Error('Add at least one PDF in Documents.')
    return modal('Check filing',docs.map((d,i)=>`<label class="row"><input type="checkbox" name="doc${i}" checked>${esc(d.name)}</label>`).join('')+
      field('max','Court size limit per file (MB)','','number','min="0.1" max="1000" step="0.1" required')+
      ['Signatures and verification','Court fee and proof','Index, annexures and pagination'].map((title,i)=>`<label class="row"><input type="checkbox" name="check${i}">${title} checked</label>`).join(''),'Review defects',async data=>{
        const rows=docs.filter((d,i)=>data['doc'+i])
        if(!rows.length)throw Error('Select a PDF.')
        const issues=[],names=new Set()
        for(const d of rows){
          if(d.size>Number(data.max)*1024*1024)issues.push(d.name+' · exceeds size limit')
          if(names.has(d.name.toLowerCase()))issues.push(d.name+' · duplicate filename')
          names.add(d.name.toLowerCase())
          try{
            const blob=await getFile(c.id,d.id)
            if(!(await blob.slice(0,5).text()).startsWith('%PDF-'))throw Error()
            if(!native)issues.push(d.name+' · check readability in the Mac app')
            else if(!(await pages(c,d)).some(text=>text.trim()))issues.push(d.name+' · check OCR')
          }catch{issues.push(d.name+' · unreadable or locked')}
        }
        ;['Signatures','Fee proof','Pagination'].forEach((title,i)=>{if(!data['check'+i])issues.push(title+' not checked')})
        const result=[rows.map(x=>x.name).join(', ')+' · '+data.max+' MB limit',...(issues.length?issues:['No issues in selected checks. Manual review still required.'])].join('\n')
        if(host.isConnected)modal('Filing review',`<pre class="work-preview">${esc(result)}</pre>`,'Save review',()=>save({...c,filings:[{date:today(),result},...(c.filings||[])]}))
      })
  }
}
