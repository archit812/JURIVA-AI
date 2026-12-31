import {diffWordsWithSpace,unzipSync,zipSync,strToU8} from './vendor/editor.js'
import {getFile} from './store.js'
import {clauses} from './contract-review.js'

const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const path='word/document.xml'
const elements=(node,tag)=>Array.from(node.getElementsByTagNameNS(ns,tag))
const type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const changed='The original Word file is missing or has changed. Start a fresh review of the current file.'
const unsupported='This file cannot be edited in its original layout. Use a clean DOCX without active content, comments or existing revisions, or choose text only.'

function parse(bytes){
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error(unsupported)
  const xml=new DOMParser().parseFromString(text,'application/xml')
  if(xml.querySelector('parsererror'))throw Error(unsupported)
  return xml
}

function unpack(bytes){
  const names=new Set()
  let total=0
  const files=unzipSync(bytes,{filter({name,size,originalSize}){
    const key=name.toLowerCase()
    total+=Math.max(size,originalSize)
    if(!Number.isSafeInteger(total)||total>48*1024*1024||names.size>=800||names.has(key)||
      !/^(?:\[content_types\]\.xml|_rels\/\.rels|(?:word|customxml|docprops)\/[a-z0-9_./ -]+\.(?:xml|rels|png|jpe?g|gif|emf|wmf|bmp))$/i.test(name)||
      name.includes('..')||/comments|activex|embeddings|vbaproject/.test(key))throw Error(unsupported)
    names.add(key)
    return true
  }})
  if(!files[path]||!files['[Content_Types].xml']||!files['_rels/.rels'])throw Error(unsupported)
  const types=parse(files['[Content_Types].xml'])
  if(!Array.from(types.documentElement.children).some(n=>n.getAttribute('PartName')==='/word/document.xml'&&n.getAttribute('ContentType')===type+'.main+xml'))throw Error(unsupported)
  for(const [name,data] of Object.entries(files)){
    if(!name.endsWith('.rels'))continue
    for(const rel of parse(data).documentElement.children){
      if(/external/i.test(rel.getAttribute('TargetMode'))||/^(?:[a-z]+:|\/\/)/i.test(rel.getAttribute('Target')))throw Error(unsupported)
    }
  }
  return files
}

// Keep the package transient. Persist the document ID, fingerprint and ordered body text only.
async function read(c,id){
  const blob=await getFile(c.id,id)
  if(!blob)throw Error(changed)
  if(blob.size>20*1024*1024)throw Error('Choose a Word file smaller than 20 MB.')
  const bytes=new Uint8Array(await blob.arrayBuffer())
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.')
  const files=unpack(bytes)
  const xml=parse(files[path])
  const body=elements(xml,'body')[0]
  if(!body||['ins','del','moveFrom','moveTo','altChunk','object','pPrChange','rPrChange','sectPrChange',
    'tblPrChange','vanish','sdt','txbxContent','fldSimple','instrText','fldChar','hyperlink'].some(tag=>elements(body,tag).length))throw Error(unsupported)
  const rows=[],paragraphs=[]
  for(const p of elements(body,'p')){
    const runs=[]
    let locked=false
    for(const child of p.children){
      if(child.namespaceURI!==ns||!['r','pPr','proofErr','bookmarkStart','bookmarkEnd'].includes(child.localName))locked=true
      if(child.localName!=='r')continue
      let text=''
      for(const part of child.children){
        if(part.namespaceURI!==ns)locked=true
        if(part.localName==='t')text+=part.textContent
        else if(part.localName==='tab')text+='\t'
        else if(['br','cr'].includes(part.localName))text+='\n'
        if(!['rPr','t'].includes(part.localName))locked=true
      }
      if(text)runs.push({node:child,text})
    }
    const text=runs.map(r=>r.text).join('')
    if(!text.trim())continue
    let parent=p.parentElement
    while(parent&&parent!==body&&parent.localName!=='tc')parent=parent.parentElement
    const style=elements(p,'pStyle')[0]?.getAttributeNS(ns,'val')||''
    rows.push({text,locked,cell:parent?.localName==='tc',heading:/^(Title|Heading)/i.test(style),
      numbered:!!elements(p,'numPr').length||/^ListNumber/i.test(style)})
    paragraphs.push({p,runs})
  }
  if(!rows.length||rows.length>2000||rows.reduce((n,r)=>n+r.text.length,0)>400000)throw Error('Choose a Word document with 1–2,000 readable paragraphs and up to 400,000 characters.')
  return {xml,files,rows,paragraphs,body,digest}
}

