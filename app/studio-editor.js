import {
  Schema, EditorState, TextSelection, EditorView, history, undo, redo, baseKeymap, keymap,
  toggleMark, setBlockType, wrapInList, splitListItem, liftListItem, sinkListItem,
  tableNodes, tableEditing, addRowAfter, addColumnAfter, deleteRow, deleteColumn, deleteTable, goToNextCell
} from './vendor/editor.js'

export const fonts=['Times New Roman','Georgia','Arial','Courier New']
export const sizes=[10,11,12,13,14,16,18,20,24,28,32,36]
const choice=values=>value=>{if(!values.includes(value))throw Error('Unsupported text style.')}
const bounded=(min,max)=>value=>{
  if(!Number.isInteger(value)||value<min||value>max)throw Error('Invalid paragraph setting.')
}
const block=(tag,group='block')=>({
  content:'inline*',group,attrs:{indent:{default:0,validate:bounded(0,6)},align:{default:'left',validate:choice(['left','center','right','justify'])}},
  parseDOM:[{tag,getAttrs:el=>({align:el.dataset.align||'left',indent:Number(el.dataset.indent)||0})}],
  toDOM:n=>[tag,{'data-align':n.attrs.align,'data-indent':n.attrs.indent},0]
})
const list=tag=>({content:'item+',group:'block',parseDOM:[{tag}],toDOM:()=>[tag,0]})
const simple=(tag,alias)=>({parseDOM:[{tag},...(alias?[{tag:alias}]:[])],toDOM:()=>[tag,0]})
const styling=(key,values)=>({
  attrs:{value:{validate:choice(values)}},
  parseDOM:[{tag:'span[data-'+key+']',getAttrs:node=>{
    const value=Number(node.dataset[key])
    return values.includes(value)?{value}:false
  }}],
  toDOM:mark=>['span',{['data-'+key]:mark.attrs.value},0]
})
// Store structured nodes. No arbitrary HTML, external URLs or inline CSS are persisted.
const schema=new Schema({
  nodes:{
    doc:{content:'block+'},text:{group:'inline'},paragraph:block('p'),title:block('h1'),heading:block('h2'),
    break:{inline:true,group:'inline',selectable:false,parseDOM:[{tag:'br'}],toDOM:()=>['br']},
    bullets:list('ul'),numbers:{...list('ol'),attrs:{start:{default:1,validate:bounded(1,9999)}},
      parseDOM:[{tag:'ol',getAttrs:el=>({start:Math.min(9999,Math.max(1,el.start))})}],
      toDOM:n=>['ol',{start:n.attrs.start},0]},
    item:{content:'paragraph block*',defining:true,parseDOM:[{tag:'li'}],toDOM:()=>['li',0]},
    ...tableNodes({tableGroup:'block',cellContent:'paragraph+',cellAttributes:{}})
  },
  marks:{
    bold:simple('strong','b'),italic:simple('em','i'),underline:simple('u'),strike:simple('s','del'),
    highlight:simple('mark'),font:styling('font',fonts.map((_,i)=>i)),size:styling('size',sizes)
  }
})
const N=schema.nodes,M=schema.marks
function documentFor(entry){
  if(entry?.document){
    const doc=schema.nodeFromJSON(entry.document)
    if(doc.type!==N.doc)throw Error('Invalid draft document.')
    doc.check()
    return doc
  }
  const lines=(entry?.text||'').split(/\r?\n/)
  return N.doc.create(null,lines.map(line=>N.paragraph.create(null,line?schema.text(line):null)))
}
const toText=doc=>doc.textBetween(0,doc.content.size,'\n','\n')
const inside=(pos,type)=>{
  for(let i=pos.depth;i>0;i--)if(pos.node(i).type===type)return i
  return 0
}
function listCommand(type){
  return (state,dispatch)=>{
    const pos=state.selection.$from, level=inside(pos,N.numbers)||inside(pos,N.bullets)
    if(!level)return wrapInList(type)(state,dispatch)
    if(pos.node(level).type===type)return liftListItem(N.item)(state,dispatch)
    dispatch(state.tr.setNodeMarkup(pos.before(level),type))
    return true
  }
}
function paragraph(key,value){
  return (state,dispatch)=>{
    const {from,to}=state.selection,tr=state.tr
    state.doc.nodesBetween(from,to,(n,p)=>{
      if(!n.isTextblock)return
      const attrs={...n.attrs}
      if(key==='align')attrs.align=value
      else attrs.indent=Math.max(0,Math.min(6,attrs.indent+(key==='indent'?1:-1)))
      tr.setNodeMarkup(p,null,attrs)
    })
    dispatch(tr)
  }
}
function applyStyle(type,value){
  return (state,dispatch)=>{
    const {from,to,empty}=state.selection,tr=state.tr
    const mark=type.create({value})
    dispatch(empty?tr.addStoredMark(mark):tr.addMark(from,to,mark))
  }
}
function insertTable(state,dispatch){
  if(inside(state.selection.$from,N.table))return false
  const row=header=>N.table_row.create(null,Array.from({length:3},()=>
    (header?N.table_header:N.table_cell).createAndFill()))
  const table=N.table.create(null,[row(true),row(false),row(false)])
  const tr=state.tr.replaceSelectionWith(table)
  const end=tr.selection.from
  let first
  tr.doc.nodesBetween(0,end,(node,pos)=>{
    if(node.type===N.table)first=pos+4
  })
  if(first!==undefined)tr.setSelection(TextSelection.create(tr.doc,first))
  dispatch(tr.scrollIntoView())
  return true
}
const shortcuts={
  'Mod-z':undo,'Mod-y':redo,'Shift-Mod-z':redo,'Mod-b':toggleMark(M.bold),
  'Mod-i':toggleMark(M.italic),'Mod-u':toggleMark(M.underline),
  Enter:splitListItem(N.item),Tab:(s,d)=>goToNextCell(1)(s,d)||sinkListItem(N.item)(s,d),
  'Shift-Tab':(s,d)=>goToNextCell(-1)(s,d)||liftListItem(N.item)(s,d),
  'Shift-Enter':(s,d)=>{d(s.tr.replaceSelectionWith(N.break.create()).scrollIntoView());return true}
}
const commands={undo,redo,bullets:listCommand(N.bullets),numbers:listCommand(N.numbers),table:insertTable,
  addRow:addRowAfter,addColumn:addColumnAfter,deleteRow,deleteColumn,deleteTable}
