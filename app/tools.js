import { identity } from './session.js'
import { choices } from './looks.js'
import { icon } from './icons.js'

// Only fixed prototype routes enter the preview. No workspace data goes into the frame.
const groups = [
  ['Research & preparation', [
    ['assistant', 'spark', 'Ask Juriva', 'Explore the AI legal assistant', 'assistant'],
    ['research', 'check-search', 'Legal research', 'Search notes, citations and drafts', 'research'],
    ['acts', 'book', 'Bare Acts & Library', 'Browse statutes and sections', 'library'],
    ['arguments', 'target', 'Arguments & Moot', 'Arguments, objections and rebuttals'],
    ['hearing', 'cal', 'Hearing planner', 'Deadlines and hearing reminders', 'm/sharma/diary'],
    ['calendar', 'clock', 'Court calendar', 'Monthly hearing schedule', 'diary']
  ]],
  ['Documents & drafting', [
    ['summary', 'doc-text', 'Summariser', 'Key facts, issues and findings'],
    ['docqa', 'msg-doc', 'Ask your documents', 'Questions with page references'],
    ['drafting', 'pen', 'Drafting Studio', 'Guided drafting for a case'],
    ['templates', 'files', 'Drafting templates', 'Browse legal document templates', 'templates'],
    ['editor', 'doc-check', 'Draft editor', 'Review revisions and export a draft'],
    ['contract', 'shield-check', 'Contract review', 'Clause risks and suggested edits'],
    ['translate', 'lang', 'Legal translation', 'Compare original and translated text'],
    ['scan', 'scan', 'Scan from phone', 'Pair a phone and review scans', 'scan']
  ]],
  ['Chamber & preferences', [
    ['access', 'users', 'Access & audit', 'Case roles and activity history'],
    ['notifications', 'bell', 'Notifications', 'Hearing alerts and updates', 'notifications'],
    ['security', 'shield', identity?'Security & backups':'Security & privacy', 'Account and data controls', 'settings/security'],
    ['themes', 'palette', 'Themes & reading', 'Colour palettes and reading modes', 'settings/appearance']
  ]]
]

export const tools = groups.flatMap(([,items])=>items).map(([key,glyph,name,description,path]) =>
  ({key,glyph,name,description,path:path || 'm/sharma/'+key}))

export function shortcuts(active, origin) {
  const keys = origin ? ['arguments','summary','contract','acts','translate']
    : ['assistant','research','acts','drafting','templates','scan']
  const links = keys.map(key=>{
    const tool = tools.find(t=>t.key===key)
    return `<a href="#tool/${key}${origin}" class="${active===key?'active':''}">${icon(tool.glyph)}${tool.name}</a>`
  })
  return `<section class="quick"><small>Tool previews</small>${links.join('')}</section>`
}

export function directory(origin) {
  return `${origin ? `<div class="return-tools"><a href="#case${origin}/chat">${icon('chat')}Case chat</a><a href="#case${origin}/research">${icon('book')}Saved research</a><a href="#case${origin}/drafts">${icon('pen')}Case drafts</a></div>` : ''}
    <header><div><h1>All tools</h1>
    <p>Search your saved case records in Legal research. ${identity?'Manage your local account in Security &amp; backups. Remaining tools show fictional examples.':'Other tools show fictional examples.'}</p></div></header>
    ${groups.map(([title,items])=>`<section class="tool-section"><h2>${title}</h2>
      <div class="tool-grid">${items.map(([key,glyph,name,description])=>`
        <a class="card tool-card" href="#tool/${key}${origin}">
          <span class="tile">${icon(glyph)}</span>
          <div><h3>${name}</h3><p>${description}</p></div>${icon('chev-right')}
        </a>`).join('')}</div></section>`).join('')}`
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
