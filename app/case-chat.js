import {contextRows,scheduleText,pending,summary as describeEntry} from './matter-data.js'
import { sourceLabel } from './model.js'

// Deterministic local lookup. Keep private notes, file bodies and other cases out.
function lookup(c, question) {
  const notes = c.notes.filter(n=>n.section!=='Private notes')
  const research = c.research || []
  const drafts = c.drafts || []
  const hearing = c.date ? [scheduleText(c),c.court].filter(Boolean).join(' · ') : 'No hearing date recorded.'
  const metadata = [c.title,c.number,c.court,c.stage,c.client && 'Client · '+c.client].filter(Boolean)
  const noteText = n => [n.section+' — '+n.text,sourceLabel(c,n)].filter(Boolean).join('\n')
  const q = question.toLowerCase()
  if (/^(hi|hey|hello|namaste|नमस्ते)[!?.\s]*$/i.test(q)) return 'Hi! I can look up saved case details offline. Try “Case summary” or “Next hearing”.'
  if (/next hearing|hearing date|when.*hearing|ag[l]?i.*(date|tarikh)|अगली तारीख/.test(q)) return hearing
  if (/summar|overview|recap|brief me|सारांश/.test(q)) {
    const summary = notes.filter(n=>['Case summary','Key facts','Last hearing'].includes(n.section))
    return [...metadata,'Next hearing · '+hearing,...summary.map(noteText)].join('\n')
  }
  const work=category=>pending(c).filter(t=>t.category===category).map(t=>describeEntry(c,'tasks',t))
  if (/carry|bring/.test(q)) return notes.filter(n=>n.section==='Documents to carry').map(noteText).concat(work('Document to carry')).join('\n') || 'No checklist saved. Add a “Documents to carry” note.'
  if (/argument|objection|counterpoint/.test(q)) return notes.filter(n=>['Arguments','Likely objections'].includes(n.section)).map(noteText).concat(work('Argument')).join('\n') || 'No arguments or objections recorded yet.'
  if (/^(show |list |what |which |my |the |case |all |are |this |in |available )*(files?|documents?|attachments?)\b/.test(q))
    return c.docs.map(d=>d.name).join('\n') || 'No documents added yet.'
  if (/^(show |list |saved |my |the |case |all )*(research|authorities|citations?)\b/.test(q))
    return research.map(r=>[r.title,r.source,r.text].filter(Boolean).join('\n')).join('\n\n') || 'No saved research yet.'
  if (/^(show |list |saved |my |the |case |all )*drafts?\b/.test(q))
    return drafts.map(r=>r.title).join('\n') || 'No drafts saved yet.'
  const register=contextRows(c)
  const request=[[/exhibit|evidence register/,'Exhibits'],[/parties|counsel|opposing party/,'Parties'],[/chronology|timeline/,'Chronology'],[/tasks?|deadline/,'Tasks'],[/hearing history|past hearings/,'Hearings'],[/closure|final order/,'Closure']].find(([re])=>re.test(q))
  if(request)return register.filter(r=>r.label.startsWith(request[1]+' ·')).map(r=>r.text).join('\n\n')||'No matching entries in '+request[1]+'.'
  if (/\bclient\b/.test(q)) return c.client ? 'Client · '+c.client : 'No client recorded yet.'
  if (/\bcourt\b/.test(q)) return c.court || 'No court recorded yet.'
  if (/case number/.test(q)) return c.number || 'No case number recorded yet.'
  const terms = [...new Set(q.match(/[\p{L}\p{N}\p{M}]+/gu)||[])]
    .filter(t=>t.length>2 && !['the','for','and','was','are','with','what','which','from','this','tell','about','show','case','when','did','how','can','any','find'].includes(t))
  const searchable = [...notes.map(noteText),...register.map(r=>r.text),...c.docs.map(d=>d.name),
    ...research.map(r=>[r.title,r.source,r.text].join('\n')),...drafts.map(r=>'Draft · '+r.title+'\n'+r.text)]
  const hits = searchable.map(text=>({text,score:terms.filter(t=>text.toLowerCase().includes(t)).length}))
    .filter(row=>row.score).sort((a,b)=>b.score-a.score).slice(0,3)
  return hits.length ? 'Matching case records\n\n'+hits.map(r=>r.text).join('\n\n')
    : 'No matching record. Try “Case summary”, “Next hearing” or a keyword from a saved note. I can’t read file contents or search online.'
}

export function caseAnswer(c, question) {
  const result = lookup(c,question)
  return result.length <= 4000 ? result : result.slice(0,4000)+'…\nOpen the original records for the full text.'
}
