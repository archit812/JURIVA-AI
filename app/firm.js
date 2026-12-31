import {vault} from './session.js'
import {esc} from './desk-text.js'

export const options=(items,selected)=>items.map(c=>`<option value="${esc(c.id)}" ${c===selected?'selected':''}>${esc([c.title,c.number].filter(Boolean).join(' · '))}</option>`).join('')
export const confirmBox=label=>`<label class="permission"><input type="checkbox" name="confirmed" required>${label}</label>`
const button=(label,op,id='')=>`<button type="button" data-op="${op}" data-id="${esc(id)}">${esc(label)}</button>`
function fields(cases,focused){
  return `<details><summary>New shared folder</summary>
    <form data-op="create"><label>Firm name<input required name="firm" maxlength="120"></label>
    <label>Private case<select name="cid">${options(cases,focused)}</select></label>
    <label>Shared folder name<input name="name" maxlength="180" required></label>
    <p>Members see the firm and folder names. The original case, private notes and files stay private. Shared work lives on this Mac outside personal backups.</p>
    ${confirmBox('Create a separate folder for this case')}<button>Create folder</button></form></details>`
}
export function mountFirm(host,cases,focused,copy){
  host.innerHTML=`<div role="status"></div><div class="firm-body"></div>`
  const status=host.firstChild,body=host.lastChild
  let folder=null,busy=false
  async function home(){
    const list=await vault('firm',{op:'list'})
    folder=null
    body.innerHTML=`<h1>Firm workspace</h1><p>Encrypted shared folders for accounts on this Mac. Invite each person separately for each matter.</p>
      ${list.map(f=>button(f.firm+' / '+f.name+' · '+f.role,'read',f.fid)).join('')}
      ${cases.length?fields(cases,focused):'<a href="#cases">Create a private case to start a shared folder →</a>'}
      <details><summary>Join a folder</summary><form data-op="accept"><label>Invitation code<input name="invite" type="password" autocomplete="off" required></label><button>Join folder</button></form></details>`
  }
  function render(f){
    folder=f
    if(f.role==='clerk'){
      body.innerHTML=`<div class="team-line">${button('All folders','home')}${button('Refresh','read',f.fid)}</div>
        <p>${esc(f.firm)} · Clerk</p><h1>${esc(f.name)}</h1><h2>My diary</h2>
        ${f.tasks.map(x=>`<div class="team-line"><span>${esc(x.title)}</span>${x.done?'Done':button('Mark complete','complete',x.id)}</div>`).join('')||'<p>No diary assignments.</p>'}`
      return
    }
    const owner=f.role==='owner',partner=owner||f.role==='partner',editor=partner||f.role==='associate',staff=f.role!=='client'
    const members=Object.entries(f.members),c=cases.find(c=>c.id===f.cid)
    const people=review=>members.filter(([id,m])=>!m.pending&&(review?id!==f.me&&m.role!=='clerk':m.role!=='client')).map(([id,m])=>`<option value="${esc(id)}">${esc(m.email+' · '+m.role)}</option>`).join('')
    body.innerHTML=`<div class="team-line">${button('All folders','home')}${button('Refresh','read',f.fid)}</div>
      <p>${esc(f.firm)} · ${esc(f.role)} · revision ${f.revision}</p><h1>${esc(f.name)}</h1>
      ${f.invite?`<label>Give this one-time code privately to the invited account holder. It expires in 24 hours and disappears on refresh.<input readonly value="${esc(f.invite)}"></label>`:''}
      ${staff?`<details><summary>Members · ${members.length}</summary>
        ${members.map(([id,m])=>`<div class="team-line"><span>${esc(m.email)} · ${esc(m.role)} ${m.pending?'· invited':''}</span>
        ${owner&&id!==f.me?`<form data-op="revoke" data-id="${id}">${confirmBox('Remove access')}<button>Revoke</button></form>`:''}</div>`).join('')}
        ${owner?`<form data-op="invite"><label>Local account email<input name="email" type="email" required autocomplete="off"></label>
        <label>Role<select name="role"><option>client</option><option>clerk</option><option>associate</option><option>partner</option></select></label>
        <p>Clients see only current documents sent to them for review. Clerks see only their assigned diary entries. Associates can edit shared documents. Partners can also delegate and request reviews.</p>
        ${confirmBox('Grant this role for this folder')}<button>Create invitation</button></form>`:''}</details>
        <details><summary>Delegated tasks · ${f.tasks.filter(x=>!x.done).length} open</summary>
        ${f.tasks.map(x=>`<div class="team-line"><span>${esc(x.title)} · ${esc(f.members[x.assigned]?.email||'Former member')}${x.done?' · Done':''}</span>
        ${!x.done&&x.assigned===f.me?button('Mark complete','complete',x.id):''}</div>`).join('')}
        ${partner?`<form data-op="task"><label>Task<input required maxlength="240" name="title"></label><label>Assign to<select name="uid" required>${people(false)}</select></label><label hidden data-diary><input type="checkbox" name="diary"> Share only this diary entry with the clerk. Include the hearing date and time.</label><button>Assign task</button></form>`:''}</details>`:''}
      <h2>Shared documents</h2>
      ${editor?`<details><summary>Publish a text copy</summary><form data-op="publish">
        ${c?.drafts?.length?`<label>Start from a private draft<select data-source><option value="">Blank document</option>${options(c.drafts)}</select></label>`:''}
        <label>Title<input name="title" required maxlength="180"></label>
        <label>Text<textarea name="text" required rows="9" maxlength="100000"></textarea></label>
        ${confirmBox('Share this text and title with the owner, partners and associates')}<button>Publish copy</button></form></details>`:''}
      ${f.documents.map(doc=>`<details><summary>${esc(doc.title)} · v${doc.version} · ${esc(doc.status)}</summary>
        <form data-op="edit" data-id="${doc.id}"><textarea aria-label="Document text" name="text" maxlength="100000" rows="10" required ${editor?'':'readonly'}>${esc(doc.text)}</textarea>
        ${editor?`<p>Saving creates a shared revision and clears the previous review.</p><button>Save shared revision</button>`:''}</form>
        ${c?button('Copy to private drafts','copy',doc.id):''}
        ${doc.reviewer===f.me&&doc.status==='Pending'?`<form data-op="decide" data-id="${doc.id}"><label>My decision<select name="decision"><option>Changes requested</option><option>Approved</option></select></label><label>Reviewer note for the team<textarea name="comment" maxlength="2000" placeholder="Describe any changes needed"></textarea></label><button>Record decision</button></form>`:''}
        ${partner&&people(true)?`<form data-op="request" data-id="${doc.id}"><label>Reviewer<select name="uid">${people(true)}</select></label>
        ${confirmBox('Share this version with the selected reviewer and replace any previous request')}<button>Request approval</button></form>`:''}
        ${(doc.reviews||[]).slice().reverse().map(r=>`<p>v${esc(r.version)} · ${esc(r.decision)} · ${esc(r.reviewer)} · ${esc(new Date(r.at*1000).toLocaleString())}<br>${esc(r.comment)}</p>`).join('')}
        ${doc.history.slice().reverse().map(v=>`<details><summary>v${v.version} · ${esc(v.status)}</summary><pre>${esc(v.text)}</pre></details>`).join('')}</details>`).join('')||'<p>No documents shared yet.</p>'}
      ${staff?`<details><summary>Activity · ${f.audit.length}</summary>${f.audit.slice().reverse().map(a=>`<p>${a.revision} · ${esc(new Date(a.time*1000).toLocaleString())} · ${esc(a.by)}<br>${esc(a.event)}</p>`).join('')}</details>`:''}
      ${owner?`<details><summary>Close folder</summary><form data-op="close"><label>Type the folder name<input name="name" required></label>${confirmBox('Permanently delete the shared folder, revisions and activity for everyone. Private drafts remain.')}<button>Delete shared folder</button></form></details>`:''}`
    const task=body.querySelector('form[data-op=task]')
    if(task){
      const {uid,diary}=task.elements
      uid.onchange=()=>{
        diary.checked=false
        diary.required=f.members[uid.value]?.role==='clerk'
        diary.parentElement.hidden=!diary.required
      }
      uid.onchange()
    }
    const source=body.querySelector('[data-source]')
    if(source)source.onchange=()=>{
      const draft=c.drafts.find(d=>d.id===source.value)
      source.form.elements.title.value=draft?.title||''
      source.form.elements.text.value=draft?.text||''
    }
  }
  async function perform(op,id,data={}){
    if(busy)return
    busy=true
    status.textContent=''
    body.inert=true
    try{
      if(op==='home')return await home()
      if(op==='copy'){
        const doc=folder.documents.find(d=>d.id===id)
        return await copy(cases.find(c=>c.id===folder.cid),doc.title,doc.text)
      }
      const result=await vault('firm',{...data,diary:data.diary==='on',op,id,uid:op==='revoke'?id:data.uid,confirmed:data.confirmed==='on',fid:op==='read'?id:folder?.fid,revision:folder?.revision})
      if(!host.isConnected)return
      if(result)render(result)
      else await home()
      if(!['read','home'].includes(op))status.textContent='Saved on this Mac.'
    }catch(e){
      if(op==='read'||e.message.includes('No access to this folder')){
        folder=null
        body.innerHTML=button('All folders','home')
      }
      status.textContent=e.message
    }
    finally{body.inert=false;busy=false}
  }
  body.onclick=e=>{const b=e.target.closest('button[data-op]');if(b)perform(b.dataset.op,b.dataset.id)}
  body.oninput=e=>{
    if(e.target.name==='confirmed')return
    const check=e.target.form?.querySelector('[name=confirmed]')
    if(check)check.checked=false
  }
  body.onsubmit=e=>{e.preventDefault();perform(e.target.dataset.op,e.target.dataset.id,Object.fromEntries(new FormData(e.target)))}
  perform('home')
}
