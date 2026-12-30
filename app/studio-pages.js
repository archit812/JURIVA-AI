// A continuous editor keeps selections stable. Paginate a detached copy for
// preview so page boundaries never become part of the legal text or undo stack.
export function previewPages(host,editor,settings){
  host.replaceChildren()
  let body,count=0
  function page(){
    const sheet=document.createElement('div')
    sheet.className='studio-sheet'
    sheet.dataset.margin=settings.margin
    sheet.style.setProperty("--leading",settings.spacing)
    sheet.innerHTML='<div class="running-head"></div><div class="studio-prose"></div><div class="running-foot"><span></span><span></span></div>'
    sheet.firstChild.textContent=settings.header
    sheet.lastChild.firstChild.textContent=settings.footer
    count++
    sheet.lastChild.lastChild.textContent=settings.numbers?String(count):''
    body=sheet.children[1]
    host.append(sheet)
  }
  function fits(){return body.scrollHeight<=body.clientHeight+1}
  function splitGroup(node){
    const table=node.tagName==='TABLE'
    const children=[...(table?node.rows:node.children)]
    let group=node.cloneNode(false)
    let container=table?group.appendChild(document.createElement('tbody')):group
    for(const [i,child] of children.entries()){
      if(!group.parentNode)body.append(group)
      container.append(child)
      if(fits())continue
      child.remove()
      if(!container.children.length)group.remove()
      if(body.children.length)page()
      group=node.cloneNode(false)
      if(group.tagName==='OL')group.start=i+node.start
      body.append(group)
      container=table?group.appendChild(document.createElement('tbody')):group
      container.append(child)
      if(!fits())throw Error('A row or list item is taller than one page. Split it before printing.')
    }
  }
  function splitParagraph(block){
    if(block.querySelector('br'))throw Error('Split long paragraphs at hard line breaks before printing.')
    const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT)
    const parts=[]
    let node,total=0
    while((node=walker.nextNode())){
      total+=node.length
      parts.push({node,end:total})
    }
    function piece(from,to){
      const a=parts.find(x=>x.end>from),b=parts.find(x=>x.end>=to)
      const range=document.createRange()
      range.setStart(a.node,a.node.length+from-a.end)
      range.setEnd(b.node,b.node.length+to-b.end)
      const fragment=block.cloneNode(false)
      // A range entirely inside a mark omits its common ancestors.
      let contents=range.cloneContents()
      let parent=range.commonAncestorContainer
      if(parent.nodeType===Node.TEXT_NODE)parent=parent.parentNode
      while(parent&&parent!==block){
        const wrapper=parent.cloneNode(false)
        wrapper.append(contents)
        contents=wrapper
        parent=parent.parentNode
      }
      fragment.append(contents)
      return fragment
    }
    const text=block.textContent
    for(let start=0;start<total;){
      let low=start,high=total
      while(low<high){
        const middle=Math.ceil((low+high)/2)
        const part=piece(start,middle)
        body.append(part)
        if(fits())low=middle
        else high=middle-1
        part.remove()
      }
      if(low===start){
        if(!body.children.length)throw Error('This paragraph cannot fit. Check its formatting.')
        page()
        continue
      }
      if(low<total){
        const space=text.lastIndexOf(' ',low-1)
        if(space>start)low=space+1
        if(low>start+1&&/[\uD800-\uDBFF]/.test(text[low-1]))low--
      }
      body.append(piece(start,low))
      start=low
      if(start<total)page()
    }
  }
  page()
  for(const child of editor.children){
    const block=child.cloneNode(true)
    for(const el of block.querySelectorAll('.selectedCell'))el.classList.remove('selectedCell')
    body.append(block)
    if(fits())continue
    block.remove()
    if(block.matches('ol,ul,table'))splitGroup(block)
    else if(block.matches('p')&&block.textContent.length>150)splitParagraph(block)
    else{
      if(body.children.length)page()
      body.append(block)
      if(!fits()){
        block.remove()
        if(!block.textContent.length)throw Error('Check the page layout before printing.')
        splitParagraph(block)
      }
    }
  }
  return count
}
