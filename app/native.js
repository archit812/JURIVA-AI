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

export async function reviewedChat(question,context,signal){
  if(native) {
    return Promise.race([invoke('reviewed_chat',{question,context}),
      new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('Cancelled')),{once:true}))])
  }
  const res=await fetch('/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question,context}),signal})
  const result=await res.json()
  if(!res.ok || !result.answer)throw Error(result.error||'No answer returned.')
  return result
}

export async function agentStep(stage,task,records,signal){
  const payload={stage,task,records}
  if(native) return invoke('agent_step',payload)
  const res=await fetch('/api/ai/agent',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),signal})
  const result=await res.json()
  if(!res.ok)throw Error(result.error||'Juriva AI is unavailable.')
  return result
}
