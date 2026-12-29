import {account} from '../session.js'

const $ = selector => document.querySelector(selector)
const step = $('#step')
const home = () => location.replace('../index.html#cases')
let deleteAt=0, mode, email = '', enrollment, timeout, deadline = 0, busy = false
const link = (action,text) => `<button type="button" class="link" data-go="${action}">${text}</button>`
const input = (name,title,type,autocomplete,limit) => `<label class="field">
  <input id="${name}" type="${type}" autocomplete="${autocomplete}" maxlength="${limit}" spellcheck="false"
    autocapitalize="none" placeholder=" " required><span>${title}</span></label>`
const error = msg => { $('#validation').textContent = msg }

function show(page, title, description, fields, submit, extra = '') {
  step.innerHTML = `<div class="flow ${page}">
    <h1>${title}</h1>
    <p class="intro">${description}</p>
    <form id="${page}">
      ${fields}
      <div id="validation" role="alert"></div>
      <button class="primary" type="submit">${submit}</button>
    </form>
    <p class="switch">${extra}</p>
  </div>`
  const first = $('input:not([readonly])')
  first?.focus({preventScroll:true})
  document.scrollingElement.scrollTop = 0
}

function emailStep() {
  const signup = mode === 'signup'
  show('address', signup ? 'Create your account' : 'Welcome back',
    signup ? 'Use your email as a local ID on this Mac. You’ll need an authenticator app.' :
      'Sign in to your workspace on this Mac.',
    input('email','Email address','email','username',254),'Continue',
    signup ? 'Already registered here? '+link('signin','Sign in') :
      'New to Juriva? '+link('signup','Create an account'))
  $('#email').value = email
}

function passwordStep() {
  const reset = mode === 'recover', login = mode === 'signin'
  show('credentials', reset ? 'Recover account' : login ? 'Enter your password' : 'Choose a password',
    reset ? 'Use your saved recovery key to set a new password and reconnect your authenticator.' :
      login ? 'Next, enter the code from your authenticator.' : 'Use 12–128 characters. Save your password somewhere safe.',
    `<div class="identity"><span id="addressLabel"></span>${link('back','Edit')}</div>
      ${reset ? input('recovery','Recovery key','password','off',64) : ''}
      <div class="password">${input('password',login?'Password':'New password','password',login?'current-password':'new-password',256)}
        <button type="button" data-go="reveal" aria-label="Show password">Show</button></div>
      ${login?'':input('confirm','Confirm password','password','new-password',256)}`,
    'Continue', login ? link('recover','Forgot password or lost authenticator?') :
      reset ? link('signin','Back to sign in') : link('back','Back'))
  $('#addressLabel').textContent = email
}

function backupStep() {
  show('backup','Save your recovery key',
    'You’ll need this key if you lose your password or phone. Store it privately, away from this Mac. It won’t be shown again.',
    `<input class="key" id="backupKey" aria-label="Recovery key" readonly>
      <label class="confirm"><input type="checkbox" required>I’ve saved my recovery key</label>`,
    'Set up authenticator',link('back','Cancel setup'))
  $('#backupKey').value = enrollment.recovery
  enrollment.recovery = ''
}

function codeStep() {
  const setup = !!enrollment
  show('otp',setup?'Link your authenticator':'Verify it’s you',
    setup ? 'Scan this QR code in your authenticator app, then enter the six-digit code below.' :
      'Enter the six-digit code for Juriva. If you just used it, wait for the next code.',
    (setup ? `<img id="qr" alt="Juriva authenticator setup QR code">
      <details><summary>Enter setup key manually</summary>
        <input class="key" id="manual" aria-label="Setup key" readonly></details>` : '') +
    (deleteAt?`<label class="confirm"><input id="restore" type="checkbox" required>Cancel deletion scheduled for ${new Date(deleteAt).toLocaleString()} and restore this account</label>`:'')+
    `<label class="digits"><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code"
        aria-label="Six-digit authenticator code" required pattern="[0-9]{6}" maxlength="12">${'<span aria-hidden="true"></span>'.repeat(6)}</label>`,
    deleteAt?'Restore and sign in':setup ? (mode==='recover'?'Reset and sign in':'Create account') : 'Sign in',
    link('back','Start over') + (setup?'':' · '+link('recover','Recover account')))
  if (setup) {
    $('#qr').src = 'data:image/png;base64,' + enrollment.qr
    $('#manual').value = enrollment.manual
    enrollment = null
  }
  const digits = $('#code')
  digits.oninput = () => {
    digits.value = digits.value.replace(/\D/g,'').slice(0,6)
    document.querySelectorAll('.digits span').forEach((box,n) => {
      box.textContent = digits.value[n] || ''
      box.classList.toggle('current',n===digits.value.length)
    })
  }
  digits.oninput()
}

