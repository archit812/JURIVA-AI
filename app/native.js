// The packaged application uses Tauri IPC. Browser previews keep the Python adapter.
export const native = Boolean(window.__TAURI__?.core?.invoke)
export async function invoke(command, data, options){
  try {return await window.__TAURI__.core.invoke(command,data,options)}
  catch(error){throw new Error(String(error))}
}

export async function exportCopy(blob,name){
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(name)))
  return invoke('save_copy',new Uint8Array(await blob.arrayBuffer()),{headers:{'x-juriva-name':encoded}})
}

export async function chatStatus(){
  if(native)return invoke('chat_status')
  const res=await fetch('/api/ai/status',{cache:'no-store',signal:AbortSignal.timeout(4000)})
  if(res.ok)return res.json()
}

// Check the active record at dispatch, including stale tabs and subsequent agent steps.
export async function aiScope(c){
  if(c==null)return {kind:'general'}
  const {allCases,space}=await import('./store.js')
  if(!c.id||c.aiDisabled)throw Error('Online AI is disabled for this case.')
  const current=(await allCases()).find(row=>row.id===c.id)
  if(!current||current.archived||current.aiDisabled)throw Error('Online AI is disabled or the case is unavailable. Reopen the case.')
  return {kind:'case',space,cid:c.id}
}

export async function reviewedChat(question,context,signal,c){
  const scope=await aiScope(c)
  signal.throwIfAborted()
  if(native) {
    return Promise.race([invoke('reviewed_chat',{question,context,scope}),
      new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('Cancelled')),{once:true}))])
  }
  const res=await fetch('/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question,context}),signal})
  const result=await res.json()
  if(!res.ok || !result.answer)throw Error(result.error||'No answer returned.')
  return result
}

export async function agentStep(stage,task,records,signal,c){
  const scope=await aiScope(c)
  signal.throwIfAborted()
  const payload={stage,task,records}
  if(native) return invoke('agent_step',{...payload,scope})
  const res=await fetch('/api/ai/agent',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),signal})
  const result=await res.json()
  if(!res.ok)throw Error(result.error||'Juriva AI is unavailable.')
  return result
}
