import {DOMSerializer,zipSync,strToU8} from './vendor/editor.js'
import {native,exportCopy} from './native.js'
import {fonts} from './studio-editor.js'
import {esc} from './desk-text.js'

// Build both export formats from a fresh schema serialization. Never copy the
// live editing DOM, private annotations, history or assistant conversation.
export function exportPage(doc,edits=[]){
  const serializer=DOMSerializer.fromSchema(doc.type.schema)
  const root=document.createElement('div')
  root.append(serializer.serializeFragment(doc.content))
  if(!edits.length)return root
  let rendered=0
  const blocks=root.querySelectorAll('p,h1,h2')
  let i=0
  doc.descendants((node,pos)=>{
    if(!node.isTextblock)return
    const block=blocks[i++],start=pos+1
    let offset=0,modified=false
    const part=end=>serializer.serializeFragment(node.content.cut(offset,end))
    for(const edit of edits){
      if(edit.from<start||edit.to>start+node.content.size)continue
      if(!modified)block.replaceChildren()
      modified=true
      rendered++
      block.append(part(edit.from-start))
      offset=edit.from-start
      if(edit.to>edit.from){
        const del=document.createElement('del')
        del.dataset.author=edit.author
        del.append(part(edit.to-start))
        block.append(del)
      }
      if(edit.value){
        const ins=document.createElement('ins')
        ins.dataset.author=edit.author
        ins.textContent=edit.value
        block.append(ins)
      }
      offset=edit.to-start
    }
    if(modified)block.append(part(node.content.size))
    return false
  })
  if(rendered!==edits.length)throw Error('One or more tracked edits could not be placed. Review them before exporting.')
  return root
}

