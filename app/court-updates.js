import {esc,top} from './desk.js'
import {dateLabel} from './model.js'
import {field,select,scheduleFields} from './matter-forms.js'
import {scheduleText} from './matter-data.js'
import {automatic,available,clearSnapshot,delhi,fetchBoard,findListings,following,fresh,freshBoard,identifiers,indiaDay,refreshLists,roomKey,snapshot,previewListing} from './court-feed.js'

const clock=at=>new Date(at).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const source=row=>`<small>${esc(row.url||'Pasted list')} · page ${row.page}</small><blockquote>${esc(row.text)}</blockquote>`
const boardLabel=value=>value==='*'?'Not in session':value==='X'?'Board exhausted':value?'Item '+value:'Unknown'
const caseName=c=>[c.title,c.number,c.court].filter(Boolean).join(' · ')
const active=c=>!c.archived&&!c.expiresAt
const reviewed=(c,s)=>c.courtReceipt?.digest===s.digest

export function mountUpdates(host,getCases,{modal,saveWork,notify}){
  const mac=available()
  let board,loading=false,refreshing=false,privateToo=false,boardError='',allRooms=false
  const visible=()=>getCases().filter(c=>active(c)&&(privateToo||!c.confidential))
  const $=s=>host.querySelector(s)
  host.innerHTML=top('Court updates','<a class="cause-link" href="#diary">← Court diary</a>')+`
    <div class="practice-body">
      <div class="cause-bar"><div><h1>Listing changes</h1><small>Verify each match against the published list before saving.</small></div>
      <div class="cause-buttons"><button data-paste>Paste list</button>
      ${mac?'<button data-refresh>Check now</button><button class="primary" data-follow>Follow case</button>':''}</div></div>
      <div class="cause-buttons"><select aria-label="Filter courts" data-filter></select>
        <label class="cause-tick"><input type="checkbox" data-today>Today’s matters · IST</label>
        <label class="cause-tick"><input type="checkbox" data-private>Include private cases</label></div>
      ${mac?'':'<p>Sign in on the Mac app to follow public PDFs and view the Delhi High Court board. Pasted text stays on this device.</p>'}
      <section data-board></section><div role="status"></div>
      <section data-import></section><section data-results></section>
      <small>Delhi High Court · First page of published PDFs for the next seven days and today. Other courts · Follow a direct public PDF in Practice → Court & filing. Automatic checks run every 30 minutes while the Mac app is open and unlocked.</small>
    </div>`
  function filters(){
    const el=$('[data-filter]'),previous=el.value
    const courts=[...new Set(visible().filter(following).map(c=>c.court||'').filter(Boolean))].sort()
    el.innerHTML='<option value="">All followed courts</option>'+courts.map(x=>`<option>${esc(x)}</option>`).join('')
    if(courts.includes(previous))el.value=previous
  }
  const selected=()=>visible().filter(c=>following(c)&&(!$('[data-filter]').value||c.court===$('[data-filter]').value)&&
    (!$('[data-today]').checked||c.date===indiaDay()||snapshot(c)?.rows.some(row=>row.date===indiaDay())))
  function drawBoard(){
    const cases=selected().filter(automatic)
    const panel=$('[data-board]')
    if(!mac||!cases.length){panel.replaceChildren();return}
    const rooms=new Set(cases.filter(c=>c.date===indiaDay()).map(c=>roomKey(c.room)).filter(Boolean))
    const current=freshBoard(board)
    if(current&&allRooms)for(const room of board.rooms.keys())rooms.add(room)
    panel.innerHTML=`<div class="cause-group"><h2>Delhi High Court · Display board</h2>
      <div class="feed-detail"><div class="cause-buttons"><small>${current?'Checked '+clock(board.at)+' IST':boardError||'Waiting for a fresh board reading'}</small>
        <button data-rooms>${allRooms?'Today’s rooms':'All rooms'}</button></div>
        ${current?`<div class="feed-rooms">${[...rooms].map(room=>{
          const entry=board.rooms.get(room)
          return `<div>Room ${esc(room)}<strong>${esc(boardLabel(entry))}</strong>${entry&&entry!=='*'&&entry!=='X'?'<small>First seen '+clock(board.since.get(room))+'</small>':''}</div>`
        }).join('')||'<small>No rooms in today’s saved listings.</small>'}</div>`:''}
        <small>Refreshes every minute while visible. First seen refers to this item on this device. Court start times are unavailable. Confirm status with the court.</small></div></div>`
    $('[data-rooms]').onclick=()=>{allRooms=!allRooms;drawBoard()}
  }
  async function pollBoard(){
    if(!available()||document.hidden||loading||!selected().some(automatic))return
    loading=true
    try{
      const next=await fetchBoard()
      if(!host.isConnected||!available()||document.hidden)return
      const since=new Map()
      for(const [room,value] of next.rooms)since.set(room,freshBoard(board)&&board.rooms.get(room)===value?board.since.get(room):next.at)
      board={...next,since}
      boardError=''
    }catch{board=null;boardError='Board unavailable. Verify with the court.'}
    finally{loading=false;if(host.isConnected)drawBoard()}
  }
  function draw(){
    const cases=selected()
    const result=$('[data-results]')
    result.innerHTML=cases.map((c,i)=>{
      const s=snapshot(c)
      const state=!s?'Awaiting first check':s.error||(!fresh(s)?'Expired · check again':reviewed(c,s)?s.rows.length===1?'Reviewed':'Multiple matches · one reviewed':s.missing?'Previous match missing · verify manually':s.rows.length?'Review matches':'No match · verify manually')
      return `<article class="cause-group"><h2><a href="#case/${esc(c.id)}">${esc(caseName(c))}</a></h2>
        <div class="feed-detail"><div class="cause-buttons"><b>${esc(state)}</b>
          ${s?`<small>${s.read} ${s.read===1?'PDF':'PDFs'} read · ${clock(s.at)} IST</small>`:''}
          <button data-stop="${i}">Stop following</button></div>
          <small>Saved · ${esc(scheduleText(c))}</small>
          ${s?.rows.map((r,j)=>`<div class="feed-entry">${source(r)}<div class="cause-buttons">
            <span>${esc([r.date?dateLabel(r.date):'Confirm date',r.room&&'Room '+r.room,r.itemNumber&&'Item '+r.itemNumber].filter(Boolean).join(' · '))}</span>
            <button data-match="${i}" data-index="${j}" ${fresh(s)?'':'disabled'}>Review listing</button>
            </div></div>`).join('')||''}
        </div></article>`
    }).join('')||'<p>No followed cases in this view. Follow a Delhi High Court case or paste a court list to check for matches.</p>'
    for(const b of result.querySelectorAll('[data-stop]'))b.onclick=()=>follow(cases[b.dataset.stop])
    for(const b of result.querySelectorAll('[data-match]'))b.onclick=()=>{
      const c=cases[b.dataset.match],s=snapshot(c)
      review(c,s.rows[b.dataset.index],s)
    }
    drawBoard()
  }
  async function refresh(){
    if(refreshing||!available())return
    refreshing=true
    $('[data-refresh]').disabled=true
    $('[role=status]').textContent='Checking public lists…'
    try{await refreshLists(getCases,notify);$('[role=status]').textContent='List check finished. Review individual results below.'}
    catch{$('[role=status]').textContent='Unable to check lists. Check the official source.'}
    finally{refreshing=false;$('[data-refresh]').disabled=false}
  }

  function follow(stop){
    const choices=visible().filter(c=>delhi(c)&&!following(c))
    if(!stop&&!choices.length)return notify('Add a Delhi High Court case or check existing monitors in Practice.')
    modal(stop?'Stop monitoring':'Follow Delhi High Court',stop?`<p>Stop checking ${esc(caseName(stop))}? Saved hearings will stay in your diary.</p>`:
      select('caseId','Case','',choices.map(c=>[c.id,caseName(c)]))+
      '<p>Juriva downloads the public index and dated PDFs and matches your identifiers locally. The courtroom board refreshes while this view is open. No dates change without your confirmation.</p>',stop?'Stop following':'Start monitoring',async data=>{
        const c=stop||choices.find(x=>x.id===data.caseId)
        if(!stop)identifiers(c)
        await saveWork({...c,watchUrl:'',courtFeed:stop?'':'delhi',courtReceipt:null})
        clearSnapshot(c.id)
        document.querySelector('dialog').close()
        if(!host.isConnected)return
        filters()
        draw()
        if(!stop){refresh();pollBoard()}
      })
  }
  function review(c,row,s){
    let mismatch=false,loadingPage=false
    const changed=()=>mismatch||s&&(!fresh(snapshot(c))||snapshot(c).digest!==s.digest)
    if(changed())return notify('This result changed or expired. Check the list again.')
    modal('Review court listing',`<strong>${esc(caseName(c))}</strong>${source(row)}
      ${s?'<button data-page-preview type="button">View published page</button><div data-source-page></div>':''}
      <p>Saved · ${esc(scheduleText(c))}</p><p>Confirm the date, item and bench. Blank fields clear previous values. Record outcomes separately in Hearings.</p>`+
      scheduleFields({id:c.id,date:row.date,room:row.room,itemNumber:row.itemNumber})+
      '<label class="row"><input type="checkbox" name="verified" required>I checked the case and listing against the court source.</label>',
      'Save listing',async({verified,...listing})=>{
        if(!verified||!listing.date||listing.date<indiaDay()||listing.date>'9999-12-31')throw Error('Confirm a current or future hearing date.')
        if(loadingPage)throw Error('Wait for the page to load.')
        if(changed())throw Error('Check the source again. This result changed or expired.')
        if(s&&row.date&&listing.date!==row.date)throw Error('Use the published date or edit the listing manually from Practice.')
        const receipt=s?{digest:s.digest,count:s.rows.length,url:row.url,page:row.page,checkedAt:s.at,reviewedAt:Date.now()}:null
        await saveWork({...c,...listing,courtReceipt:receipt})
        document.querySelector('dialog').close()
        if(!host.isConnected)return
        for(const button of host.querySelectorAll('[data-pasted]')){
          if(button.dataset.cid===c.id)button.closest('.feed-detail').remove()
        }
        if(!$('[data-pasted]'))$('[data-import]').replaceChildren()
        $('[role=status]').textContent='Listing saved to your diary.'
        draw()
      })
    const preview=document.querySelector('dialog[open] [data-page-preview]')
    if(preview)preview.onclick=async()=>{
      const box=preview.nextElementSibling
      loadingPage=preview.disabled=true
      box.textContent='Opening published page…'
      try{
        const png=await previewListing(c,row)
        if(!png||changed()){
          mismatch=true
          box.textContent='The source changed. Close this review and check again.'
          return
        }
        const img=new Image()
        img.alt='Published cause list · page '+row.page
        img.src='data:image/png;base64,'+png
        box.replaceChildren(img)
        preview.hidden=true
      }catch{box.textContent='Page unavailable. Check the official PDF separately.'}
      finally{loadingPage=preview.disabled=false}
    }
  }
  function paste(){
    const cases=visible()
    const courts=[...new Set(cases.map(c=>c.court).filter(Boolean))]
    if(!courts.length)return notify('Add a case with a court name first.')
    modal('Check pasted list',select('court','Court','',courts)+field('date','Date printed on list',indiaDay(),'date','required')+
      '<label>List text<textarea maxlength="500000" name="text" required rows="8"></textarea></label><small>Only cases at this court are compared. Review each listing separately.</small>',
      'Find matches',data=>{
        if(!data.text)throw Error('Paste the text of a court list.')
        const matches=[]
        for(const c of cases.filter(c=>c.court===data.court)){
          try{
            for(const row of findListings(c,[data.text],{date:data.date,url:''}))matches.push({c,row})
          }catch{continue}
        }
        if(!matches.length)throw Error('No complete identifiers matched. Check your court, CNR and case numbers manually.')
        document.querySelector('dialog').close()
        const panel=$('[data-import]')
        panel.innerHTML=`<div class="cause-group"><h2>Pasted matches · ${esc(data.court)} · ${dateLabel(data.date)}</h2>
          ${matches.map(({c,row},i)=>`<div class="feed-detail"><strong>${esc(c.title)}</strong>${source(row)}<button data-pasted="${i}" data-cid="${esc(c.id)}">Review listing</button></div>`).join('')}</div>`
        for(const b of panel.querySelectorAll('button'))b.onclick=()=>{
          const {c,row}=matches[b.dataset.pasted]
          review(c,row,null)
        }
      })
  }
  $('[data-paste]').onclick=paste
  if(mac){
    $('[data-follow]').onclick=()=>follow()
    $('[data-refresh]').onclick=refresh
  }
  $('[data-filter]').onchange=$('[data-today]').onchange=()=>{draw();if(!freshBoard(board))pollBoard()}
  $('[data-private]').onchange=e=>{
    privateToo=e.target.checked
    $('[data-import]').replaceChildren()
    filters()
    draw()
    if(!freshBoard(board))pollBoard()
  }
  filters()
  draw()
  if(mac){
    const visibility=()=>{
      if(document.hidden){board=null;drawBoard()}
      else{draw();setTimeout(()=>{if(host.isConnected)pollBoard()},1000)}
    }
    let lastDay=indiaDay()
    const timer=setInterval(pollBoard,60000)
    let expired=false
    const expiry=setInterval(()=>{
      const stale=selected().some(c=>{const s=snapshot(c);return s&&!s.error&&!fresh(s)})
      if(stale!==expired){expired=stale;draw()}
      if(board&&!freshBoard(board)){board=null;boardError='Board reading expired.';drawBoard()}
      if(lastDay!==indiaDay()){lastDay=indiaDay();draw()}
    },1000)
    window.addEventListener('juriva:court-updates',draw)
    document.addEventListener('visibilitychange',visibility)
    host.dispose=()=>{
      clearInterval(timer)
      clearInterval(expiry)
      window.removeEventListener('juriva:court-updates',draw)
      document.removeEventListener('visibilitychange',visibility)
    }
    pollBoard()
    if(selected().some(c=>!snapshot(c)))refresh()
  }
}
