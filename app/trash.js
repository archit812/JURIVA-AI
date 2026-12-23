import {esc,top} from './desk.js'
import {recycle} from './store.js'

const timestamp=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
let timer
export async function listDeleted(host,recover){
  clearTimeout(timer)
  host.innerHTML=top('Recently deleted','<a href="#archive">Back to archive</a>')+
    `<div class="practice-body"><h1>Recently deleted</h1>
      <p>Recover cases within 30 days. After expiry, Juriva removes them from this workspace at its next cleanup. Older backups may still contain copies.</p>
      <section class="block" aria-live="polite">Checking deleted cases…</section></div>`
  const list=host.querySelector('section')
  try{
    const rows=await recycle('trash_list')
    if(!host.isConnected)return
    rows.sort((a,b)=>a.expiresAt-b.expiresAt)
    list.innerHTML=rows.map((c,index)=>`<article class="deleted-row">
      <div><strong>${esc(c.title)}</strong><p>${c.number?esc(c.number)+' · ':''}${c.archived?'Archived':'Active'} · Expires ${timestamp(c.expiresAt)}</p></div>
      <button type="button" data-recover="${index}">Recover case</button>
    </article>`).join('')||'<p>No deleted cases.</p>'
    list.onclick=e=>{
      const button=e.target.closest('[data-recover]')
      if(button)recover(rows[Number(button.dataset.recover)])
    }
    if(rows.length)timer=setTimeout(()=>{if(host.isConnected)listDeleted(host,recover)},Math.max(1000,Math.min(2147483647,rows[0].expiresAt-Date.now()+100)))
  }catch(e){list.textContent=e.message}
}
export function confirmDelete(c,modal,remove){
  modal('Delete case?',`<p><strong>${esc(c.title)}</strong> and its documents, notes, chats, tasks and invoices will move to Recently deleted for 30 days.</p>
    <p>Recover it from Archived → Recently deleted. After 30 days this copy expires. Existing backups and exports are separate.</p>`,
    'Move to Recently deleted',remove)
  document.querySelector('dialog button[type=submit]').classList.add('danger')
  document.querySelector('dialog [data-action=close]').focus()
}
