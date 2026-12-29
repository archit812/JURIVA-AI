import {identity} from './session.js'
import {invoke} from './native.js'
import {esc} from './desk-text.js'

const command=(name,args)=>invoke(name,{token:identity.token,...args})
export async function checkAtStartup(notify){
  try{
    const update=await command('release_update',{install:null})
    if(update.available)notify('An update is available in Plans & usage.')
  }catch{/* Offline startup must never block opening a case. */}
}

export function mountAccess(host,send=command,confirmInstall=window.confirm.bind(window)){
  const access=host.querySelector('[data-access]')
  const releases=host.querySelector('[data-updates]')
  const date=t=>new Date(t*1000).toLocaleString()
  const member=(op,data={})=>send('membership',{op,data})
  async function load(op='status',data={}){
    access.querySelectorAll('button').forEach(b=>b.disabled=true)
    try{
      const {configured,site,plan:p,expired,offline}=await member(op,data)
      if(!configured)return
      access.hidden=false
      host.querySelector('[data-price-note]').textContent='Reference prices for one person. See your organisation’s portal for available plans and trials.'
      const balance=p?.active?`<p><strong>${esc(p.tier)} · ${esc(p.remaining)} of ${esc(p.limit)} AI credits left</strong>
        ${p.voiceLimit?` · ${Math.floor(p.seconds/60)}m ${p.seconds%60}s voice left`:''}</p>
        <p>${p.reset===p.expiry?'Current period ends':'Resets'} ${esc(date(p.reset))}${p.tier==='firm'?' · Shared across the firm':''}</p>
        ${p.costs?.chat?`<p>Credits per request · Chat ${esc(p.costs.chat)} · Source selection ${esc(p.costs.plan)} · Draft ${esc(p.costs.write)} · Summary ${esc(p.costs.digest)}</p>`:''}
        ${p.enabled?'':'<p>Online AI is currently unavailable.</p>'}`:
        `<p>${offline?'Service unavailable. Try again when connected.':expired?'Link expired or revoked. Create another code.':p?'No active plan.':'Sign in to your organisation and create a device code.'} Your local files remain available.</p>`
      access.innerHTML=`<div class="plans-head"><h2>Organisation access</h2><button data-refresh>Refresh</button></div>
        ${balance}<p>${esc(site)} · Subscriptions, sign-in and support</p>
        <button data-portal>Open portal ↗</button>
        ${p||offline?'<button data-disconnect>Disconnect</button>':`<form><label>Device code <input name="code" type="password" required maxlength="43" minlength="43" autocomplete="off"></label><button>Link desktop</button></form>`}
        <p>Online requests share approved material with this organisation’s service and its AI provider.</p>
        <p role="alert"></p>`
      access.querySelector('[data-refresh]').onclick=()=>load()
      access.querySelector('[data-portal]').onclick=()=>member('open').catch(()=>access.querySelector('[role=alert]').textContent='Open the portal address above in your browser.')
      const form=access.querySelector('form')
      if(form)form.onsubmit=e=>{
        e.preventDefault()
        const code=form.elements.code.value.trim()
        form.reset()
        load('link',{code})
      }
      else access.querySelector('[data-disconnect]').onclick=()=>load('disconnect')
    }catch{
      access.hidden=false
      access.querySelectorAll('button').forEach(b=>b.disabled=false)
      if(!access.querySelector('[role=alert]')){
        access.innerHTML='<p role="alert"></p><button>Retry</button>'
        access.querySelector('button').onclick=()=>load()
      }
      access.querySelector('[role=alert]').textContent='Could not verify access. Check your connection and device code.'
    }
  }
  async function update(install=null){
    releases.hidden=false
    releases.innerHTML=`<h2>Desktop updates</h2><p role="status">${install?'Downloading and verifying the update…':'Checking for updates…'}</p>`
    try{
      const {version,configured,available}=await send('release_update',{install})
      releases.querySelector('p').textContent=`Version ${version} · `+(!configured?'Automatic updates are unavailable in this build.':available?`Version ${available} available`:'Up to date')
      if(!configured)return
      if(available){
        const button=document.createElement('button')
        button.textContent='Install and restart'
        button.onclick=()=>{
          if(confirmInstall(`Install Juriva ${available} and restart? Save open drafts and finish any calls first.`))update(available)
        }
        releases.append(button)
      }
    }catch{
      releases.querySelector('p').textContent='Update failed. Check your connection and try again.'
    }
    const check=document.createElement('button')
    check.textContent='Check again'
    check.onclick=()=>update()
    releases.append(check)
  }
  load()
  update()
}
