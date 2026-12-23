import {vault,identity} from './session.js'
import {demoMode,encode} from './store.js'

export const personal = () => !!identity && !demoMode
const request = (action,data={}) => vault(action,{...data,space:'personal'})
const pending=new Set()
export const flushDrafts = () => Promise.all([...pending].map(flush=>flush()))
export const workingCopies = async () => {
  await flushDrafts()
  return request('working_list')
}
export const discard = (cid,slot) => request('working_delete',{cid,slot})

// One independent recovery slot per editor. Serialize writes and retire the
// matching slot only in the transaction that saves the finished draft.
export function workingCopy(cid,notify,slot=crypto.randomUUID()) {
  let timer, latest, queue=Promise.resolve()
  function flush(){
    clearTimeout(timer)
    if(!personal()){pending.delete(flush);return queue}
    if(!latest)return queue
    const data={cid,slot,...latest}
    latest=null
    const writing=queue.then(()=>request('working_save',data)).catch(()=>{
      notify('Could not save a recovery copy. Save your draft before leaving.')
    }).finally(()=>{if(queue===writing && !latest)pending.delete(flush)})
    queue=writing
    return queue
  }
  return {slot,flush,update(title,text){
    if(!personal())return
    pending.add(flush)
    latest={title,text}
    clearTimeout(timer)
    timer=setTimeout(flush,400)
  }}
}

let backingUp=false
export let backupProblem=''
export async function autoBackup(){
  if(!personal()||backingUp)return
  backingUp=true
  try {
    await vault('auto_backup')
    backupProblem=''
  } catch(e) {
    backupProblem=e.message
  } finally {
    backingUp=false
    const link=document.querySelector('#security-link')
    if(link)link.classList.toggle('backup-error',!!backupProblem)
  }
}

// Open the pre-account WebKit store only after explicit macOS authorization.
// Do not create it, mutate it, or import the demonstration databases.
const result = req => new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(Error('Could not open the previous local workspace.'))
})
export async function importPrevious(){
  await vault('legacy_authorize')
  let db, imported=0, skipped=0
  try{
    const open=indexedDB.open('juriva-ai.workspace')
    open.onupgradeneeded=()=>open.transaction.abort()
    open.onblocked=()=>open.onerror()
    db=await result(open)
    const cases=await result(db.transaction('cases').objectStore('cases').getAll())
    for(const record of cases){
      if(record.expiresAt){skipped++;continue}
      const additions=[]
      for(const doc of record.docs){
        const raw=await result(db.transaction('files').objectStore('files').get([record.id,doc.id]))
        const file=raw?.bytes instanceof ArrayBuffer?new Blob([raw.bytes]):raw
        if(!(file instanceof Blob))throw Error('A previous attachment is missing.')
        additions.push(await encode([doc.id,file]))
      }
      if(await vault('legacy',{record,additions}))imported++
      else skipped++
    }
    return `Imported ${imported} cases. Skipped ${skipped} existing cases.`
  }catch(e){
    throw Error(`Imported ${imported} cases before stopping. ${e.message} Retrying skips existing case IDs.`)
  }finally{
    db?.close()
    await vault('legacy_end').catch(()=>{})
    autoBackup()
  }
}