const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const types='application/vnd.openxmlformats-officedocument.wordprocessingml.'
const xml=s=>strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s)
const safe=s=>esc(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,''))
const relationship=(id,type,path)=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>'
const relationships=items=>xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.join('')+'</Relationships>')
const props={STRONG:'<w:b/>',EM:'<w:i/>',U:'<w:u w:val="single"/>',S:'<w:strike/>',MARK:'<w:highlight w:val="yellow"/>'}
function run(text,{font=0,size=12,style='',deleted=false}={}){
  const tag=deleted?'w:delText':'w:t'
  const content=text.split(/\r?\n/).map(s=>'<'+tag+' xml:space="preserve">'+safe(s)+'</'+tag+'>').join('<w:br/>')
  return '<w:r><w:rPr><w:rFonts w:ascii="'+fonts[font]+'" w:hAnsi="'+fonts[font]+'"/><w:sz w:val="'+size*2+'"/><w:szCs w:val="'+size*2+'"/>'+style+'</w:rPr>'+content+'</w:r>'
}
export function wordFile(root,page){
  let revision=0
  const lists=[]
  const spacing='<w:spacing w:after="156" w:line="'+Math.round(page.spacing*240)+'" w:lineRule="auto"/>'
  function inline(node,attrs){
    if(node.nodeType===3)return run(node.data,attrs)
    if(node.tagName==='BR')return '<w:r><w:br/></w:r>'
    const style=attrs.style+(props[node.tagName]||'')
    const next={...attrs,...node.dataset,style,deleted:node.tagName==='DEL'||attrs.deleted}
    const body=[...node.childNodes].map(child=>inline(child,next)).join('')
    if(!['DEL','INS'].includes(node.tagName))return body
    const tag='w:'+node.localName
    return '<'+tag+' w:id="'+(++revision)+'" w:author="'+safe(next.author)+'">'+body+'</'+tag+'>'
  }
  function block(el,num='',level=0){
    if(el.matches('ol,ul')){
      const id=lists.push({type:el.tagName==='OL'?1:0,start:el.start||1})
      const bullet='<w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+id+'"/></w:numPr>'
      return [...el.children].map(li=>[...li.children].map((b,i)=>block(b,i?'':bullet,level+1)).join('')).join('')
    }
    if(el.tagName==='TABLE'){
      const edges=['top','left','bottom','right','insideH','insideV'].map(side=>'<w:'+side+' w:val="single" w:sz="6" w:color="888888"/>').join('')
      const grid=[...el.rows[0].cells].map(()=>'<w:gridCol/>').join('')
      return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+edges+'</w:tblBorders></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+
        [...el.rows].map(row=>'<w:tr>'+[...row.cells].map(cell=>'<w:tc>'+[...cell.children].map(b=>block(b)).join('')+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'
    }
    const size={H1:24,H2:16}[el.tagName]||12
    const direction=el.dir==='rtl'?'<w:bidi/>':''
    const align=el.dir==='rtl'?'right':el.dataset.align==='justify'?'both':el.dataset.align||'left'
    level+=Number(el.dataset.indent)||0
    const indent=level?'<w:ind w:left="'+level*600+'" w:hanging="'+(num?300:0)+'"/>':''
    return '<w:p><w:pPr>'+num+direction+spacing+indent+'<w:jc w:val="'+align+'"/></w:pPr>'+
      [...el.childNodes].map(n=>inline(n,{size,style:(size>12?'<w:b/>':'')+(direction?'<w:rtl/>':'')})).join('')+'</w:p>'
  }
  const body=[...root.children].map(b=>block(b)).join('')
  const margin=Math.round(({normal:25,narrow:15,wide:32}[page.margin])*1440/25.4)
  const section='<w:sectPr><w:headerReference w:type="default" r:id="head"/><w:footerReference w:type="default" r:id="foot"/>'+
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="'+margin+'" w:right="'+margin+'" w:bottom="'+margin+'" w:left="'+margin+'" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>'
  const numbering=['bullet','decimal'].map((fmt,i)=>'<w:abstractNum w:abstractNumId="'+i+'"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="'+fmt+'"/><w:lvlText w:val="'+(i?'%1.':'•')+'"/></w:lvl></w:abstractNum>').join('')+
    lists.map(({type,start},i)=>'<w:num w:numId="'+(i+1)+'"><w:abstractNumId w:val="'+type+'"/>'+
      (start===1?'':'<w:lvlOverride w:ilvl="0"><w:startOverride w:val="'+start+'"/></w:lvlOverride>')+'</w:num>').join('')
  const parts={document:'document.main',header:'header',footer:'footer',numbering:'numbering'}
  const overrides=Object.entries(parts).map(([name,type])=>'<Override PartName="/word/'+name+'.xml" ContentType="'+types+type+'+xml"/>').join('')
  return new Blob([zipSync({
    '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+overrides+'</Types>'),
    '_rels/.rels':relationships([relationship('main','officeDocument','word/document.xml')]),
    'word/_rels/document.xml.rels':relationships([relationship('head','header','header.xml'),relationship('foot','footer','footer.xml'),relationship('lists','numbering','numbering.xml')]),
    'word/document.xml':xml('<w:document xmlns:w="'+w+'" xmlns:r="'+rel+'"><w:body>'+body+section+'</w:body></w:document>'),
    'word/numbering.xml':xml('<w:numbering xmlns:w="'+w+'">'+numbering+'</w:numbering>'),
    'word/header.xml':xml('<w:hdr xmlns:w="'+w+'"><w:p>'+run(page.header,{size:10})+'</w:p></w:hdr>'),
    'word/footer.xml':xml('<w:ftr xmlns:w="'+w+'"><w:p>'+run(page.footer,{size:10})+(page.numbers?run('  ')+'<w:fldSimple w:instr="PAGE"/>':'')+'</w:p></w:ftr>')
  })],{type:types+'document'})
}

export async function saveWord(root,page,title,tracked){
  return saveWordFile(wordFile(root,page),title,tracked)
}
export async function saveWordFile(file,title,tracked){
  const name=(title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').slice(0,60)||'Draft')+(tracked?' - tracked':'')+'.docx'
  if(native)return exportCopy(file,name)
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  return true
}