export async function wordSource(c,id){
  const {rows,digest}=await read(c,id)
  return {rows,word:{id,digest}}
}

export async function revisedWord(c,work,tracked,translationNotice=''){
  const origin=translationNotice?work.sourceWord:work.word
  const {xml,files,rows,paragraphs,body,digest}=await read(c,origin.id)
  if(digest!==origin.digest||rows.length!==work.rows.length||rows.some((r,i)=>r.text!==work.rows[i].text))throw Error(changed)
  const make=tag=>xml.createElementNS(ns,'w:'+tag)
  let revision=0
  function fragment(original,text,change){
    const run=make('r')
    const props=original&&elements(original,'rPr')[0]
    if(props)run.append(props.cloneNode(true))
    const value=make(change==='del'?'delText':'t')
    value.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
    value.textContent=text
    run.append(value)
    if(!tracked||!change)return run
    const wrapper=make(change)
    wrapper.setAttributeNS(ns,'w:id',String(++revision))
    wrapper.setAttributeNS(ns,'w:author',work.reviewer)
    wrapper.append(run)
    return wrapper
  }
  function revise(runs,before,after){
    // Walk source offsets, preserving the original formatting of each unchanged span.
    const parts=diffWordsWithSpace(before,after,{maxEditLength:1500,timeout:600})
    if(!parts)throw Error('This edit is too large to align. Split the paragraph before revising it.')
    let i=0,offset=0,style=null
    for(const part of parts){
      if(part.added){
        const anchor=runs[i]?.node||runs.at(-1).node
        const inserted=fragment(style||anchor,part.value,'ins')
        if(i===runs.length)anchor.after(inserted)
        else anchor.before(inserted)
        style=null
        continue
      }
      if(!part.removed)style=null
      let remaining=part.value.length
      while(remaining){
        const {node,text}=runs[i]
        const length=Math.min(remaining,text.length-offset)
        if(part.removed)style??=node
        if(!part.removed||tracked)node.before(fragment(node,text.slice(offset,offset+length),part.removed?'del':null))
        offset+=length
        remaining-=length
        if(offset===text.length){offset=0;i++}
      }
    }
    for(const {node} of runs)node.remove()
  }
  const section=Array.from(body.children).find(el=>el.localName==='sectPr')||null
  const edited=[]
  const changes=translationNotice?work.rows.map(row=>({text:row.text,value:row.target})):clauses(work)
  if(translationNotice){
    const note=make('p')
    note.append(fragment(null,translationNotice))
    body.insertBefore(note,body.firstChild)
  }
  changes.forEach(({text,value},i)=>{
    if(text===value)return
    if(/[\u0000-\u001f]/.test(value))throw Error('Keep each Word revision on one line. Check paragraph '+(i+1)+'.')
    if(i>=rows.length){
      const p=make('p')
      p.append(fragment(null,value,'ins'))
      body.insertBefore(p,section)
      edited.push({p,text,value})
    }else{
      if(rows[i].locked)throw Error('Paragraph '+(i+1)+' contains a special Word element. Keep it unchanged or use text only.')
      if(translationNotice&&work.to==='Urdu'){
        const p=paragraphs[i].p
        const props=elements(p,'pPr')[0]||make('pPr')
        if(!props.parentElement)p.prepend(props)
        if(!elements(props,'bidi').length)props.append(make('bidi'))
      }
      revise(paragraphs[i].runs,text,value)
      edited.push({p:paragraphs[i].p,text,value})
    }
  })
  // Check both views of each edit before a copy can leave the app. Do not
  // treat a successful ZIP write as evidence that a redline aligned.
  for(const {p,text,value} of edited){
    const accepted=elements(p,'t').map(el=>el.textContent).join('')
    const rejected=tracked?elements(p,'r').filter(r=>r.parentElement.localName!=='ins')
      .map(r=>elements(r,r.parentElement.localName==='del'?'delText':'t').map(el=>el.textContent).join('')).join(''):text
    if(accepted!==value||rejected!==text)throw Error('Word revision alignment failed. Review the changed paragraphs before retrying.')
  }
  files[path]=strToU8(new XMLSerializer().serializeToString(xml))
  parse(files[path])
  return new Blob([zipSync(files,{level:4})],{type})
}
