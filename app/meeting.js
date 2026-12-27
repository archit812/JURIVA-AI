import {esc} from './desk-text.js'
import {pending} from './matter-data.js'
import {today} from './model.js'

// Extract sentences locally, retaining the speaker's words instead of inferring commitments.
export function minutes(text){
  const lines=[...new Set(text.split(/[\r\n]+|(?<=[.!?।])\s+/u).map(x=>x.trim()).filter(Boolean))]
  const decisions=lines.filter(x=>/\b(agreed|decided|confirmed|approved|deadline|settled|resolved|next hearing)\b|तय|सहमत|निर्णय|अगली सुनवाई/iu.test(x))
  const actions=lines.filter(x=>/\b(action|follow.up|to.do|will|must|need to|please|shall|prepare|collect|send|call|schedule|review|obtain|update|draft|verify)\b|करना|करेंगे|भेजें|तैयार|जांच|लाना|करें/iu.test(x))
  const selected=new Set([...decisions,...lines].slice(0,5))
  return {summary:lines.filter(x=>selected.has(x)).join('\n').slice(0,4000),actions:actions.filter(x=>x.length<=240).slice(0,20)}
}

export function reviewMeeting(result,status,target,c,text,submit){
  const {summary,actions}=minutes(text)
  result.innerHTML=`<h2>Review meeting notes</h2>${target}
    <form><label>Meeting date<input type="date" name="date" required value="${today()}"></label>
    <label>Summary<textarea name="summary" rows="6" maxlength="4000" required>${esc(summary)}</textarea></label>
    <p>Local sentence extracts. Check names, dates and omissions against the transcript.</p>
    <label class="voice-consent"><input type="checkbox" name="include"> Save the transcript with this private note</label>
    <h2>Follow-up tasks</h2><p>Only checked tasks enter the case task list. Dated tasks may create a generic reminder if Calendar sync is enabled.</p>
    <div class="meeting-items"></div><button type="button" data-add-task>Add task</button>
    <button class="primary">Save reviewed meeting</button></form>`
  const form=result.querySelector('form'),list=form.querySelector('.meeting-items')
  function add(title){
    const row=document.createElement('div')
    row.innerHTML=`<input type="checkbox" aria-label="Include task"><input aria-label="Task title" maxlength="240" placeholder="Describe task"><input type="date" aria-label="Due date">`
    row.children[1].value=title
    row.children[0].checked=!title
    list.append(row)
    form.querySelector('[data-add-task]').disabled=list.children.length>=30
    if(!title)row.children[1].focus()
  }
  actions.forEach(add)
  form.querySelector('[data-add-task]').onclick=()=>add('')
  form.onsubmit=e=>{
    e.preventDefault()
    const fields=form.elements,body=fields.summary.value.trim()
    if(!body){status.textContent='Enter a meeting summary.';return}
    const content=`Meeting · ${fields.date.value}\n${body}`+(fields.include.checked?'\n\nTranscript\n'+text:'')
    if(content.length>20000){status.textContent='Private notes allow 20,000 characters. Shorten the transcript or save just the summary.';return}
    const tasks=[],seen=new Set(pending(c).map(x=>x.title.trim().toLowerCase()))
    for(const row of list.children){
      const [check,task,when]=row.children
      if(!check.checked)continue
      const title=task.value.trim(),key=title.toLowerCase()
      if(!title||seen.has(key)){status.textContent='Give each selected task a unique title. Check existing tasks too.';task.focus();return}
      seen.add(key)
      tasks.push({id:crypto.randomUUID(),title,date:when.value,category:'Follow-up',bundle:false,updated:Date.now()})
    }
    if(form.isConnected)submit({id:crypto.randomUUID(),section:'Private notes',text:content},tasks)
  }
}
