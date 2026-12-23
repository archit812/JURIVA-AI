import {esc} from './desk.js'
import {icon} from './icons.js'

// Keep the flat exchange array stable. Bookmarks and draft actions refer to
// original turn indices, including in folders created before named threads.
export const main='main'
export const options=c=>[{id:main,title:c.mainTitle||'Main conversation'},...(c.threads||[])]
export const entries=(c,id)=>c.chat.map((turn,index)=>({turn,index})).filter(({turn})=>(turn.thread||main)===id)
export const key=(c,id)=>JSON.stringify([c.id,id])
export function selected(c,route){
  const ref=route[0]==='assistant'?route[1]:route[2]==='chat'?route[3]:null
  if(ref&&/^\d+$/.test(ref))return c.chat[Number(ref)]?.thread||main
  return options(c).some(t=>t.id===ref)?ref:main
}
export function path(c,id,general=false){
  const base=general?'#assistant':'#case/'+c.id+'/chat'
  return base+(id===main?'':'/'+id)
}
export function controls(c,id){
  return `<div class="thread-tools">
    <select aria-label="Conversation" id="conversation">${options(c).map(t=>`<option value="${esc(t.id)}" ${t.id===id?'selected':''}>${esc(t.title)}</option>`).join('')}</select>
    ${c.archived?'':`<button type="button" class="icon flat" data-thread="rename" aria-label="Rename conversation" title="Rename conversation">${icon('pen')}</button>
      <button type="button" class="flat" data-thread="new">${icon('plus')}New chat</button>`}
  </div>`
}
export function bind(c,id,general,modal,commit){
  const picker=document.querySelector('#conversation')
  if(!picker)return
  picker.onchange=()=>{location.hash=path(c,picker.value,general)}
  for(const btn of picker.parentElement.querySelectorAll('[data-thread]')){
    btn.onclick=()=>{
      const create=btn.dataset.thread==='new'
      const before=options(c).find(t=>t.id===id)
      modal(create?'New conversation':'Rename conversation',
        `<label>Conversation name<input name="title" required maxlength="100" autocomplete="off" autofocus value="${create?'':esc(before.title)}"></label>`,
        create?'Create chat':'Rename',({title})=>{
          if(!title)throw Error('Enter a conversation name.')
          if(options(c).some(t=>(create||t.id!==id)&&t.title.toLowerCase()===title.toLowerCase()))throw Error('Choose a different conversation name.')
          const next=create?crypto.randomUUID():id
          const threads=c.threads||[]
          const update=create?{threads:[...threads,{id:next,title}]}:id===main?{mainTitle:title}:
            {threads:threads.map(t=>t.id===id?{...t,title}:t)}
          return commit({...c,...update},path(c,next,general))
        })
    }
  }
}

export const history=(c,id)=>entries(c,id).slice(-3).map(({turn})=>'Q: '+turn.question+'\nA: '+turn.answer).join('\n\n')
export function generalNotice(count){
  return `<div class="general-note"><span>No case attached · Online AI</span>
    ${count?'<label><input type="checkbox" id="include-history"> Include last 3 exchanges</label>':''}</div>`
}
