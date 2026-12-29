import {identity,vault} from './session.js'
import {mountAccess} from './access.js'
import {esc} from './desk-text.js'

// Public launch references only. This catalogue cannot grant or change access.
const offers=[
  {name:'Starter',audience:'Students',monthly:299,yearly:2990,credits:500},
  {name:'Professional',audience:'Independent advocates',monthly:799,yearly:7990,credits:1500},
  {name:'Premium',audience:'Advocates using voice',monthly:1499,yearly:14990,minutes:60,credits:3500}
]
const format=n=>n.toLocaleString('en-IN')
const monthLabel=month=>new Date(month+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})
const kinds=[['chat','Chat replies'],['plan','Source selections'],['write','Drafts'],['digest','Document summaries']]

function comparison(annual){
  return offers.map(p=>`<article>
    <h3>${p.name}</h3><p>${p.audience}</p>
    <strong>₹${format(annual?p.yearly:p.monthly)}</strong><span> / ${annual?'year':'month'}</span>
    ${annual?`<p class="saving">Save ₹${format(12*p.monthly-p.yearly)} per year</p>`:''}
    <ul><li>${format(p.credits)} AI credits / month</li>
    <li>${p.minutes?p.minutes+' voice minutes / month':'Conversational voice excluded'}</li></ul>
  </article>`).join('')
}

function activity(row){
  const count=kinds.reduce((n,[key])=>n+row[key],0)
  const coverage=row.reported===count?'':` · ${format(row.reported)} of ${format(count)} requests reported`
  return `<div class="activity-totals">
    <div><strong data-total>${format(count)}</strong><span>Completed AI requests</span></div>
    <div><strong data-tokens>${row.reported?format(row.tokens):'—'}</strong><span>Reported tokens${coverage}</span></div>
    <div><strong data-live>${format(row.live)}</strong><span>Live session setups</span></div>
  </div>
  ${count?`<details><summary>Request breakdown</summary><dl>${kinds.map(([key,label])=>`<div><dt>${label}</dt><dd>${format(row[key])}</dd></div>`).join('')}</dl></details>`:''}
  <p>One task can use several requests. Token totals come from the provider. Live setups can include calls that never connected.</p>`
}

export function mountPlans(host,read=identity?()=>vault('ai_activity'):null){
  host.innerHTML=`<div class="plans-body">
    <section data-access hidden></section>
    <section aria-labelledby="usage-title">
      <div class="plans-head"><h1 id="usage-title">AI activity</h1><div data-period></div></div>
      <div data-activity aria-live="polite"><p>${read?'Reading activity…':'Sign in to the desktop app to see your monthly AI activity.'}</p></div>
      ${read?'<p>Recorded on this Mac by account and UTC month, including online requests from demo cases. This log stores counts only.</p>':''}
    </section>
    <section aria-labelledby="comparison-title">
      <div class="plans-head"><h2 id="comparison-title">Compare plans</h2>
        <div role="group" aria-label="Price period"><button aria-pressed="true" data-cycle="month">Monthly</button><button aria-pressed="false" data-cycle="year">Yearly</button></div>
      </div>
      <p data-price-note>Reference prices for one person. Checkout and free trials are closed.</p>
      <div class="plan-options" aria-live="polite">${comparison(false)}</div>
      <p>All three include case files, study tools, billing, backups and exports. Firm pricing is pending.</p>
      <details><summary>How allowances work</summary>
        <p>These proposed monthly allowances are subject to launch verification. Requests and tokens do not show your credit balance. Premium voice would count connected time, including mute, and reset monthly without rollover, even on annual billing.</p>
      </details>
    </section><section data-updates hidden></section></div>`
  if(identity)mountAccess(host)
  const cycles=host.querySelectorAll('[data-cycle]')
  for(const button of cycles)button.onclick=()=>{
    for(const b of cycles)b.setAttribute('aria-pressed',String(b===button))
    host.querySelector('.plan-options').innerHTML=comparison(button.dataset.cycle==='year')
  }
  if(!read)return
  const body=host.querySelector('[data-activity]'),period=host.querySelector('[data-period]')
  async function load(){
    try{
      const {months,incomplete}=await read()
      if(!body.isConnected)return
      const show=index=>{
        const warning=incomplete?'<p role="alert">Some activity could not be saved during this session. Totals may be incomplete.</p>':''
        body.innerHTML=warning+activity(months[index])
      }
      show(0)
      period.innerHTML=`<select aria-label="Activity month">${months.map((m,i)=>`<option value="${i}">${esc(monthLabel(m.month))}</option>`).join('')}</select><button data-reload>Refresh</button>`
      const select=period.querySelector('select')
      select.onchange=()=>show(select.selectedIndex)
    }catch{
      body.innerHTML='<p role="alert">Could not read this account’s activity. Try again.</p>'
      period.innerHTML='<button data-reload>Retry</button>'
    }
  }
  period.onclick=e=>{
    if(e.target.matches('[data-reload]')){
      e.target.disabled=true
      load()
    }
  }
  load()
}
