// Temporary, URL-scoped appearance previews in the fictional workspace.
const comparison = new URLSearchParams(location.search).get('compare')
export const compareColors = comparison==='colors'
const compareDark = comparison==='dark'
const looks = compareColors
  ? [['sapphire','Sapphire'],['jade','Jade'],['iris','Iris'],['ember','Ember']]
  : [['original','Original'],['refined','Refined']]
if (!compareDark && !compareColors) looks.push(['chambers','Chambers'],['ledger','Ledger'],['dusk','Dusk'],['folio','Folio'])

function setLook(key) {
  const root = document.documentElement
  if (compareColors) {
    root.dataset.look = 'refined'
    root.dataset.palette = key
    // Sandboxed previews have an opaque origin. Send only the palette identifier.
    document.querySelector('.preview iframe')?.contentWindow.postMessage({palette:key}, '*')
  } else if (key==='original') delete root.dataset.look
  else root.dataset.look = key
  for (const button of document.querySelectorAll('[data-choice]'))
    button.setAttribute('aria-pressed', String(button.dataset.choice===key))
}

export function startPreviews() {
  const key = new URL(location.href).searchParams.get('look')
  setLook(looks.some(([id])=>id===key) ? key : looks[0][0])
  document.addEventListener('click', event=>{
    const choice = event.target.closest('[data-choice]')?.dataset.choice
    if (!looks.some(([id])=>id===choice)) return
    const url = new URL(location.href)
    if (choice==='original') url.searchParams.delete('look')
    else url.searchParams.set('look',choice)
    history.replaceState(history.state,'',url)
    setLook(choice)
  })
}

export function choices() {
  const root = document.documentElement
  const active = root.dataset.palette || root.dataset.look || 'original'
  return `<div role="group" aria-label="Compare desktop designs">
    ${looks.map(([id,label])=>`<button type="button" data-choice="${id}" aria-pressed="${id===active}">${label}</button>`).join('')}
  </div>`
}

export function demoHeader() {
  return `<div class="demo-notice no-print${compareDark?' compare-dark':''}">
    <span>Demo · Fictional cases</span>
    ${choices()}
    <a href="./#cases">My workspace →</a>
  </div>`
}
