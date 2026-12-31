import {desktopVault, vault} from './session.js'
// Documents have separate records so opening a folder never loads the file bodies.
export const demoMode = new URLSearchParams(location.search).get('demo')==='1'
export const deskDemo = demoMode && new URLSearchParams(location.search).get('ui')==='desk'
export const space = deskDemo ? 'desk-demo' : demoMode ? 'demo' : 'personal'
const open = desktopVault ? null : indexedDB.open(deskDemo ? 'juriva-ai.desk-demo' : demoMode ? 'juriva-ai.demo' : 'juriva-ai.workspace', 1)
if (open) open.onupgradeneeded = () => {
  open.result.createObjectStore('cases', { keyPath: 'id' })
  open.result.createObjectStore('files')
}
const database = desktopVault ? null : new Promise((resolve, reject) => {
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(open.error)
})

async function read(store, request) {
  const db = await database
  return new Promise((resolve, reject) => {
    const operation = request(db.transaction(store).objectStore(store))
    operation.onsuccess = () => resolve(operation.result)
    operation.onerror = () => reject(operation.error)
  })
}

export const allCases = async () => desktopVault ? vault('list',{space}) :
  (await read('cases', store => store.getAll())).filter(c=>!c.expiresAt)
export async function getFile(caseId,fileId) {
  if (desktopVault) {
    const encoded = await vault('file',{space, cid:caseId, fid:fileId})
    if (encoded == null) return null
    const decoded = atob(encoded)
    const bytes = new Uint8Array(decoded.length)
    for (let n=0; n<bytes.length; ++n) bytes[n] = decoded.charCodeAt(n)
    return new Blob([bytes])
  }
  const db=await database
  const tx=db.transaction(['cases','files'])
  const file=await new Promise((resolve,reject)=>{
    const parent=tx.objectStore('cases').get(caseId)
    tx.onabort=()=>reject(tx.error||Error('Could not read the case.'))
    parent.onsuccess=()=>{
      if(!parent.result||parent.result.expiresAt)return resolve(null)
      const request=tx.objectStore('files').get([caseId,fileId])
      request.onsuccess=()=>resolve(request.result)
    }
  })
  return file?.bytes instanceof ArrayBuffer ? new Blob([file.bytes],{type:file.type}) : file
}

export function encode([id, file]) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve({id, body: reader.result.split(',')[1]})
    reader.readAsDataURL(file)
  })
}

export async function save(record, additions = [], removals = [], completed, linked = []) {
  if (desktopVault) {
    const files = await Promise.all(additions.map(encode))
    await vault('save', {space, record, additions:files, removals, completed, linked})
    if (!demoMode) window.dispatchEvent(new Event('juriva:saved'))
    return
  }
  const db = await database
  // WebKit can reject Blob values in IndexedDB. Read before opening the write transaction.
  const filesToStore = window.__TAURI__ ? await Promise.all(additions.map(async ([id,file])=>
    [id,{bytes:await file.arrayBuffer(),type:file.type}])) : additions
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['cases', 'files'], 'readwrite')
    let error
    tx.onabort = () => reject(error || tx.error || new Error('Save failed.'))
    tx.oncomplete = () => resolve()
    const cases = tx.objectStore('cases')
    const files = tx.objectStore('files')
    for(const related of linked){
      const row=cases.get(related.id)
      row.onsuccess=()=>{
        if(!row.result||row.result.expiresAt||row.result.archived||row.result.revision!==related.revision){
          error=new Error('A linked case changed. Reload before updating this contact.')
          tx.abort()
          return
        }
        cases.put({...related,revision:related.revision+1,updated:Date.now()})
      }
    }
    const current = cases.get(record.id)
    current.onsuccess = () => {
      if (current.result?.expiresAt || current.result?.revision !== record.revision) {
        error = new Error('This case changed in another tab. Copy your edits, then reload.')
        tx.abort()
        return
      }
      if (current.result?.archived && record.archived) {
        error = new Error('Restore this case before editing.')
        tx.abort()
        return
      }
      for (const [id, blob] of filesToStore) files.add(blob, [record.id, id])
      for (const id of removals) files.delete([record.id, id])
      cases.put({ ...record, revision: (record.revision || 0) + 1, updated: Date.now() })
    }
  })
}

const retention=30*86400000
export async function recycle(action,record){
  const deleting=action==='trash_case'
  if(desktopVault){
    const data=record?{cid:record.id,revision:record.revision,confirmed:deleting}:{}
    const result=await vault(action,{space,...data})
    if(action!=='trash_list'&&!demoMode)window.dispatchEvent(new Event('juriva:saved'))
    return result
  }
  const db=await database
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['cases','files'],'readwrite')
    const cases=tx.objectStore('cases'),files=tx.objectStore('files')
    const now=Date.now(),rows=[]
    let error
    tx.oncomplete=()=>error?reject(error):resolve(rows)
    tx.onabort=()=>reject(tx.error||Error('Could not update Recently deleted.'))
    const request=record?cases.get(record.id):cases.getAll()
    request.onsuccess=()=>{
      for(const c of record?[request.result]:request.result){
        if(c?.expiresAt&&c.expiresAt<=now){
          files.delete(IDBKeyRange.bound([c.id],[c.id,[]]))
          cases.delete(c.id)
          if(record)error=Error('This case has expired.')
        }else if(!record){
          if(c.expiresAt)rows.push(c)
        }else if(!c||c.revision!==record.revision||!!c.expiresAt===deleting){
          error=Error('Case changed. Reload and try again.')
        }else{
          if(deleting){c.expiresAt=now+retention;c.pinned=false}
          else delete c.expiresAt
          const label=deleting?'Case moved to Recently deleted':'Case recovered'
          c.activity=[{label,at:now},...(c.activity||[])].slice(0,50)
          cases.put({...c,revision:c.revision+1,updated:now})
        }
      }
    }
  })
}

// General conversations live outside the case index and matter exports.
// A string key in the browser cannot collide with a [caseId, fileId] key.
export const generalChat=()=>readWorkspace('chat','general-conversations',{chat:[],threads:[]})
export const saveGeneral=record=>saveWorkspace('chat','general-conversations',record,generalChat)
export const practiceFiles=()=>readWorkspace('moot','moot-files',{items:[]})
export const savePracticeFiles=record=>saveWorkspace('moot','moot-files',record,practiceFiles)
export const reminderSettings=()=>readWorkspace('diary','diary-alerts',{})
export const saveReminderSettings=record=>saveWorkspace('diary','diary-alerts',record,reminderSettings)
export const library=()=>readWorkspace('studio','draft-library',{items:[]})
export const saveLibrary=record=>saveWorkspace('studio','draft-library',record,library)
async function readWorkspace(kind,key,empty){
  const saved=desktopVault?(await vault('list',{space:kind+'-'+space}))[0]:
    await read('files',store=>store.get(key))
  return saved||{id:key,...empty,archived:false}
}
async function saveWorkspace(kind,key,record,reload){
  if(desktopVault){
    await vault('save',{space:kind+'-'+space,record,additions:[],removals:[]})
    return reload()
  }
  const db=await database
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('files','readwrite')
    const store=tx.objectStore('files')
    const current=store.get(key)
    const next={...record,revision:(record.revision||0)+1}
    current.onsuccess=()=>{
      if(current.result?.revision!==record.revision)return tx.abort()
      store.put(next,key)
    }
    tx.oncomplete=()=>resolve(next)
    tx.onabort=()=>reject(tx.error||Error((kind==='chat'?'Conversations':kind==='moot'?'Practice files':kind==='diary'?'Reminders':'Library')+' changed. Reload before saving.'))
  })
}
