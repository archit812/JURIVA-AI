import { identity } from './session.js'
import { choices } from './looks.js'
import {esc} from './desk-text.js'
import {personal} from './recovery.js'
import { icon } from './icons.js'

// Only fixed prototype routes enter the preview. No workspace data goes into the frame.
const groups = [
  ['Research & preparation', [
    ['assistant', 'spark', 'Ask Juriva', 'Explore the AI legal assistant', 'assistant'],
    ['research', 'check-search', 'Legal research', 'Search notes, citations and drafts', 'research'],
    ['acts', 'book', 'Bare Acts & Library', 'Browse statutes and sections', 'library'],
    ['arguments', 'target', 'Argument preparation', 'Arguments, objections and rebuttals'],
    ['hearing', 'cal', 'Hearing planner', 'Deadlines and hearing reminders', 'm/sharma/diary'],
    ['calendar', 'clock', 'Court calendar', 'Weekly hearing schedule', 'diary']
  ]],
  ['Documents & drafting', [
    ['summary', 'doc-text', 'Summariser', 'Key facts, issues and findings'],
    ['docqa', 'msg-doc', 'Ask your documents', 'Questions with page references'],
    ['drafting', 'pen', 'Drafting Studio', 'Guided drafting for a case'],
    ['templates', 'files', 'Drafting templates', 'Browse legal document templates', 'templates'],
    ['editor', 'doc-check', 'Draft editor', 'Review revisions and export a draft'],
    ['specialist', 'shield-check', 'Specialist review', 'Review evidence by practice area', 'm/sharma/contract'],
    ['contract', 'doc-check', 'Contract review', 'Check clauses and propose changes'],
    ['translate', 'lang', 'Legal translation', 'Review a bilingual draft side by side'],
    ['scan', 'scan', 'Scan from phone', 'Import phone scans into a case', 'scan']
  ]],
  ['Chamber & preferences', [
    ['access', 'users', 'Access & audit', 'Case roles and activity history'],
    ['notifications', 'bell', 'Notifications', 'Hearing alerts and updates', 'notifications'],
    ['security', 'shield', identity?'Security & backups':'Security & privacy', 'Account and data controls', 'settings/security'],
    ['themes', 'palette', 'Themes & reading', 'Reading size and contrast', 'settings/appearance']
  ]]
]

export const tools = groups.flatMap(([,items])=>items).map(([key,glyph,name,description,path]) =>
  ({key,glyph,name,description,path:path || 'm/sharma/'+key}))

export function shortcuts(active, origin) {
  const keys = origin ? ['arguments','summary','specialist','acts','translate']
    : ['assistant','research','acts','drafting','templates','scan']
  const links = keys.map(key=>{
    const tool = tools.find(t=>t.key===key)
    return `<a href="#tool/${key}${origin}" class="${active===key?'active':''}">${icon(tool.glyph)}${tool.name}</a>`
  })
  return `<section class="quick"><small>Tools</small>${links.join('')}</section>`
}

export function directory(origin) {
  return `${origin ? `<div class="return-tools"><a href="#case${origin}/chat">${icon('chat')}Case chat</a><a href="#case${origin}/research">${icon('book')}Saved research</a><a href="#case${origin}/drafts">${icon('pen')}Case drafts</a></div>` : ''}
    <header><div><h1>All tools</h1>
    <p>${origin?'Case tools open in the selected matter.':'Choose a case when a tool needs one.'}</p></div></header>
    ${groups.map(([title,items])=>`<section class="tool-section"><h2>${title}</h2>
      <div class="tool-grid">${items.map(([key,glyph,name,description])=>`
        <a class="card tool-card" href="#tool/${key}${origin}">
          <span class="tile">${icon(glyph)}</span>
          <div><h3>${name}</h3><p>${['security','access'].includes(key)&&!personal()?'Desktop account required':description}</p></div>${icon('chev-right')}
        </a>`).join('')}</div></section>`).join('')}`
}

export function destination(key,origin,cases){
  const scoped={contract:'contract',translate:'translate',scan:'documents/scan',arguments:'prepare',summary:'documents/summary',docqa:'documents/docqa',drafting:'drafts/new',templates:'drafts/templates',editor:'drafts',specialist:'specialist',hearing:'file/hearings'}
  if(Object.hasOwn(scoped,key)){
    if(origin&&cases.some(c=>'/'+c.id===origin&&!c.archived))return '#case'+origin+'/'+scoped[key]
    return ''
  }
  if(key==='assistant')return origin?'#case'+origin+'/chat':'#assistant'
  if(key==='access'&&personal())return '#firm'+origin
  if(key==='calendar')return '#diary'+origin
  return null
}

export function toolPage(tool,cases,origin,choose){
  const active=cases.filter(c=>!c.archived)
  const picker=active.map(c=>`<a class="btn" href="#tool/${tool.key}/${esc(c.id)}">${esc(c.title)} · ${esc(c.number||c.court||'No case number')}</a>`).join('')
  const content=choose?`<p>Select an active case</p>${picker||'<a href="#cases">Create a case first →</a>'}`:
    tool.key==='themes'?`<label>Reading style<select data-reading>
      <option value="standard">Standard</option><option value="large">Large text</option><option value="contrast">High contrast</option></select></label>
      <p>Applies to case notes, chat responses and reading panes on this device.</p><div class="copy">Sample text · Next hearing</div>`:
    `<p>Use your signed-in desktop workspace for this tool. The browser preview cannot access the encrypted vault.</p>
      ${identity?'<a href="?ui=desk#tool/security">Open personal workspace</a>':'<a href="#cases">Back to cases</a>'}`
  return `<a href="#tools${origin}">← All tools</a><section class="account-settings"><h1>${tool.name}</h1>${content}</section>`
}

export function readingStyle(select){
  const key='juriva.reading'
  function apply(value){
    document.documentElement.dataset.reading=['large','contrast'].includes(value)?value:'standard'
  }
  try{apply(localStorage.getItem(key))}catch{apply('standard')}
  if(!select)return
  select.value=document.documentElement.dataset.reading
  select.onchange=()=>{
    apply(select.value)
    try{localStorage.setItem(key,select.value)}catch{}
  }
}

export function preview(tool,origin) {
  const palette = document.documentElement.dataset.palette
  const desktop = document.documentElement.classList.contains('desk')
  const native = Boolean(window.__TAURI__?.core?.invoke)
  const matterPath = origin && ['assistant','research','acts'].includes(tool.key)
  const path = matterPath ? 'm/sharma/'+tool.key : tool.path
  return `<div class="preview-bar">
    <a href="#tools${origin}">${icon('arrow-left')} All tools</a>
    ${desktop&&tool.key==='research'?`<a href="#tool/research${origin}">Saved research</a>`:''}
    ${palette?`<div class="demo-notice">${choices()}</div>`:''}
    <p><strong>Preview</strong> · Fictional examples only. Changes won’t be saved.</p>
    ${tool.key==='assistant'?'<a href="./concepts/">'+icon('palette')+'15 AI designs</a>':''}
    ${origin?`<a href="#case${origin}">Back to case${icon('arrow-right')}</a>`:''}
    </div>
    <iframe title="${tool.name} preview" referrerpolicy="no-referrer" sandbox="allow-scripts"
      src="./premium/index.html${native?'?desktopApp=1'+(desktop?'&desk=1':''):desktop?'?desk=1':palette?'?palette='+encodeURIComponent(palette):''}#/${path}"></iframe>`
}
