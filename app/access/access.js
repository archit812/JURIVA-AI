// Local design preview. Nothing is submitted to a server or saved as an account.
;(()=>{
const designs=['Indigo Fold','Glass Tide','Chambers','Eclipse','Fine Lines','Case Files','Opal','Horizon']
const stage=document.querySelector('#stage')
const horizon=document.body.classList.contains('horizon')
const nav=document.querySelector(horizon?'#preview-note':'#review')
const params=new URLSearchParams(location.search)
const sample='advocate@example.com'
let chosen=horizon?8:(Number(params.get('design'))||8)
if(!Number.isInteger(chosen)||chosen<1||chosen>8)chosen=1
const clean=params.get('clean')==='1'
let signup=params.get('mode')==='signup',step='email',email='',returnStep='email'
const icons={
 arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
 prev:'<path d="m15 18-6-6 6-6"/>',next:'<path d="m9 6 6 6-6 6"/>',
 back:'<path d="M19 12H5m6 6-6-6 6-6"/>',
 eye:'<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
 eyeOff:'<path d="m3 3 18 18M9 5q7-2 13 7l-3 4m-4 2Q8 21 2 12l3-4"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 edit:'<path d="m15 5 4 4M4 20l5-1L21 7l-4-4L5 15z"/>',
 tick:'<path d="m7 12 3 3 7-7"/><circle cx="12" cy="12" r="10"/>',
 key:'<circle cx="8" cy="15" r="5"/><path d="m12 11 8-8m-4 4 3 3m-6 0 2 2"/>',
 scales:'<path d="M12 3v17m-5 1h10M3 7l9-2 9 2M5 7l-3 7h6zm14 0-3 7h6zM2 14q3 4 6 0m8 0q3 4 6 0"/>'
}
const icon=name=>`<svg viewBox="0 0 24 24" class="ico" aria-hidden="true">${icons[name]}</svg>`
const mark = `<img class="mark juriva-mark" src="../brand/juriva-mark.svg" alt="">`
const brand=`<div class="brand juriva-brand">${mark}JURIVA</div>`
const canvas=name=>`<canvas data-wave="${name}" aria-hidden="true"></canvas>`
const strata=`<div class="strata" aria-hidden="true"><div></div><div></div><div></div></div>`
const filaments=`<svg class="filaments" viewBox="0 0 600 470" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="thread"><stop stop-color="#17dcff"/><stop offset=".4" stop-color="#7970ff"/><stop offset=".8" stop-color="#f880fb"/><stop offset="1" stop-color="#ffa1df"/></linearGradient></defs>
 ${Array.from({length:68},(_,i)=>`<path d="M-40 ${135+i*3} C195 ${-130+i*8} 320 ${570-i*8} 650 ${100+i*2.5}"/>`).join('')}</svg>`
const folders=`<div class="case-art" aria-hidden="true"><div class="file-back"></div><div class="paper p1"></div><div class="paper p2"><b>${icon('scales')}</b><i></i><i></i><i></i></div><div class="file-front">${mark}</div></div>`
const court=`<svg class="temple" viewBox="0 0 580 420" fill="none" stroke="currentColor" aria-hidden="true">
 <defs><linearGradient id="roof" x2="0" y2="1"><stop stop-color="#e2eeff" stop-opacity=".6"/><stop offset="1" stop-color="#d3c8ff" stop-opacity=".03"/></linearGradient></defs>
 <circle cx="290" cy="210" r="204" opacity=".23"/><circle cx="290" cy="210" r="180" opacity=".22"/>
 <path d="M67 162 290 59l223 103z" fill="url(#roof)"/><path d="M97 155 290 67l193 88zM72 163h436v10H72zm12 11h412v14H84zm-3 15h418v6H81z"/>
 <path d="M254 133h72m-36-33v45m-21 0h42m-56-31 35-7 35 7m-64-1-10 19h20zm58 0-10 19h20zm-68 19q10 13 20 0m38 0q10 13 20 0" stroke-width="1.6"/>
 ${Array.from({length:8},(_,i)=>`<g transform="translate(${93+i*51} 195)"><path d="M0 0h37v6H0zM4 6h29v6H4zM8 12h21l2 121H6zM3 133h31v6H3zM0 139h37v6H0Z" fill="url(#roof)"/><path d="M13 14l-1 115m7-115v115m5-115 1 115"/></g>`).join('')}
 <path d="M77 341h426v8H77zm-12 8h450v9H65zm-12 9h474v9H53zM20 368h540m-504 10h468M10 162h36m488 0h36"/>
 </svg>`
const layouts=[
  ()=>`${canvas('reference')}<div class="shell"><div class="visual">${brand}${strata}<div class="copy"><h2>Your practice,<br>in one place.</h2><p>Cases, research and drafting.</p></div></div><section></section></div>`,
  ()=>`${canvas('tide')}<div class="shell"><section></section></div>`,
  ()=>`<div class="shell"><section></section><div class="visual">${canvas('court')}<div class="copy"><h2>From first brief<br>to final hearing.</h2></div>${court}</div></div>`,
  ()=>`${canvas('eclipse')}${brand}<div class="shell"><section></section></div>`,
  ()=>`${canvas('reference')}<div class="shell"><div class="visual">${canvas('ink')}${brand}<div class="copy"><h2>Make room for<br>clear thinking.</h2></div>${filaments}</div><section></section></div>`,
  ()=>`<div class="shell"><div class="visual">${canvas('folio')}${brand}${folders}<div class="copy"><h2>Every case has a home.</h2></div></div><section></section></div>`,
  ()=>`${canvas('opal')}${brand}<div class="shell"><section></section></div>`,
  ()=>`${canvas('horizon')}<div class="shell"><section></section></div>`
]
const pad=n=>String(n).padStart(2,'0')
let favourites=[]
if(!horizon)try{ favourites=JSON.parse(localStorage.getItem('juriva.access.picks')||'[]').filter(n=>designs[n-1]) }catch{}
function controls(){
  if(horizon){
    nav.innerHTML=`<span>Preview · Sample details only</span>
      ${['email','password'].includes(step)?button('example','Fill sample '+step):''}`
    document.title='Juriva · '+(signup?'Sign up':'Sign in')
    return
  }
  if(clean){ nav.hidden=true;document.body.classList.add('clean');return }
  nav.innerHTML=`<div class="nav-start"><b>Design preview</b><small>Use sample details only</small>
    ${step==='email'?'<button type="button" class="use-example" data-act="example">Fill sample email</button>':''}</div>
    <div class="chooser"><button type="button" data-act="prev" aria-label="Previous design">${icon('prev')}</button>
    <select aria-label="Choose a design" id="pick">${designs.map((name,i)=>`<option value="${i+1}" ${chosen===i+1?'selected':''}>${pad(i+1)}　${name}${favourites.includes(i+1)?'  ★':''}</option>`).join('')}</select>
    <button type="button" data-act="next" aria-label="Next design">${icon('next')}</button>
    <button class="star" data-act="star" type="button" aria-label="Favourite this design" aria-pressed="${favourites.includes(chosen)}">${favourites.includes(chosen)?'★':'☆'}</button></div>
    <div class="steps">${['Sign in','Sign up','Password','OTP'].map((label,i)=>`<button type="button" data-act="stage${i}" aria-pressed="${(step==='email'?(signup?1:0):step==='password'?2:step==='otp'?3:-1)===i}">${label}</button>`).join('')}</div>`
  nav.querySelector('select').onchange=e=>choose(+e.target.value)
}
function choose(n){
  chosen=(n+7)%8+1
  clearInterval(countdown)
  if(stage.querySelector('#email'))email=stage.querySelector('#email').value.trim()
  stage.className='d'+chosen
  stage.innerHTML=layouts[chosen-1]()
  document.title='Juriva · '+pad(chosen)+' '+designs[chosen-1]
  JurivaArt.render(stage)
  render()
}
function button(action,content,cls='link'){
  return `<button class="${cls}" type="button" data-act="${action}">${content}</button>`
}
const primary=text=>`<button class="primary" type="submit">${text}${[1,3,5,6].includes(chosen)?icon('arrow'):''}</button>`
const field=(type,title,attrs='')=>`<label class="field"><input aria-label="${title}" type="${type}" required placeholder=" " ${attrs}><span>${title}</span></label>`
const divider=`<div class="divider"><span>or</span></div>`
const exampleCode='247815'
let countdown,readyAt=0
function render(){
  controls()
  clearInterval(countdown)
  const section=stage.querySelector('section')
  const back=button('back',icon('back')+'Back','back')
  const emailTag=`<div class="identity"><span></span>${button('edit','Edit')}</div>`
  const hint=`<p id="validation" role="alert"></p>`
  const modeSwitch=`<p class="switch">${signup?'Already have an account?':'New to Juriva?'} ${button('mode',signup?'Sign in':'Sign up')}</p>`
  let content
  if(step==='email'){
    content=`<h1>${signup?'Create your account':'Welcome back'}</h1>
      <p class="intro">${signup?'Get started with your email address.':'Sign in to your Juriva workspace.'}</p>
      <form novalidate autocomplete="off">
      ${field('email','Email address','id="email" maxlength="254" autocomplete="off" spellcheck="false" autocapitalize="none"')}
      ${hint}${primary('Continue')}${divider}
      ${button('code',icon('mail')+'Use a one-time code','secondary')}</form>${modeSwitch}`
  }else if(step==='password'){
    content=`${back}<h1>${signup?'Create a password':'Enter your password'}</h1>
      ${emailTag}<form novalidate autocomplete="off">
      <div class="password">${field('password','Password','id="password" autocomplete="new-password" maxlength="128"')}<button type="button" data-act="show" aria-label="Show password">${icon('eye')}</button></div>
      ${signup?'<p class="help">Use at least 8 characters in this preview.</p>':''}
      ${hint}${primary('Continue')}${divider}${button('code',icon('mail')+'Use a one-time code','secondary')}</form>${modeSwitch}`
  }else if(step==='otp'){
    content=`${back}<h1>Check your email</h1>
      <p class="intro">Enter the six-digit code for</p>${emailTag}
      <form novalidate autocomplete="off">
        <label class="digits"><input id="code" inputmode="numeric" type="text" aria-label="Six-digit code" maxlength="12" autocomplete="off" required>
        ${Array.from({length:6},()=>'<span aria-hidden="true"></span>').join('')}</label>
        <p class="help demo-hint">Preview code <b>${exampleCode}</b> · No email sent</p>
        ${hint}${primary('Continue')}
        <div class="resend">${button('resend','Resend code')}</div>
      </form>${button('password',icon('key')+(signup?'Create a password':'Use your password'),'alt')}`
  }else{
    content=`<div class="done">${icon('tick')}</div><h1>Preview complete</h1><p class="intro">${signup?'Sign-up':'Sign-in'} flow complete. No account was created and no data was sent.</p>${button('reset','Start again','primary')}`
  }
  const signature=[2,3,8].includes(chosen)?brand:chosen===7?mark:''
  section.innerHTML=`<div class="flow ${step}">${signature}${content}</div>`
  if(section.querySelector('.identity'))section.querySelector('.identity span').textContent=email
  const form=section.querySelector('form')
  if(!form)return
  form.onsubmit=e=>{e.preventDefault();forward(false)}
  form.oninput=()=>{form.querySelector('#validation').textContent='';form.querySelector('input').removeAttribute('aria-invalid')}
  const input=form.querySelector('input')
  if(step==='email')input.value=email
  if(step==='otp'){
    input.oninput=()=>{
      input.value=input.value.replace(/\D/g,'').slice(0,6)
      form.querySelectorAll('.digits span').forEach((el,i)=>{
        el.textContent=input.value[i]||''
        el.classList.toggle('current',i===Math.min(input.value.length,5))
      })
    }
    input.oninput()
    const resend=form.querySelector('[data-act=resend]')
    function tick(){
      const time=Math.ceil((readyAt-Date.now())/1000)
      resend.disabled=time>0
      resend.textContent=time>0?'Resend code in '+time+'s':'Resend code'
      if(time<=0)clearInterval(countdown)
    }
    countdown=setInterval(tick,500);tick()
  }
}
function focus(){stage.querySelector('input')?.focus({preventScroll:true})}
function error(message){
  stage.querySelector('#validation').textContent=message
  stage.querySelector('input').setAttribute('aria-invalid','true')
  focus()
}
function enterOtp(){
  returnStep=step
  readyAt=Date.now()+30000
  step='otp'
}
function forward(code){
  const input=stage.querySelector('input')
  if(step==='email'){
    email=input.value.trim()
    if(!email||!input.validity.valid||!/^.+@[^@]+[.][^@.]+$/.test(email))return error('Enter a valid email address, such as '+sample+'.')
    if(code)enterOtp()
    else step='password'
  }else if(step==='password'){
    if(code)enterOtp()
    else{
      if(!input.value.trim()||(signup&&input.value.length<8))return error(signup?'Enter at least 8 characters.':'Enter a sample password.')
      if(signup)enterOtp()
      else step='done'
    }
  }else if(step==='otp'){
    if(input.value!==exampleCode)return error('Use the six-digit preview code shown above.')
    step='done'
  }
  render();focus()
}
function act(e){
  const action=e.target.closest('[data-act]')?.dataset.act
  if(!action)return
  switch(action){
    case 'next':return choose(chosen+1)
    case 'prev':return choose(chosen-1)
    case 'example':{
      const input=stage.querySelector('input')
      input.value=step==='password'?'example-only':sample
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.focus()
      return
    }
    case 'star':
      favourites=favourites.includes(chosen)?favourites.filter(n=>n!==chosen):[...favourites,chosen]
      try{localStorage.setItem('juriva.access.picks',JSON.stringify(favourites))}catch{}
      controls();return
    case 'stage0':case 'stage1':
      signup=action==='stage1';step='email';email='';break
    case 'stage2':case 'stage3':
      email=sample;step='password';if(action==='stage3')enterOtp();break
    case 'mode':signup=!signup;step='email';email='';break
    case 'edit':step='email';break
    case 'back':step=step==='otp'?returnStep:'email';break
    case 'show':{
      const input=stage.querySelector('#password'),show=input.type==='password'
      input.type=show?'text':'password'
      const btn=stage.querySelector('[data-act=show]')
      btn.innerHTML=icon(show?'eyeOff':'eye')
      btn.setAttribute('aria-label',show?'Hide password':'Show password')
      return
    }
    case 'password':step='password';break
    case 'resend':readyAt=Date.now()+30000;break
    case 'code':return forward(true)
    case 'reset':email='';step='email';signup=false;break
  }
  render()
  if(!action.startsWith('stage'))focus()
}
nav.addEventListener('click',act)
stage.addEventListener('click',act)
document.addEventListener('keydown',e=>{
  if(horizon && e.key==='Escape' && window.parent!==window){
    e.preventDefault()
    window.parent.postMessage('juriva:close-access','*')
  }
  if(horizon||e.target.matches('input,select')||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')choose(chosen+(e.key==='ArrowRight'?1:-1))
})
if(['otp','password'].includes(params.get('step'))){step=params.get('step');email=sample}
choose(chosen)
})()
