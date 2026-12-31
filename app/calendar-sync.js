import {identity,vault} from './session.js'
import {invoke} from './native.js'
import {esc,top} from './desk.js'
import {items,pending} from './matter-data.js'
import {dateLabel} from './model.js'
import {confirmBox} from './firm.js'

const names={calendar:'Google Calendar',outlookCalendar:'Outlook Calendar'}
const label=value=>value?dateLabel(value.slice(0,10))+' · '+(value.slice(11)||'All day'):'—'
const stamp=item=>item.date+(item.time?'T'+item.time:'')
export function compareTimes(local,remote,base){
  if(local===remote)return local===base?'In sync':'Same change'
  if(remote===base)return 'Juriva changed'
  if(local===base)return 'Calendar changed'
  return 'Conflict · both changed'
}
export function calendarRows(cases,links){
  const entries=new Map()
  for(const c of cases){
    if(c.archived||c.expiresAt)continue
    const add=(slot,item,title)=>{
      if(!item.date)return
      const key=c.id+'/'+slot
      entries.set(key,{key,c,slot,title,at:stamp(item),protectedDate:!!item.limitation})
    }
    const last=items(c,'hearings')[0]
    add(last?'hearing-'+last.id:'hearing',c,'Hearing')
    for(const task of pending(c))add('task-'+task.id,task,task.title)
  }
  for(const link of links){
    const [id,slot]=link.key.split('/')
    const c=cases.find(x=>x.id===id)
    if(!entries.has(link.key))entries.set(link.key,{key:link.key,c,slot,title:'Previous or inactive entry'})
    entries.get(link.key).link=link
  }
  return [...entries.values()].sort((a,b)=>Number(!!b.link)-Number(!!a.link)||(a.at||'z').localeCompare(b.at||'z'))
}
export function mountCalendarSync(host,id,getCases,modal,reload){
  const service=id==='outlookCalendar'?id:'calendar',name=names[service]
  const results=new Map()
  let account,verified=false,links=[],working=false,stopped=false
  host.innerHTML=top('Calendar sync','<a class="cause-link" href="#diary">← Court diary</a>')+`<div class="practice-body">
    <div class="cause-bar"><div><h1>Calendar sync</h1><small>Hearing and task dates · India time (IST)</small></div>
      <div class="cause-buttons">${Object.entries(names).map(([key,title])=>`<a class="cause-link" href="#calendar-sync/${key}" ${key===service?'aria-current="page"':''}>${title}</a>`).join('')}</div></div>
    <div data-account></div><div role="status" aria-live="polite"></div><div><button hidden data-halt>Stop after current event</button></div>
    <div data-list hidden><div class="cause-buttons"><button data-check class="primary">Compare linked events</button>
      <select aria-label="Show entries" data-kind><option value="">All entries</option><option value="linked">Linked</option><option value="changes">Needs review</option><option value="new">Unlinked</option></select>
      <label class="cause-tick"><input type="checkbox" data-private>Include private cases</label></div>
      <p>Only events linked here are compared. Review each change before applying it. Unlinking keeps both copies.</p>
      <div data-sync-rows></div>
    </div></div>`
  const $=selector=>host.querySelector(selector)
  const status=$('[role=status]'),box=$('[data-list]'),panel=$('[data-sync-rows]')
  const halt=$('[data-halt]')
  halt.onclick=()=>{
    stopped=true
    halt.disabled=true
    status.textContent='Finishing the current comparison…'
  }
  const local=(op,data={})=>vault('connections',{op,service,connection:account?.id,...data})
  const visible=()=>calendarRows(getCases(),links).filter(r=>!r.c?.confidential||$('[data-private]').checked)
  const request=(r,op,other={})=>invoke('provider_action',{token:identity.token,data:{
    service,connection:account.id,op:'diary_'+op,cid:r.c.id,revision:r.c.revision,slot:r.slot,
    at:r.at,version:r.link?.version,confirmed:true,...other
  }})
  async function load(){
    const next=(await local('list'))[service]
    if(next?.id!==account?.id)results.clear()
    account=next
    verified=false
    links=[]
    if(account){
      const state=await local('diary_links')
      links=state.rows
      verified=state.verified
    }
    $('[data-account]').innerHTML=`<strong>${esc(account?.account||account?.label||name)}</strong>
      <a class="cause-link" href="#connections//${service}">${account?'Manage connection':'Connect '+name} →</a>
      ${verified?'':'<p>Connect your account, then choose Manage → Check account to verify the calendar owner.</p>'}`
    box.hidden=!verified
    if(verified)draw()
    else panel.replaceChildren()
  }
  function state(r,v){
    if(!r.at)return 'Inactive · unlink only'
    if(!r.link)return 'Unlinked'
    if(r.link.pending)return 'Creation unconfirmed'
    if(!v)return 'Ready to compare'
    if(v.error)return v.error
    if(v.missing)return 'Missing or cancelled · local date kept'
    return compareTimes(r.at,v.at,r.link.base)
  }
  function draw(){
    const filter=$('[data-kind]').value
    const rows=visible().filter(r=>!filter||filter==='linked'&&r.link||filter==='new'&&!r.link||
      filter==='changes'&&r.link&&state(r,results.get(r.key))!=='In sync')
    $('[data-check]').disabled=!rows.some(r=>r.at&&r.link&&!r.link.pending)
    panel.innerHTML=rows.map((r,i)=>{
      const remote=results.get(r.key),title=state(r,remote)
      const action=(op,text)=>`<button data-op="${op}" data-row="${i}">${text}</button>`
      const diff=remote?.at&&title!=='In sync'
      return `<section class="cause-group"><h2>${esc(r.c?.title||'Unavailable case')} · ${esc(r.title)}</h2>
        <div class="sync-body">
          <strong class="${title.startsWith('Conflict')||remote?.error?'cause-warning':''}">${esc(title)}</strong>
          <div class="sync-times"><div><small>Juriva</small>${esc(label(r.at))}</div>
          <div><small>${name}</small>${esc(label(remote?.at))}</div>
          <div><small>${r.link?.pending?'Requested':'Last agreed'}</small>${esc(label(r.link?.base))}</div></div>
          ${r.protectedDate?'<small>Calculated deadline · update only through Recalculate deadline in Juriva.</small>':''}
          <div class="cause-buttons">
          ${r.at&&!r.link?action('create','Link event'):''}
          ${r.at&&r.link?.pending?action('retry','Recover link'):''}
          ${r.at&&r.link&&!r.link.pending?action('read','Compare'):''}
          ${diff?action(r.at===remote.at?'agree':'push',r.at===remote.at?'Confirm matching times':'Use Juriva time'):''}
          ${diff&&r.at!==remote.at&&!r.protectedDate?action('pull','Use calendar time'):''}
          ${r.link?action('unlink','Unlink'):''}</div></div></section>`
    }).join('')||'<p>No matching diary entries. Add a hearing or dated task to an active case.</p>'
    for(const b of panel.querySelectorAll('[data-op]'))b.onclick=()=>review([rows[b.dataset.row]],b.dataset.op)
    $('[data-check]').onclick=()=>review(rows.filter(r=>r.at&&r.link&&!r.link.pending),'read')
  }
  function review(rows,op){
    if(working||!rows.length)return
    const r=rows[0],v=results.get(r.key)
    const details={
      create:['Link event','Create a private “Juriva diary” event in your primary calendar. Only the schedule and generic title are sent. Timed entries start with 30 minutes. No guests are invited.'],
      retry:['Recover link','Check your provider first. Juriva reuses the original request ID. The provider may create an event if it cannot find the first request.'],
      read:['Compare events','Read the linked calendar times for '+rows.length+' selected entries. Both copies stay unchanged.'],
      agree:['Confirm matching times','Save this shared time as the last agreed value. Both entries stay unchanged.'],
      push:['Update calendar','Set the calendar start to the Juriva time. Existing timed events keep their duration.'],
      pull:['Update Juriva','Replace the local date and time with the calendar value. Check the official source first. Changing a hearing date clears its item number. Enabled Mac Calendar reminders will follow the new time.'],
      unlink:['Unlink event','Remove the connection for this entry. The remote event and the local diary will stay unchanged.']
    }[op]
    const clash=op==='pull'&&v.at.includes('T')&&getCases().some(c=>!c.archived&&c.id!==r.c.id&&stamp(c)===v.at)
    modal(details[0],`<strong>${name} · ${esc(account.account)}</strong><p>${details[1]}</p>
      ${rows.length===1?`<p>${esc(r.c?.title||'Unavailable case')} · ${esc(r.title)}</p>
        <p>Juriva · ${esc(label(r.at))} IST<br>Calendar · ${esc(label(v?.at))} IST</p>
        ${r.c?.calendarEnabled&&['create','retry','pull'].includes(op)?'<p>Mac Calendar reminders are also enabled. Check for duplicate alerts and differences in time zone.</p>':''}`:''}
      ${clash?'<p class="cause-warning">Another hearing is listed at this time.</p>':''}
      ${confirmBox('Confirm this action for '+name)}`,details[0],async data=>{
        if(!data.confirmed||!host.isConnected||working)return
        document.querySelector('dialog').close()
        await run(async()=>{
          if(op==='read'){
            let count=0,failed=false
            stopped=halt.disabled=false
            halt.hidden=rows.length<2
            for(const entry of rows)results.delete(entry.key)
            draw()
            for(const entry of rows){
              if(!host.isConnected||stopped)break
              status.textContent=`Comparing ${count+1} of ${rows.length}…`
              try{
                results.set(entry.key,await request(entry,'read'))
                count++
              }catch(e){
                results.set(entry.key,{error:e.message||'Calendar unavailable'})
                failed=true
                break
              }
            }
            draw()
            if(failed||count<rows.length)return `Stopped after ${count} of ${rows.length} comparisons. No dates changed.`
            return 'Comparison complete. No dates changed.'
          }
          if(op==='unlink'){
            const [cid,slot]=r.key.split('/')
            await local('diary_unlink',{cid,slot,version:r.link.version,confirmed:true})
          }else{
            const value=await request(r,op==='agree'?'pull':op,{etag:v?.etag,remote:v?.at})
            if(value.pulled){
              const synced=await reload(r.c)
              results.clear()
              if(synced===false){await load();return 'Juriva updated. Retry Mac Calendar in Practice.'}
            }
            if(value.changed){await load();return 'Link recovered. Compare again to review the changed event.'}
          }
          results.delete(r.key)
          await load()
          return op==='unlink'?'Unlinked. Both copies retained.':'Saved. Compare again to check the latest version.'
        })
      })
  }
  async function run(fn){
    if(working)return
    working=box.inert=true
    status.textContent='Checking…'
    try{status.textContent=await fn()||''}
    catch(e){
      results.clear()
      try{await load()}catch{box.hidden=true}
      status.textContent=e.message||'Calendar unavailable. Check the provider before retrying.'
    }finally{halt.hidden=true;working=box.inert=false}
  }
  $('[data-kind]').onchange=draw
  $('[data-private]').onchange=draw
  run(load)
}
