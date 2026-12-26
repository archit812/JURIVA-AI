import {Decoration,DecorationSet,TextSelection,diffWordsWithSpace} from './vendor/editor.js'
import {esc} from './desk-text.js'

export function comparison(before,after){
  const changes=diffWordsWithSpace(before,after,{maxEditLength:1500,timeout:150})||
    [{removed:true,value:before},{added:true,value:after}]
  return changes.map(({added,removed,value})=>{
    const text=esc(value)
    return added?'<ins>'+text+'</ins>':removed?'<del>'+text+'</del>':text
  }).join('')
}

function anchored(doc,r){
  return !r.detached && r.from>=0 && r.from<=r.to && r.to<=doc.content.size &&
    doc.textBetween(r.from,r.to,'\n','\n')===r.original
}

// Suggestions are separate from the canonical document. Reject never edits it.
export function reviewBook(initial,getEditor,changed,panel,open,error){
  let items=structuredClone(initial||[]),trackingRanges=null
  // The typing session uses an isolated editor state. All proposed ranges
  // refer to the unchanged original, even when earlier insertions shift text.
  function track(base,doc){
    if(!base){trackingRanges=null;return}
    const result=items.filter(r=>r.kind!=='edit'),ranges=[]
    function visit(a,b,from,at){
      if(a===b)return
      if(!a.sameMarkup(b))throw Error('Finish tracking to change formatting.')
      if(!a.isTextblock){
        if(a.childCount!==b.childCount)throw Error('Track text within paragraphs. Finish tracking before changing document structure.')
        for(let i=0;i<a.childCount;i++){
          const left=a.child(i),right=b.child(i)
          visit(left,right,from+1,at+1)
          from+=left.nodeSize
          at+=right.nodeSize
        }
        return
      }
      const text=n=>n.textBetween(0,n.content.size,'\n','\n')
      const before=text(a),after=text(b)
      if(before===after)return
      const diff=diffWordsWithSpace(before,after,{maxEditLength:500,timeout:20})||
        [{removed:true,value:before},{added:true,value:after}]
      let pending
      for(const part of diff){
        const n=part.value.length
        if(!part.added&&!part.removed){pending=null;from+=n;at+=n;continue}
        if(!pending){
          pending={id:crypto.randomUUID(),kind:'edit',author:'Lawyer',from,to:from,original:'',value:''}
          result.push(pending)
        }
        if(part.removed){
          pending.to+=n
          pending.original+=part.value
          from+=n
        }else{
          pending.value+=part.value
          ranges.push(Decoration.inline(at,at+n,{class:'proposed'}))
          at+=n
        }
        if(result.length>200||pending.value.length>30000||pending.original.length>30000)
          throw Error('Review this batch of changes before tracking more.')
      }
    }
    visit(base,doc,0,0)
    trackingRanges=ranges
    items=result
  }
  function begin(){
    if(items.some(r=>r.kind==='edit'))throw Error('Review pending edits before starting another tracking session.')
    trackingRanges=[]
  }
  function decorations({doc}){
    // DecorationSet.create consumes its input array.
    if(trackingRanges)return DecorationSet.create(doc,trackingRanges.slice())
    const ranges=items.filter(r=>anchored(doc,r)&&r.from!==r.to).map(r=>
      Decoration.inline(r.from,r.to,{class:r.kind==='edit'?'proposed':'annotated'}))
    return DecorationSet.create(doc,ranges)
  }
  function remap(tr){
    for(const r of items){
      if(r.detached)continue
      const start=tr.mapping.mapResult(r.from,1)
      const next={...r,from:start.pos,to:r.from===r.to?start.pos:tr.mapping.map(r.to,-1)}
      Object.assign(r,anchored(tr.doc,next)&&!(r.from===r.to&&start.deletedAcross)?next:{detached:true})
    }
  }
  function redraw(){
    const {view}=getEditor()
    view.updateState(view.state)
    changed()
  }
  function add(target,kind,value,author='Lawyer'){
    if(target.doc!==getEditor().selection().doc)throw Error('The draft changed. Select the passage again.')
    const {doc,from,to,text:original}=target
    if(items.length>=200)throw Error('Resolve some reviews before adding more.')
    if(original.length>30000||value.length>30000)throw Error('Review up to 30,000 characters at a time.')
    if(kind==='edit'){
      if(!doc.resolve(from).sameParent(doc.resolve(to))||!doc.resolve(from).parent.inlineContent)
        throw Error('Suggest edits within one paragraph at a time.')
      if(original===value)throw Error('There is no change to review.')
      if(items.some(r=>r.kind==='edit'&&anchored(doc,r)&&
          ((r.from<to&&from<r.to)||(r.from===from&&(from===to||r.from===r.to)))))
        throw Error('Review the overlapping suggestion first.')
    }else if(!original||!value.trim())throw Error('Select text and enter a comment.')
    items=[{id:crypto.randomUUID(),kind,original,from,to,value,author},...items]
    redraw()
    show()
  }
  function resolve(r,accept){
    const {view}=getEditor()
    if(accept&&!anchored(view.state.doc,r))return error(Error('This passage changed. Reject and select again.'))
    const next=items.filter(x=>x.id!==r.id)
    if(accept){
      const {tr,schema}=view.state
      const marks=tr.doc.resolve(r.from).marksAcross(tr.doc.resolve(r.to))||tr.doc.resolve(r.from).marks()
      const parts=[]
      r.value.split(/\r?\n/).forEach((line,i)=>{
        if(i)parts.push(schema.nodes.break.create())
        if(line)parts.push(schema.text(line,marks))
      })
      tr.replaceWith(r.from,r.to,parts)
      items=next
      view.dispatch(tr)
    }else{items=next;redraw()}
    show()
  }
  function show(){
    open('Review')
    const form=document.createElement('div')
    form.className='studio-form'
    form.innerHTML='<select aria-label="Review type" id="review-kind"><option value="comment">Private comment</option><option value="edit">Suggest edit</option></select>'+
      '<p id="review-target"></p><textarea id="review-text" rows="4" maxlength="30000" aria-label="Comment or proposed wording"></textarea><button id="review-add">Add comment</button>'
    panel.append(form)
    const [kind,target,text,submit]=form.children
    let range
    form.refresh=()=>{
      const selection=getEditor().selection()
      if(range&&range.doc===selection.doc&&range.from===selection.from&&range.to===selection.to)return
      range=selection
      target.textContent=range.text.slice(0,200)||(kind.value==='edit'?'Insert at cursor':'Select the passage to annotate.')
      if(kind.value==='edit')text.value=range.text
    }
    kind.onchange=()=>{
      range=null
      text.value=''
      submit.textContent=kind.value==='edit'?'Suggest edit':'Add comment'
      form.refresh()
    }
    form.refresh()
    submit.onclick=()=>{try{add(range,kind.value,text.value)}catch(e){error(e)}}
    const {view}=getEditor()
    for(const item of items){
      const card=document.createElement('div')
      card.className='studio-version'
      const edit=item.kind==='edit',valid=anchored(view.state.doc,item)
      card.innerHTML='<b>'+esc(edit?item.author+' · Suggestion':'Private comment')+'</b>'+
        (valid?'':'<p>Passage changed · detached</p>')+
        '<div>'+(edit?comparison(item.original,item.value):'<q>'+esc(item.original)+'</q><p>'+esc(item.value)+'</p>')+'</div>'+
        (valid?'<button data-locate>Show</button> ':'')+
        (edit&&valid?'<button data-accept>Accept</button> ':'')+
        '<button data-dismiss>'+(edit?'Reject':'Resolve')+'</button>'
      if(valid)card.querySelector('[data-locate]').onclick=()=>{
        if(!anchored(view.state.doc,item))return show()
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,item.from,item.to)).scrollIntoView())
        view.focus()
      }
      if(edit&&valid)card.querySelector('[data-accept]').onclick=()=>resolve(item,true)
      card.querySelector('[data-dismiss]').onclick=()=>resolve(item,false)
      panel.append(card)
    }
  }
  function edits(doc){
    const pending=items.filter(r=>r.kind==='edit')
    if(pending.some(r=>!anchored(doc,r)))throw Error('Reject detached suggestions before exporting a tracked copy.')
    return pending.sort((a,b)=>a.from-b.from)
  }
  return {decorations,remap,show,edits,begin,track,read:()=>structuredClone(items),count:()=>items.length,restore:v=>{items=structuredClone(v||[])},
    suggest:(target,value)=>add(target,'edit',value,'Juriva AI'),
    selection:()=>panel.querySelector('#review-kind')?.parentElement.refresh()}
}
