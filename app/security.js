import {mountDevices} from './devices.js'
import {identity,vault,signOut} from './session.js'
import {esc} from './desk.js'
import {demoMode} from './store.js'
import {discard,workingCopies,importPrevious,backupProblem,autoBackup} from './recovery.js'

const time = t => new Date(t*1000).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
const command=(action,title,id='')=>`<button type="button" data-manage="${action}" data-ref="${esc(id)}">${title}</button>`
const password=(name,title)=>`<label>${title}<input type="password" name="${name}" autocomplete="off" maxlength="256" required></label>`

export function mountSecurity(root,{cases,modal,notify,refresh,recover,run,save}){
  if(demoMode){
    root.insertAdjacentHTML('beforeend','<div><a href="?ui=desk#tool/security">Open your personal workspace to manage backups →</a></div>')
    return
  }
  root.insertAdjacentHTML('beforeend',`
    <div id="recoveries"></div>
    <div><h3>Encrypted backups</h3>
      <p>Save cases and attachments to a separate drive. General chat and Recently deleted are excluded. Keep the backup password for recovery.</p>
      ${command('backup','Create backup')}${command('verify','Verify file')}${command('restore','Restore file')}
      <p id="transfer-status" role="status"></p>
    </div>
    <div><h3>Local snapshots</h3>
      <p>Juriva keeps three copies on this Mac, up to one per hour when cases change. Only this account can open them.</p>
      <div id="snapshots"></div>
    </div>
    <div><h3>Import &amp; export</h3>
      <p>Import cases from the earlier Mac app or export readable case files for your records.</p>
      ${command('legacy','Import earlier cases')}${command('export','Export readable files')}
    </div>
    <div><details><summary>Recent account activity</summary><div id="events"></div></details></div>
    <div><h3>Delete local account</h3><p>Lock this account now. Sign in and confirm restoration within 30 days to cancel deletion.</p>${command('delete','Delete account…')}</div>`)
  mountDevices(root,{cases,modal,notify,run,refresh,save})
  const $=selector=>root.querySelector(selector)
  let drafts=[]
  async function update(){
    try{
      const [status,copies]=await Promise.all([vault('backup_status'),workingCopies()])
      if(!root.isConnected)return
      drafts=copies.sort((a,b)=>b.at-a.at)
      $('#recoveries').hidden=!drafts.length
      $('#recoveries').innerHTML=`<h3>Unsaved drafts</h3>`+drafts.map((d,i)=>{
        const c=cases().find(c=>c.id===d.cid)
        return `<div class="safety-row"><span>${esc(d.title||'Untitled draft')}<small>${esc(c?.title)} · ${time(d.at)}</small></span>
          ${command('recover','Review',i)}${command('discard','Discard',i)}</div>`
      }).join('')
      $('#snapshots').innerHTML=(backupProblem?`<p role="alert">${esc(backupProblem)}</p>`:'')+
        (status.items.map(v=>`<div class="safety-row"><span>${time(v.at)}</span>${command('check_local','Verify',v.id)}${command('restore_local','Restore',v.id)}</div>`).join('')||
        '<p>Snapshots start after the first personal case is saved.</p>')
      $('#events').innerHTML=status.events.map(v=>`<div class="safety-row"><span>${esc(v.event)}</span><small>${time(v.at)}</small></div>`).join('')
    }catch(e){if(root.isConnected)$('#transfer-status').textContent=e.message}
  }
  update()
  const dialog=document.querySelector('dialog')
  async function execute(action,id,values){
    if(action==='delete'){
      await vault('delete_account',values)
      await signOut()
      return
    }
    if(action==='discard'){
      const d=drafts[id]
      await discard(d.cid,d.slot)
      dialog.close()
      return update()
    }
    const isRestore=action.startsWith('restore')
    if(['backup','restore','verify'].includes(action) && (Array.from(values.password.trim()).length<12 || Array.from(values.password).length>128))throw Error('Use a backup password of 12–128 characters.')
    if(action==='backup' && values.password!==values.confirm) throw Error('Passwords don’t match.')
    const status=$('#transfer-status')
    status.textContent='Working…'
    const form=dialog.open?dialog.querySelector('form'):null
    if(form)form.querySelectorAll('button').forEach(b=>b.disabled=true)
    try {
      let message
      if(action==='legacy'){
        message=await importPrevious()
      }else{
        const result=action.endsWith('_local')?await vault(action,{id}):
          await window.__TAURI__.core.invoke('transfer',{action,token:identity.token,password:values.password||''})
        if(!result){status.textContent='Cancelled.';return}
        const verb=isRestore?'Restored as copies':action==='backup'?'Saved and verified':action==='export'?'Exported':'Verified'
        message=`${verb} · ${result.cases} cases · ${result.files} attachments`
      }
      dialog.close()
      status.textContent=message
      notify(message)
    }catch(e){
      status.textContent=String(e.message||e)
      throw Error(status.textContent)
    }finally{
      if(form)form.querySelectorAll('button').forEach(b=>b.disabled=false)
      if(isRestore||action==='legacy'){await refresh();await autoBackup()}
      await update()
    }
  }
  const warning='<p>Each case will be added as a separate copy, including its invoices. Existing cases stay unchanged. Restoring twice duplicates cases and billing totals.</p>'
  root.addEventListener('click',e=>{
    const button=e.target.closest('[data-manage]')
    if(!button)return
    const {manage:action,ref:id}=button.dataset
    const go=values=>execute(action,id,values)
    const pass=password('password','Backup password')
    run(async()=>{
      switch(action){
        case 'recover':return recover(drafts[id])
        case 'discard':return modal('Discard recovery copy?', '<p>Your saved case stays unchanged. This unsaved copy will be removed.</p>','Discard',go)
        case 'backup':return modal('Create encrypted backup',`<p>Choose a backup password of 12–128 characters. The file excludes General chat, recently deleted cases, login credentials, activity history, demo cases and unsaved drafts.</p>${pass}${password('confirm','Confirm backup password')}`,'Choose destination',go)
        case 'verify':return modal('Verify encrypted backup',pass,'Choose file',go)
        case 'restore':return modal('Restore encrypted backup',warning+pass,'Choose file and import',go)
        case 'check_local':return go({})
        case 'restore_local':return modal('Restore local snapshot',warning,'Restore as copies',go)
        case 'legacy':return modal('Import earlier cases',`<p>Only continue if these pre-account cases on this Mac belong to you. After Mac verification, they will be copied into ${esc(identity.email)}. Existing case IDs are skipped. The old workspace remains unchanged.</p>`,'Verify with macOS',go)
        case 'export':return modal('Export readable files','<p>Anyone with access to the export folder can read these cases and attachments. A new folder will contain a JSON file per case and the originals named by document ID.</p>','Choose folder',go)
        case 'delete':return modal('Schedule account deletion',`<p>You will be signed out and owned folders will be unavailable. Restore by signing in within 30 days. After that, the next account check on this Mac permanently removes your cases, attachments, unsaved drafts, local snapshots, owned shared folders, connected credentials, signing key and history. Revoke paired devices first. Deleting this account removes your ability to revoke them. Relay data, external backups and earlier app copies remain.</p>
          <label>Type ${esc(identity.email)} to confirm<input name="confirm" required autocomplete="off"></label>
          ${password('password','Current account password')}
          <label>Fresh authenticator code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" required></label>`,'Schedule deletion',go)
      }
    })
  })
}
