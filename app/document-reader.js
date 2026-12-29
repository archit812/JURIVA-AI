import {needsReview,unclearRegions,layout,languages,original,recognize,tables} from './document-engine.js'
import {esc} from './desk-text.js'

// Reading positions live only in this signed-in window. Never persist selections in web storage.
const positions=new Map()
addEventListener('pagehide',()=>positions.clear())
let persist
export function connectReader(save){persist=save}

function locate(text,ref){
  if(!ref?.quote)return
  let start=ref.offset
  if(!Number.isInteger(start)||start<0||text.slice(start,start+ref.quote.length)!==ref.quote){
    start=text.indexOf(ref.quote)
    if(start<0||text.indexOf(ref.quote,start+1)!==-1)return
  }
  return [start,start+ref.quote.length]
}
function decorate(node,text,ranges){
  const points=new Set([0,text.length])
  for(const pair of ranges)for(const x of pair)points.add(x)
  const boundaries=[...points].sort((a,b)=>a-b)
  node.replaceChildren()
  for(let i=1;i<boundaries.length;i++){
    const a=boundaries[i-1],b=boundaries[i]
    const content=text.slice(a,b)
    if(ranges.some(([start,end])=>start<=a&&a<end)){
      const mark=document.createElement('mark')
      mark.textContent=content
      node.append(mark)
    }else node.append(content)
  }
}
function drawImage(canvas,img,regions,ranges){
  canvas.width=img.naturalWidth
  canvas.height=img.naturalHeight
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='rgba(255,196,10,0.37)'
  for(const [start,len,x,y,w,h] of regions||[]){
    if(ranges.some(([a,b])=>a<start+len&&b>start))
      ctx.fillRect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height)
  }
}
function quality(row){
  if(!row.text.trim())return 'No readable text. Check the original or try another OCR language.'
  if(row.handwriting)return 'Handwriting flagged · Check this page against the original.'
  if(row.edited)return 'Manually corrected OCR · Check against the original.'
  if(!row.engine)return 'Extracted text'
  const warning=needsReview(row)?' · Uncertain text. Check handwriting and numbers.':' · Verify against the original.'
  return row.engine+' · '+row.confidence+'% OCR confidence'+warning
}
function uncertainText(row){
  const words=unclearRegions(row).map(([a,n])=>row.text.slice(a,a+n))
  if(!words.length&&!row.uncertain)return ''
  return '<details class="table-view"><summary>Check unclear text ('+Math.max(words.length,row.uncertain||0)+')</summary><p>'+
    esc(words.slice(0,80).join(' · '))+'</p><p>Confidence is an OCR estimate. Inspect handwriting on the original page.</p></details>'
}
function tableView(text){
  const groups=tables(text)
  if(!groups.length)return ''
  return '<details class="table-view"><summary>Extracted tables ('+groups.length+')</summary><p>Check the rows against the source before copying.</p>'+
    groups.map(rows=>'<table>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</table>').join('')+'</details>'
}
function selected(node){
  const sel=getSelection()
  if(!sel.rangeCount||sel.isCollapsed)return
  const range=sel.getRangeAt(0)
  if(!node.contains(range.commonAncestorContainer))return
  const before=document.createRange()
  before.selectNodeContents(node)
  before.setEnd(range.startContainer,range.startOffset)
  const raw=range.toString(),quote=raw.trim()
  if(quote)return {offset:before.toString().length+raw.indexOf(quote),quote}
}

