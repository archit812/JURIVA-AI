import {identity,vault} from './session.js'
import {invoke,exportCopy} from './native.js'
import {esc} from './desk-text.js'
import {options,confirmBox} from './firm.js'

const providers={
  gmail:['Gmail','draft','gmail.compose'],outlook:['Outlook','draft','Mail.ReadWrite'],
  calendar:['Google Calendar','schedule','calendar.events and openid email'],outlookCalendar:['Outlook Calendar','sync','Calendars.ReadWrite and User.Read'],teams:['Microsoft Teams','schedule','OnlineMeetings.ReadWrite'],
  zoom:['Zoom','schedule','meeting:write:meeting'],whatsapp:['WhatsApp Business','send','whatsapp_business_messaging'],
  drive:['Google Drive','upload','drive.file'],onedrive:['OneDrive','upload','Files.ReadWrite']
}
const help={
  draft:'Save a draft in the connected mailbox. This does not send it.',
  schedule:'Create the event or meeting without inviting attendees. Check the time zone.',
  send:'Send this message now. Use only with a consenting recipient and an eligible conversation.',
  upload:'Upload a new plain text file to this account. Existing copies will be preserved.'
}
const labels={draft:'Save email draft',schedule:'Create meeting',send:'Send WhatsApp message',upload:'Upload new copy'}
const fileHash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
export function compareCopies(localHash,remoteHash,baseline){
  if(localHash===remoteHash)return 'Copies match'
  if(!baseline)return 'Different copies · no shared baseline'
  if(remoteHash===baseline)return 'Local edits only'
  if(localHash===baseline)return 'Cloud edits only'
  return 'Conflict · both copies changed'
}
export function mountConnections(host,cases,focused,copy,initial){
  const connect=data=>vault('connections',data)
  host.innerHTML=`<h1>Connections</h1>
    <div role="status"></div><div class="connection-body">
    <label>Service<select data-service><option value="local">Word and digital signatures</option>${Object.entries(providers).map(([k,[name]])=>`<option value="${k}">${name}</option>`).join('')}</select></label>
    <div data-accounts></div><div data-settings></div>
    <section data-compose hidden><h2>Review text</h2>
      <label>Private case<select data-case><option value="">No case selected</option>${options(cases,focused)}</select></label>
      <label>Load draft<select data-draft></select></label>
      <label>Text<textarea rows="8" maxlength="100000" data-body></textarea></label>
      <div data-action-panel></div>
    </section>
    <div data-extra></div><div data-receipt></div></div>`
  const $=s=>host.querySelector(s)
  const service=$('[data-service]'),settings=$('[data-settings]'),editor=$('[data-compose]'),box=$('[data-body]'),extra=$('[data-extra]'),receipt=$('[data-receipt]'),status=$('[role=status]')
  const matter=$('[data-case]'),draft=$('[data-draft]'),actions=$('[data-action-panel]'),controls=$('.connection-body')
  const current=()=>cases.find(c=>c.id===matter.value)
  let accounts={},busy=false
  function reset(){
    receipt.replaceChildren()
    status.textContent=''
    controls.querySelectorAll('[name=confirmed]').forEach(x=>x.checked=false)
  }
  function drafts(){
    reset()
    draft.innerHTML='<option value="">Start with blank text</option>'+options(current()?.drafts||[])
    box.value=''
  }
  matter.onchange=drafts
  draft.onchange=()=>{reset();box.value=current()?.drafts.find(d=>d.id===draft.value)?.text||''}
  box.oninput=reset
  function render(){
    reset()
    const p=service.value,account=accounts[p]
    const names=Object.entries(accounts).map(([id,v])=>`<button type="button" data-service-id="${id}">${esc(providers[id][0])} · ${esc(v.account||v.label)}</button>`)
    $('[data-accounts]').innerHTML=names.length?'<p>Configured locally · access checked on use</p>'+names.join(' '):''
    settings.innerHTML=actions.innerHTML=extra.innerHTML=''
    editor.hidden=true
    if(p==='local'){
      editor.hidden=false
      actions.innerHTML=`<form data-op="word"><label>Filename<input name="title" required maxlength="60" value="Draft"></label><button>Save Word document</button></form>`
      extra.innerHTML=`<h2>Digital signatures</h2><p>Sign a file with this account’s local Ed25519 key. A separate signature file includes your account email, filename and time. It establishes file integrity. Verify the signer’s key fingerprint independently. No certificate authority is involved.</p>
        <form data-op="sign"><label>Document, up to 25 MB<input type="file" name="file" required></label>
        ${confirmBox('Sign this exact file with my account key')}<button>Sign and save signature</button></form>
        <details><summary>Verify a signature</summary><form data-op="verify"><label>Original file<input type="file" name="file" required></label><label>Signature file<input name="proof" type="file" required></label><button>Verify file</button></form></details>`
      return
    }
    const [name,op,scope]=providers[p]
    const calendar=p==='calendar'||p==='outlookCalendar'
    if(!account){
      settings.innerHTML=`<p>Use an authorized ${esc(name)} access token with ${esc(scope)} permission. Juriva encrypts the token in this local account. ${calendar?'Verify your account under Manage before syncing. Renew an expired token there to keep the event links.':'When it expires, reconnect.'} No request is made during setup.</p>
        <form data-op="connect" autocomplete="off"><label>Account label<input name="label" required maxlength="160" placeholder="Work account"></label>
        ${p==='whatsapp'?'<label>Business phone number ID<input name="phone" pattern="[0-9]{7,22}" required></label>':''}
        <label>Access token<input name="accessToken" type="password" required minlength="12" maxlength="12288" autocomplete="off" spellcheck="false"></label>
        ${confirmBox('Store this credential for '+name+' on this Mac')}<button>Connect locally</button></form>`
      return
    }
    const profileScope=p==='whatsapp'?'whatsapp_business_management':p==='zoom'?'user:read:user':['gmail','drive','calendar'].includes(p)?'openid email':'User.Read'
    settings.innerHTML=`<details><summary>${esc(name)} · ${esc(account.label)} · Manage</summary>
      <p>${account.account?'Last checked · '+esc(account.account)+' · '+esc(new Date(account.checked*1000).toLocaleString()):'Only the local label is known.'} Checking account identity needs ${profileScope} permission.</p>
      <form data-op="identity">${confirmBox('Ask '+name+' for the account identity without sending case text')}<button>Check account</button></form>
      ${calendar&&account.account?`<form data-op="renew" autocomplete="off"><label>New token for this same account<input type="password" name="accessToken" required minlength="12" maxlength="12288" autocomplete="off"></label>${confirmBox('Verify the account and renew access while keeping event links')}<button>Renew calendar access</button></form>`:''}
      <p>Disconnecting removes this token and the local sync list. For full revocation, remove access in your provider account. Already submitted requests and remote copies remain.</p>
      <form data-op="disconnect">${confirmBox('Remove Juriva’s local access')}<button>Disconnect</button></form></details>`
    if(calendar){
      settings.innerHTML+=`<p><a class="cause-link" href="#calendar-sync/${p}">Calendar sync →</a> Compare and resolve diary changes. Use Manage → Check account first.</p>`
      if(op==='sync')return
    }
    const form=`<form data-op="${op}"><strong>${account.account?'Last checked account · '+esc(account.account):'Unverified label · '+esc(account.label)}</strong><p>${help[op]}</p>
      ${op==='draft'?'<label>Recipient<input type="email" required name="to"></label>':''}
      ${op==='send'?`<p>Sender ID · ${esc(account.phone)}</p><label>Recipient with country code, digits only<input name="to" pattern="[0-9]{7,15}" required></label>`:''}
      ${['schedule','draft'].includes(op)?'<label>Subject<input required name="title" maxlength="160"></label>':''}
      ${op==='schedule'?`<label>Starts · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}<input type="datetime-local" required name="start"></label><label>Minutes<input type="number" min="1" max="1440" required name="minutes" value="30"></label>`:''}
      ${confirmBox('Approve this request to '+name+' · '+esc(account.label))}
      <button>${p==='calendar'?'Create calendar event':labels[op]}</button></form>`
    if(op==='schedule')extra.innerHTML=form
    else{
      editor.hidden=false
      actions.innerHTML=form
      if(op==='upload'){
        extra.innerHTML=`<h2>Compare cloud copy</h2><p>Review a UTF-8 text file before bringing it into an active private case. Sync runs only when you request it. No version is overwritten.</p>
          <form data-op="download"><label>Cloud file ID<input name="file" list="cloud-files" required maxlength="255" autocomplete="off"></label>
          <datalist id="cloud-files">${account.files.slice().reverse().map(x=>`<option value="${esc(x.id)}">${esc(new Date(x.time*1000).toLocaleString())}</option>`).join('')}</datalist>
          ${confirmBox('Fetch this text from '+name)}<button>Compare versions</button></form>`
      }
    }
  }
  async function refresh(){
    accounts=await connect({op:'list'})
    render()
  }
  async function run(fn){
    if(busy)return
    busy=controls.inert=true
    status.textContent='Working…'
    try{await fn();if(status.textContent==='Working…')status.textContent=''}
    catch(e){status.textContent=e.message||'Could not complete the request.'}
    finally{busy=controls.inert=false}
  }
  service.onchange=()=>{drafts();render()}
  controls.onclick=e=>{
    if(e.target.dataset.serviceId){service.value=e.target.dataset.serviceId;service.onchange()}
  }
  controls.oninput=e=>{
    if(e.target.name&&e.target.name!=='confirmed'){
      const check=e.target.form?.querySelector('[name=confirmed]')
      if(check)check.checked=false
    }
  }
  controls.onsubmit=e=>{
    e.preventDefault()
    const form=e.target,op=form.dataset.op,p=service.value,account=accounts[p]
    const values=Object.fromEntries(new FormData(form))
    const data={...values,service:p,op,confirmed:values.confirmed==='on',connection:account?.id}
    if(form.elements.accessToken)form.elements.accessToken.value=''
    const confirmation=form.querySelector('[name=confirmed]')
    if(confirmation)confirmation.checked=false
    run(async()=>{
      if(op==='import'){
        if(!current()||!data.confirmed)throw Error('Choose the destination case and confirm the new draft.')
        if(!data.text.trim())throw Error('Enter the reconciled text.')
        return copy(current(),data.title,data.text)
      }
      receipt.replaceChildren()
      if(['connect','disconnect'].includes(op)){
        await connect(data)
        await refresh()
        status.textContent=op==='connect'?'Stored locally. Provider access has not been tested.':'Local connection removed.'
        return
      }
      if(op==='identity'||op==='renew'){
        const profile=await invoke('provider_action',{token:identity.token,data})
        Object.assign(account,profile)
        render()
        status.textContent='Provider account · '+profile.account
        return
      }
      if(op==='word'){
        if(!box.value.trim())throw Error('Enter some text first.')
        const {saveWord}=await import('./studio-export.js')
        const root=document.createElement('div'),paragraph=document.createElement('p')
        paragraph.textContent=box.value
        root.append(paragraph)
        status.textContent=await saveWord(root,{spacing:1.5,margin:'normal',header:'',footer:'',numbers:true},data.title,false)?'Word copy saved.':'Save cancelled.'
        return
      }
      if(op==='sign'||op==='verify'){
        if(!data.file.size||data.file.size>25*1024*1024)throw Error('Choose a non-empty file up to 25 MB.')
        const digest=await fileHash(await data.file.arrayBuffer())
        if(op==='sign'){
          const proof=await connect({op,digest,name:data.file.name,confirmed:data.confirmed})
          const saved=await exportCopy(new Blob([JSON.stringify(proof)]),'Juriva signature.txt')
          status.textContent=saved?'Signature saved. Key fingerprint · '+proof.fingerprint:'Signature created. File save cancelled.'
        }else{
          if(data.proof.size>12000)throw Error('Check the signature file.')
          const v=await connect({op,digest,proof:JSON.parse(await data.proof.text())})
          status.textContent=`File matches the signature. Check the key independently.\nClaimed account · ${v.statement.account}\nSigned name · ${v.statement.name}\nKey fingerprint · ${v.fingerprint}`
        }
        return
      }
      if(op==='schedule'){
        const start=new Date(data.start)
        data.minutes=Number(data.minutes)
        data.start=start.toISOString()
        data.end=new Date(start.getTime()+data.minutes*60000).toISOString()
      }else if(op!=='download'){
        data.text=box.value
        if(!data.text.trim()||data.text.length>(op==='send'?4096:100000))throw Error('Check the message and length.')
      }
      const result=await invoke('provider_action',{token:identity.token,data})
      if(!host.isConnected)return
      if(op==='download'){
        const hash=await fileHash(new TextEncoder().encode(box.value))
        const difference=compareCopies(hash,result.hash,account.files.find(x=>x.id===data.file)?.hash)
        receipt.innerHTML=`<h2>${difference}</h2><p>Compare with the local text above. Edit the proposed copy below to reconcile changes.</p>
          <form data-op="import"><label>New draft title<input name="title" value="Reconciled draft" required maxlength="180"></label>
          <label>Cloud text<textarea name="text" required rows="9" maxlength="100000"></textarea></label>
          ${current()?confirmBox('Add a new draft to '+esc(current().title))+'<button>Save a new draft</button>':'<p>Select a private case above, then compare again to save.</p>'}</form>`
        receipt.querySelector('textarea').value=result.text
        receipt.scrollIntoView({block:'nearest'})
      }else{
        if(op==='upload'){
          account.files.push({id:result.id,time:Date.now()/1000,hash:await fileHash(new TextEncoder().encode(box.value))})
          render()
        }
        status.textContent=(op==='draft'?'Draft created. No email sent.':op==='send'?'WhatsApp accepted the message. Delivery unconfirmed.':'Created successfully.')+' ID · '+result.id+(result.join?'\nJoin link · '+result.join:'')
      }
    })
  }
  if(['calendar','outlookCalendar','whatsapp'].includes(initial))service.value=initial
  drafts()
  run(refresh)
}
