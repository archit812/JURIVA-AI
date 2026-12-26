import {workingCopy,personal} from './recovery.js'

// Keep the plain text projection for search, recovery and older export paths.
// A save owns its recovery slot so edits typed during I/O survive an earlier commit.
export function studioSave(c,original,read,write,report){
  const id=original?.id||crypto.randomUUID()
  let previous=original,versions=original?.versions||[],first=true
  let dirty=false,slot,timer,queue=Promise.resolve()
  function snapshot(entry,label){
    const {title,text,document,layout,reviews}=entry
    return {title,text,document,layout,reviews,label,at:Date.now()}
  }
  function changed(){
    dirty=true
    clearTimeout(timer)
    if(personal()){
      slot??=workingCopy(c.id,message=>report(message,true))
      const {title,text}=read(false)
      slot.update(title,text)
    }
    report('Unsaved changes')
    timer=setTimeout(()=>flush().catch(()=>{}),800)
  }
  function flush(checkpoint=false){
    clearTimeout(timer)
    const save=async()=>{
      if(!dirty&&!checkpoint)return
      const data=read(true)
      if(data.text.length>100000)throw Error('Draft exceeds 100,000 characters. Shorten it before saving.')
      const active=slot
      slot=null
      dirty=false
      report('Saving…')
      try{
        const history=versions.slice()
        if(first&&previous)history.unshift(snapshot(previous,'Before editing'))
        if(checkpoint)history.unshift(snapshot(data,'Saved version'))
        const draft={...previous,...data,id,updated:Date.now(),versions:history.slice(0,12)}
        const drafts=previous?c.drafts.map(d=>d.id===id?draft:d):[draft,...(c.drafts||[])]
        await active?.flush()
        c=await write({...c,drafts},active?.slot)
        previous=draft
        versions=draft.versions
        first=false
        report(dirty?'Unsaved changes':'Saved locally')
      }catch(e){
        slot??=active
        dirty=true
        throw e
      }
    }
    const operation=queue.then(save)
    queue=operation.catch(e=>report(e.message||'Could not save the draft.',true))
    return operation
  }
  function remember(){
    if(previous)versions=[snapshot(previous,'Before restore'),...versions].slice(0,12)
  }
  return {changed,flush,versions:()=>versions,remember,dirty:()=>dirty,
    stop:()=>clearTimeout(timer)}
}