export async function readSource(c,ref,key='source'){
  const d=c.docs.find(doc=>doc.id===ref[key])
  if(!d)throw Error('File unavailable in this case.')
  const dialog=document.querySelector('dialog')
  const files=c.docs.filter(doc=>doc.id!==d.id)
  dialog.classList.add('writing')
  dialog.innerHTML='<section class="reader"><div class="row"><h2 id="dialog-title">'+esc(d.name)+'</h2><button data-action="close">Close</button></div>'+
    '<div class="row source-tools"><label>Page<select id="source-page" disabled></select></label>'+
    '<label>Appearance<select id="reader-mode"><option>Dark</option><option>Paper</option><option>Original</option></select></label>'+
    (files.length?'<label>Compare<select id="compare-document"><option value="">One document</option>'+files.map((f,i)=>'<option value="'+i+'">'+esc(f.name)+'</option>').join('')+'</select></label>':'')+
    '<button data-action="download" data-id="'+esc(d.id)+'">Save original</button></div>'+
    '<div class="panes"><section id="reader-box"><p id="source-message">Reading locally…</p><div id="page-body"></div></section><section id="compare-pane" hidden></section></div><p role="alert" id="error"></p></section>'
  const root=dialog.querySelector('.reader'),$=selector=>root.querySelector(selector)
  const select=$('#source-page'),mode=$('#reader-mode'),msg=$('#source-message'),body=$('#page-body')
  const alive=()=>root.isConnected&&dialog.open
  const id=JSON.stringify([c.id,d.id])
  const pos=positions.get(id)||{page:1,top:0,mode:'Dark'}
  positions.set(id,pos)
  if(positions.size>100)positions.delete(positions.keys().next().value)
  let job,comparison=0
  const cleanup=()=>{
    if(dialog.open&&root.isConnected)return
    job?.abort()
    root.remove()
    document.removeEventListener('selectionchange',capture)
    dialog.removeEventListener('close',cleanup)
  }
  let selection
  function capture(){
    const copy=$('#source-copy')
    if(!alive()||!copy)return
    const sel=getSelection()
    if(copy.contains(sel.anchorNode))selection=selected(copy)
  }
  dialog.addEventListener('close',cleanup)
  document.addEventListener('selectionchange',capture)
  dialog.showModal()
  const error=e=>{$('#error').textContent=e.message||String(e)}
  const run=fn=>async()=>{try{$('#error').textContent='';await fn()}catch(e){if(alive())error(e)}}
  const raster=/\.(pdf|png|jpe?g)$/i.test(d.name)
  const requested=key==='source'?Number(ref.page):1
  const desired=requested||pos.page
  let rows
  try{rows=await layout(c,d)}catch(e){msg.textContent=e.message+' Save the original to inspect it.';return}
  if(!alive())return
  const options=list=>list.map((_,k)=>'<option>'+(k+1)+'</option>').join('')
  select.innerHTML=options(rows)
  select.value=String(rows[desired-1]?desired:1)
  select.disabled=false
  mode.value=pos.mode
  function appearance(){
    pos.mode=mode.value
    root.dataset.mode=mode.value
    if(raster&&mode.value==='Original'&&$('#show-original')&&$('.image-page').hidden)$('#show-original').click()
    else if(mode.value!=='Original'&&$('.image-page'))$('.image-page').hidden=true
  }
  mode.onchange=appearance
  if(files.length)$('#compare-document').onchange=run(async()=>{
    const turn=++comparison,pane=$('#compare-pane'),value=$('#compare-document').value
    pane.hidden=value===''
    pane.textContent=''
    if(pane.hidden)return
    const other=files[Number(value)]
    pane.textContent='Reading…'
    let list
    try{list=await layout(c,other)}
    catch(e){if(turn===comparison)pane.textContent=e.message;return}
    if(turn!==comparison||!alive())return
    pane.innerHTML='<div class="row"><strong>'+esc(other.name)+'</strong><label>Page<select>'+options(list)+'</select></label></div><p></p><div class="copy"></div>'
    const pick=pane.querySelector('select')
    pick.onchange=()=>{
      const row=list[Number(pick.value)-1]
      pane.querySelector('p').textContent=quality(row)
      pane.querySelector('.copy').textContent=row.text
    }
    pick.onchange()
  })
  function render(){
    job?.abort()
    job=new AbortController()
    const signal=job.signal
    selection=null
    const page=select.value,row=rows[Number(page)-1],text=row.text
    if(pos.page!==Number(page))pos.top=0
    pos.page=Number(page)
    $('#error').textContent=''
    msg.textContent=quality(row)
    const linked=c.notes.filter(n=>n.source===d.id&&n.page===page)
    let highlights=linked.map(n=>locate(text,n.anchor)).filter(Boolean)
    const target=Number(page)===desired&&locate(text,ref)
    if(target)highlights=[target,...highlights.filter(([a,b])=>a>=target[1]||b<=target[0])]
    else if(ref.quote&&Number(page)===desired)msg.textContent='Passage not located unambiguously. Check the original.'
    body.innerHTML=(raster?'<div class="reader-actions"><button id="show-original">View page</button>'+
      '<select aria-label="OCR language" id="ocr-lang">'+Object.entries(languages).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select><button id="ocr-run">Run OCR</button></div><div class="image-page" hidden><img id="page-preview" alt="Original page"><canvas></canvas></div><div id="ocr-result"></div>':'')+
      '<div id="source-copy" class="copy" tabindex="0"></div>'+uncertainText(row)+tableView(text)+
      (c.archived?'':'<div class="reader-actions"><button id="annotate">Highlight or comment</button><button data-bookmark="'+esc(d.id)+'">Bookmark page</button></div><div id="annotation"></div>')+
      linked.map(n=>'<p class="read-note">'+esc(n.text)+(n.turn!==undefined&&c.chat[n.turn]?' <a href="#case/'+esc(c.id)+'/chat/'+Number(n.turn)+'">Related chat →</a>':'')+'</p>').join('')
    const copy=$('#source-copy')
    decorate(copy,text,highlights)
    copy.onscroll=()=>{if(alive()&&copy.isConnected)pos.top=copy.scrollTop}
    function restorePosition(){
      copy.scrollTop=pos.top
      if(target){
        const range=document.createRange(),walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT)
        let left=target[0],node
        while((node=walker.nextNode())){
          if(left<node.length){
            range.setStart(node,left);range.collapse(true)
            copy.scrollTop+=range.getBoundingClientRect().top-copy.getBoundingClientRect().top-copy.clientHeight/3
            break
          }
          left-=node.length
        }
      }
    }
    if(!c.archived){
      $('#annotate').onmousedown=e=>{capture();e.preventDefault()}
      $('#annotate').onclick=run(()=>{
        const anchor=selection
        if(!anchor||anchor.quote.length>4000)throw Error('Select up to 4,000 characters on this page first.')
        $('#annotation').innerHTML='<blockquote>'+esc(anchor.quote)+'</blockquote><label>Private comment (optional)<textarea rows="2" maxlength="2000"></textarea></label><button>Save highlight</button>'
        $('#annotation button').onclick=run(async()=>{
          const comment=$('#annotation textarea').value.trim()
          const note={id:crypto.randomUUID(),section:'Private notes',source:d.id,page,anchor,text:comment||anchor.quote}
          await persist({...c,notes:[note,...c.notes]}, {source:d.id,page,...anchor})
        })
        $('#annotation textarea').focus()
      })
    }
    if(raster){
      const img=$('#page-preview'),image=$('.image-page')
      async function preview(){
        if(!img.src){
          img.src=await original(c,d,page)
          await img.decode()
          if(!signal.aborted)drawImage(image.querySelector('canvas'),img,row.regions,highlights)
        }
        return img.src
      }
      $('#show-original').onclick=run(async()=>{
        await preview()
        image.hidden=!image.hidden
      })
      $('#ocr-lang').value=row.lang||'eng'
      const button=$('#ocr-run')
      if(!c.archived&&!row.handwriting){
        const flag=document.createElement('button')
        flag.textContent='Flag handwriting'
        flag.title='Add a private reminder to verify handwriting on this page'
        button.after(flag)
        flag.onclick=run(async()=>{
          const note={id:crypto.randomUUID(),source:d.id,page,handwriting:true,section:'Private notes',text:'Verify unclear handwriting against the original.',bookmark:true}
          await persist({...c,notes:[note,...c.notes]},{source:d.id,page})
        })
      }
      button.onclick=run(async()=>{
        const result=$('#ocr-result')
        button.disabled=true
        result.textContent='Reading this page on your device…'
        try{
          const scan=await recognize(await preview(),$('#ocr-lang').value,signal)
          if(signal.aborted)return
          result.innerHTML='<p>'+quality(scan)+'</p><label>Review the recognized text<textarea rows="5" maxlength="50000">'+esc(scan.text)+'</textarea></label>'+
            (c.archived?'':'<button>Use for this page</button><p>Changes the searchable copy only. Check earlier highlights after replacing text.</p>')
          if(!c.archived)result.querySelector('button').onclick=run(async()=>{
            const text=result.querySelector('textarea').value
            if(!text.trim()||text.length>50000)throw Error('Use between 1 and 50,000 characters.')
            const next=text===scan.text?scan:{text,lang:scan.lang,edited:true}
            const docs=c.docs.map(f=>f===d?{...d,scans:{...d.scans,[page]:next}}:f)
            await persist({...c,docs},{source:d.id,page})
          })
        }catch(e){result.replaceChildren();if(!signal.aborted)throw e}
        finally{button.disabled=false}
      })
    }
    appearance()
    restorePosition()
  }
  select.onchange=render
  render()
  if(desired>rows.length)msg.textContent='Requested page unavailable. Showing page 1.'
}
