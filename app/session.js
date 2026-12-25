// The native process is the authority for account state and decryption.
export const desktopVault = location.protocol === 'tauri:' ||
  location.hostname === 'tauri.localhost' || !!window.__TAURI_INTERNALS__
export let identity = null
let leaving = false

export async function account(action, data = {}) {
  if (!desktopVault || !window.__TAURI__?.core?.invoke) throw Error('Open the Juriva desktop app to use local accounts.')
  try {
    return await window.__TAURI__.core.invoke('account', {action, data})
  } catch (reason) {
    if (identity && String(reason).startsWith('Workspace locked')) lock()
    throw Error(String(reason))
  }
}

export function vault(action, data = {}) {
  if (!identity || leaving) throw Error('Workspace locked. Sign in again.')
  return account(action, {...data, token: identity.token})
}

function conceal() {
  document.title = 'Juriva'
  document.documentElement.hidden = true
  document.querySelectorAll('dialog[open]').forEach(d => d.close())
}

// Discard cached views when traversing history, including OTP setup screens.
if (desktopVault) {
  addEventListener('pagehide', conceal)
  addEventListener('pageshow', e => { if (e.persisted) location.reload() })
}

async function lock(explicit = false) {
  if (leaving) return
  leaving = true
  conceal()
  identity = null
  if (explicit) {
    try { await account('logout') }
    catch {
      document.body.textContent = 'Could not confirm sign-out. Quit Juriva to close this session.'
      document.documentElement.hidden = false
      return
    }
  }
  location.replace('./access/login.html')
}
export const signOut = () => lock(true)

export async function start() {
  if (!desktopVault) return true
  const current = await account('status')
  if (!current.token) {
    await lock()
    return false
  }
  identity = current
  let visibilityEpoch = 0
  const check = async () => {
    if (leaving) return
    const epoch = visibilityEpoch
    try {
      if ((await account('status')).token !== current.token) return lock()
      if (!leaving && epoch === visibilityEpoch && !document.hidden) {
        document.documentElement.hidden = false
      }
    } catch { await lock(true) }
  }
  setInterval(check, 10000)
  addEventListener('focus', check)
  // Keep the previous case out of view until the native session is confirmed.
  const recheck = () => {
    if (leaving) return
    visibilityEpoch++
    document.documentElement.hidden = true
    if (!document.hidden) check()
  }
  document.addEventListener('visibilitychange', recheck)
  if (document.hidden) recheck()
  let last = 0
  const touch = e => {
    if (leaving || !e.isTrusted || performance.now() - last < 10000) return
    last = performance.now()
    vault('touch').catch(() => lock(true))
  }
  for (const event of ['keydown','pointerdown','wheel','input']) {
    addEventListener(event, touch, {passive:true})
  }
  return true
}
