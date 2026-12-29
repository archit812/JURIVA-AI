import {eligibleResearch} from './answer-review.js'
import {contextRows} from './matter-data.js'
// Only these explicitly selected sections may enter a chat request.
export function records(c){
  return [
    ['Case details',[c.title,c.client,c.number,c.stage,c.court,c.date,c.time].filter(Boolean).join(' · ')],
    ['Notes',c.notes.filter(n=>n.section!=='Private notes').map(n=>n.section+' — '+n.text).join('\n')],
    ['Research',eligibleResearch(c).map(r=>[r.title,r.source,r.text].join('\n')).join('\n\n')],
    ['Drafts',(c.drafts||[]).map(r=>r.title+'\n'+r.text).join('\n\n')],
    ['Case file',contextRows(c).map(r=>r.text).join('\n')],
    ['Last 3 exchanges',(c.chat||[]).slice(-3).map(m=>'Q: '+m.question+'\nA: '+m.answer).join('\n\n')]
  ].filter(([,value])=>value)
}

// Optional, one-message context. Typing and sending never opens this section.
export function bindContext(c,bar){
  const toggle=bar.querySelector('.context-toggle')
  const area=bar.nextElementSibling
  const choices=area.querySelector('.source-checks')
  const preview=area.querySelector('.context-preview')
  let options
  bar.selectedRecords=()=>(options||[]).filter((_,index)=>choices.children[index].querySelector('input').checked)
  function update(){
    const selected=bar.selectedRecords()
    preview.textContent=selected.map(([name,value])=>'['+name+']\n'+value).join('\n\n')
    preview.hidden=!selected.length
    toggle.querySelector('span').textContent=selected.length?'Context · '+selected.length:'Context'
  }
  toggle.onclick=()=>{
    if(!options){
      options=records(c)
      for(const [name] of options){
        const label=document.createElement('label')
        const box=document.createElement('input')
        box.type='checkbox'
        label.append(box,name)
        choices.append(label)
      }
      choices.onchange=update
    }
    area.hidden=!area.hidden
    toggle.setAttribute('aria-expanded',String(!area.hidden))
  }
  bar.querySelector('[data-mode=local]').addEventListener('click',()=>{
    if(!area.hidden)toggle.click()
    for(const box of choices.querySelectorAll('input'))box.checked=false
    update()
  })
}