const config=(entry,doc=documentFor(entry))=>EditorState.create({doc,plugins:[
  history(),keymap(shortcuts),keymap(baseKeymap),tableEditing()
]})

export function makeEditor(host,entry,onChange,onSelection,book,error){
  let baseline
  const canonical=()=>baseline?.doc||view.state.doc
  const view=new EditorView(host,{
    decorations:book.decorations, state:config(entry),attributes:{'aria-label':'Draft text',role:'textbox','aria-multiline':'true',spellcheck:'true'},
    dispatchTransaction(tr){
      const prev=view.state.doc
      const {state,transactions}=view.state.applyTransaction(tr)
      if(baseline&&state.doc!==prev){
        try{
          if(transactions.some(t=>t.steps.some(step=>step.toJSON().stepType!=='replace')))
            throw Error('Finish tracking to change formatting.')
          book.track(baseline.doc,state.doc)
        }catch(e){
          view.updateState(view.state)
          error(e)
          return
        }
      }else if(!baseline){
        for(const step of transactions)if(step.docChanged)book.remap(step)
      }
      view.updateState(state)
      if(prev!==view.state.doc)onChange()
      onSelection()
    }
  })
  function tracking(enable){
    if(enable){
      book.begin()
      baseline=view.state
      const state=config(null,baseline.doc)
      view.updateState(state.apply(state.tr.setSelection(baseline.selection)))
    }else if(baseline){
      book.track(null)
      view.updateState(baseline)
      baseline=null
    }
    onSelection()
    view.focus()
  }
  function action(key,value){
    const {state,dispatch}=view
    if(key==='start'){
      const pos=state.selection.$from,depth=inside(pos,N.numbers)
      if(depth&&Number.isInteger(value)&&value>=1&&value<=9999)dispatch(state.tr.setNodeMarkup(pos.before(depth),null,{start:value}))
      view.focus()
      return
    }
    const command=commands[key]||(key==='block'?setBlockType(N[value],state.selection.$from.parent.attrs):
      key==='size'||key==='font'?applyStyle(M[key],Number(value)):
      ['align','indent','outdent'].includes(key)?paragraph(key,value):toggleMark(M[key]))
    command(state,dispatch)
    view.focus()
  }
  function status(){
    const {selection,storedMarks}=view.state
    const pos=selection.$from
    const parent=pos.parent.isTextblock?pos.parent:view.state.doc.firstChild
    const marks=storedMarks||pos.marks()
    const style=key=>marks.find(m=>m.type===M[key])?.attrs.value
    return {block:parent.type.name,font:style('font')??0,size:style('size')??({title:24,heading:16}[parent.type.name]||12),
      start:pos.node(inside(pos,N.numbers)).attrs.start,align:parent.attrs.align||'left',selected:!selection.empty,table:!!inside(pos,N.table),
      active:[...marks.map(m=>m.type.name),...['bullets','numbers'].filter(k=>inside(pos,N[k]))]}
  }
  function selection(){
    const {doc,selection:{from,to}}=view.state
    return {doc,from,to,text:doc.textBetween(from,to,'\n','\n')}
  }
  function find(term,replace,all=false){
    if(!term)return 0
    const {doc,selection}=view.state,matches=[]
    doc.descendants((node,pos)=>{
      if(!node.isTextblock)return
      const text=node.textBetween(0,node.content.size,'','\n')
      let index=0
      while((index=text.indexOf(term,index))!==-1){
        matches.push(pos+1+index)
        index+=term.length
      }
      return false
    })
    if(!matches.length)return 0
    const tr=view.state.tr
    if(replace===undefined){
      const start=matches.find(p=>p>=selection.to)??matches[0]
      tr.setSelection(TextSelection.create(doc,start,start+term.length))
    }else{
      const start=matches.find(p=>p>=selection.from)??matches[0]
      for(const p of all?matches.reverse():[start])tr.insertText(replace,p,p+term.length)
    }
    view.dispatch(tr.scrollIntoView())
    view.focus()
    return matches.length
  }
  return {view,tracking,action,status,selection,find,
    focus:()=>view.focus(),destroy:()=>view.destroy(),text:()=>toText(canonical()),
    snapshot:()=>canonical().toJSON(),restore(entry){view.updateState(config(entry));onChange();onSelection()}
  }
}
