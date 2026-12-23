// Browsers keep their own shortcuts. The desktop webview zooms the whole page,
// including the tool frame, without changing the native window dimensions.
;(() => {
  const frame = window !== window.top
  const invoke = window.__TAURI__?.core?.invoke
  if (frame ? !new URLSearchParams(location.search).has('desktopApp') : !invoke) return

  window.addEventListener('keydown', event => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.isComposing || event.defaultPrevented) return
    const step = ['-', '_', '−'].includes(event.key) || event.code === 'NumpadSubtract' ? -1
      : ['+', '='].includes(event.key) || event.code === 'NumpadAdd' ? 1
      : event.key === '0' || event.code === 'Numpad0' ? 0 : null
    if (step === null) return
    event.preventDefault()
    event.stopPropagation()
    if (frame) window.parent.postMessage({type:'juriva:zoom',step}, '*')
    else adjust(step)
  }, true)
  if (frame) return

  const levels = [50,60,70,80,90,100,110,125,150,175,200]
  const storageKey = 'juriva.desktop.zoom'
  let percent = 100
  let queued = Promise.resolve()
  let timer
  function show(text){
    let badge = document.querySelector('#zoom-status')
    if (!badge) {
      badge = document.createElement('output')
      badge.id = 'zoom-status'
      badge.setAttribute('aria-live','polite')
    }
    const parent = document.querySelector('dialog[open]') || document.body
    parent.append(badge)
    badge.textContent = text
    clearTimeout(timer)
    timer = setTimeout(()=>badge.remove(),1100)
  }
  function adjust(step){
    if (![0,1,-1].includes(step)) return
    queued = queued.then(async()=>{
      const index = Math.max(0,Math.min(levels.length-1,levels.indexOf(percent)+step))
      const next = step === 0 ? 100 : levels[index]
      await invoke('set_page_zoom',{percent:next})
      percent = next
      try { localStorage.setItem(storageKey,String(percent)) } catch {}
      show('Zoom ' + percent + '%')
    }).catch(()=>show('Zoom unavailable'))
  }
  window.addEventListener('juriva:zoom',event=>adjust(event.detail))
  window.addEventListener('message',event=>{
    if (event.data?.type === 'juriva:zoom' && event.source && event.source === (document.querySelector('dialog[open] iframe') || document.querySelector('iframe'))?.contentWindow) {
      adjust(event.data.step)
    }
  })
  let saved
  try { saved = Number(localStorage.getItem(storageKey)) } catch {}
  if (levels.includes(saved) && saved!==100) {
    queued = invoke('set_page_zoom',{percent:saved}).then(()=>{percent=saved}).catch(()=>{})
  }
})()