function clearVerification() {
  clearTimeout(timeout)
  deadline = 0
  enrollment = null
}

function restart(message) {
  clearVerification()
  mode = mode==='signup' ? 'signup' : 'signin'
  emailStep()
  error(message)
}

function expireVerification() {
  restart('Verification expired. Start again.')
  // Remove the key and QR immediately, even if the native bridge is busy.
  // The vault also enforces the deadline on every request.
  account('cancel').catch(() => {})
}

// A suspended window can miss the timer. Recheck before using any setup data.
function checkDeadline() {
  if (!deadline || Date.now() < deadline) return false
  expireVerification()
  return true
}
window.addEventListener('focus', checkDeadline)
document.addEventListener('visibilitychange', checkDeadline)

async function reset(next) {
  clearVerification()
  mode = next
  // Clear sensitive fields now. Only show the next form when it can accept input.
  step.replaceChildren()
  try { await account('cancel') }
  finally {
    if (mode==='recover') passwordStep()
    else emailStep()
  }
}
async function perform(fn) {
  if (busy) return
  busy = true
  error('')
  const submit = $('.primary')
  submit.disabled = true
  try { await fn() }
  catch (e) { error(e.message) }
  finally { busy = false; submit.disabled = false }
}

step.onclick = e => {
  if (e.target.readOnly) e.target.select()
  const go = e.target.dataset.go
  if (!go || busy) return
  if (go==='reveal') {
    const visible = $('#password').type==='password'
    $('#password').type = visible ? 'text' : 'password'
    e.target.textContent = visible ? 'Hide' : 'Show'
    e.target.setAttribute('aria-label',e.target.textContent+' password')
    return
  }
  if ($('#email')) email = $('#email').value.trim()
  perform(() => reset(go==='back' ? (mode==='signup'?'signup':'signin') : go))
}
step.onsubmit = e => {
  e.preventDefault()
  if (checkDeadline()) return
  perform(async () => {
    switch (e.target.id) {
      case 'address':
        email = $('#email').value.trim().toLowerCase()
        return passwordStep()
      case 'credentials': {
        const password = $('#password').value
        if ($('#confirm') && $('#confirm').value!==password) throw Error('Passwords don’t match.')
        const result = await account(mode,{email,password,recovery:$('#recovery')?.value})
        deleteAt = Number.isSafeInteger(result.deleteAt)?result.deleteAt:0
        enrollment = mode==='signin' ? null : result
        deadline = result.expiresAt
        if (!Number.isSafeInteger(deadline) || deadline <= Date.now()) return expireVerification()
        timeout = setTimeout(expireVerification, deadline - Date.now())
        return enrollment ? backupStep() : codeStep()
      }
      case 'backup': return codeStep()
      case 'otp':
        try { await account('verify',{code:$('#code').value,restore:!!$('#restore')?.checked}) }
        catch (e) {
          if (!deadline || checkDeadline()) return
          const status = await account('status').catch(() => null)
          if (!deadline || checkDeadline()) return
          if (!status?.verificationPending) return restart(e.message)
          $('#code').select()
          throw e
        }
        // Verification may have committed before the deadline while its reply
        // was delayed. Keep the account, but never reopen an expired screen.
        if (!deadline || checkDeadline()) {
          try { await account('logout') }
          catch {
            step.textContent = 'Could not confirm sign-out. Quit Juriva to close this session.'
            return
          }
          mode = 'signin'
          emailStep()
          error('Verification expired. Sign in with a fresh code.')
          return
        }
        clearVerification()
        step.replaceChildren()
        home()
    }
  })
}

try {
  const status = await account('status')
  if (status.token) home()
  else await reset(status.registered?'signin':'signup')
} catch (e) { step.textContent = e.message }
JurivaArt.render($('#stage'))
