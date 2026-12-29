import {identity} from './session.js'
import {invoke,aiScope} from './native.js'
import {outline} from './voice-commands.js'

// No case data enters session negotiation. Only the optional, reviewed excerpt
// can be appended later. Model speech and delegation events cannot run commands.
export function mountLive(panel,focused,review){
  panel.innerHTML=`<div class="live-intro">
    <h2>GPT Live</h2>
    <p>Talk with an AI voice in English, Hindi or Hinglish. Check important details yourself.</p>
    <p data-ready role="status"></p>
    <label class="live-consent"><input type="checkbox" disabled> I agree to stream microphone audio to OpenAI. I have permission from anyone who may be heard. API charges may apply.</label>
    <button class="primary" data-connect disabled>Start live conversation</button>
    </div>
    <section class="live-call" hidden>
      <div class="voice-bar"><strong data-state role="status"></strong><button data-mute>Mute</button><button data-end>End call</button></div>
      <audio autoplay></audio>
      <button data-play hidden>Play AI voice</button>
      <div data-lines aria-live="off"></div>
      <button data-use disabled>End & review my command</button>
      <details data-context hidden><summary>Share an excerpt with GPT Live</summary>
        <p>Only the text below will be added to this conversation. Remove any sensitive details first.</p>
        ${focused&&!focused.confidential?'<button data-excerpt>Preview last hearing</button>':''}
        <label>Excerpt<textarea rows="4" maxlength="350" autocomplete="off" placeholder="Type or paste up to 350 characters"></textarea></label>
        <button data-share>Send excerpt to OpenAI</button><p data-delivery role="status"></p>
      </details>
    </section>
    <p class="voice-hint">No case files are shared automatically. Juriva clears the live transcript when the call ends. Choose review to keep your latest words in the command box.</p>`
  const $=selector=>panel.querySelector(selector)
  const start=$('[data-connect]'),consent=$('input'),intro=$('.live-intro'),call=$('.live-call')
  const state=$('[data-state]'),mute=$('[data-mute]'),audio=$('audio'),play=$('[data-play]')
  const lines=$('[data-lines]'),use=$('[data-use]'),ready=$('[data-ready]')
  const context=$('[data-context]'),excerpt=$('textarea'),share=$('[data-share]'),delivery=$('[data-delivery]')
  let active=null,enabled=false,epoch=0
  function refresh(){
    consent.disabled=!enabled||!!active
    start.disabled=!enabled||!consent.checked||!!active
  }
  async function check(){
    if(active)return
    const request=++epoch
    enabled=false
    refresh()
    ready.textContent='Checking Live availability…'
    if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){
      ready.textContent='This window cannot start an audio call. Local dictation is still available.'
      return
    }
    const configured=await invoke('live_status').catch(()=>false)
    if(request!==epoch)return
    enabled=configured===true
    ready.textContent=enabled?'Ready to connect. No audio is being sent.':'GPT Live is unavailable. Check the owner service and its OpenAI Live key. Local commands still work.'
    refresh()
  }
  const duration=(s,action)=>invoke('membership',{token:s.token,op:'duration',data:{call:s.id,action}})
  async function meter(s,action){
    const started=performance.now()
    try{
      const {seconds}=await duration(s,action)
      if(active!==s)return false
      const left=seconds*1000-(performance.now()-started)
      if(!Number.isFinite(left)||left<=0||seconds>30)throw Error()
      clearTimeout(s.limit)
      s.limit=setTimeout(()=>{if(active===s)end('Voice time ended. Check Plans & usage.')},left)
      if(left>15000)s.renew=setTimeout(()=>meter(s,'renew'),left-12000)
      return true
    }catch{
      if(active===s&&action==='start')end('Voice access unavailable. Check Plans & usage.')
      return false
    }
  }
  function end(reason='Call ended.'){
    const s=active
    active=null
    if(s){
      clearTimeout(s.timeout)
      clearTimeout(s.ackTimer)
      clearTimeout(s.limit)
      clearTimeout(s.renew)
      if(s.id)duration(s,'end').catch(()=>{})
      s.stream?.getTracks().forEach(t=>t.stop())
      s.channel?.close()
      s.peer?.close()
      audio.pause()
      audio.srcObject=null
    }
    consent.checked=false
    intro.hidden=false
    call.hidden=context.hidden=play.hidden=true
    context.open=false
    share.disabled=false
    lines.replaceChildren()
    excerpt.value=delivery.textContent=''
    ready.textContent=reason
    refresh()
  }
  function transcript(s,role,delta){
    if(typeof delta!=='string'||!delta)return
    if(s.role!==role){
      const row=document.createElement('p')
      const label=document.createElement('strong')
      label.textContent=role==='user'?'You':'Juriva AI'
      s.text=document.createElement('span')
      row.append(label,s.text)
      lines.append(row)
      if(lines.children.length>20)lines.firstChild.remove()
      s.role=role
      if(role==='user')s.last=''
    }
    s.text.textContent=(s.text.textContent+delta).slice(0,4000)
    if(role==='user'){
      s.last=s.text.textContent.trim()
      use.disabled=!s.last
    }
    lines.scrollTop=lines.scrollHeight
  }
  async function message(s,raw){
    if(s!==active)return
    let e
    try{e=JSON.parse(raw)}catch{return}
    if(e?.type==='session.started'&&!s.ready){
      if(s.starting)return
      s.starting=true
      if(s.id&&(!await meter(s,'start')||active!==s))return
      clearTimeout(s.timeout)
      s.ready=true
      state.textContent='Live · Microphone on'
      mute.disabled=context.hidden=false
      s.stream.getAudioTracks()[0].enabled=true
    }else if(e?.type==='session.input_transcript.delta')transcript(s,'user',e.delta)
    else if(e?.type==='session.output_transcript.delta')transcript(s,'assistant',e.delta)
    else if(e?.type==='session.thinking.appended'&&s.pending&&s.pending===e.client_event_id){
      clearTimeout(s.ackTimer)
      s.pending=null
      share.disabled=false
      delivery.textContent='Excerpt received.'
      excerpt.value=''
    }else if(e?.type==='session.delegation.created'){
      delivery.textContent='To perform a workspace action, end the call and review your command.'
      if(e.delegation?.target==='client'&&typeof e.delegation.id==='string'&&s.channel.readyState==='open'){
        s.channel.send(JSON.stringify({type:'session.commentary.append',delegation_id:e.delegation.id,
          content:'No action taken. The lawyer can choose End and review my command to continue locally.'}))
      }
    }else if(['error','session.error','session.ended','session.closed'].includes(e?.type)){
      end('The Live session ended. Check access or try again.')
    }
  }
  function playReply(s){
    audio.play().then(()=>{if(active===s)play.hidden=true}).catch(()=>{if(active===s)play.hidden=false})
  }
  async function connect(){
    if(!enabled||!consent.checked||active||panel.hidden||document.hidden)return
    const s=active={last:''}
    refresh()
    intro.hidden=true
    call.hidden=false
    use.disabled=mute.disabled=true
    mute.textContent='Mute'
    state.textContent='Waiting for microphone access…'
    const fail=()=>{if(s===active)end('Connection interrupted. The microphone is off.')}
    s.timeout=setTimeout(()=>{if(s===active)end('Connection timed out. The microphone is off.')},45000)
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
      if(active!==s){stream.getTracks().forEach(t=>t.stop());return}
      s.stream=stream
      const track=stream.getAudioTracks()[0]
      track.enabled=false
      track.onended=fail
      state.textContent='Connecting to GPT Live…'
      const peer=s.peer=new RTCPeerConnection()
      peer.addTrack(track,stream)
      peer.ontrack=event=>{
        if(active!==s||event.track.kind!=='audio')return
        audio.srcObject=event.streams[0]||new MediaStream([event.track])
        playReply(s)
      }
      peer.onconnectionstatechange=()=>{
        if(['failed','disconnected','closed'].includes(peer.connectionState))fail()
      }
      const channel=s.channel=peer.createDataChannel('oai-events')
      channel.onclose=channel.onerror=fail
      channel.onmessage=e=>message(s,e.data)
      const offer=await peer.createOffer()
      if(active!==s)return
      await peer.setLocalDescription(offer)
      if(active!==s)return
      s.token=identity?.token
      const scope=await aiScope(focused)
      if(active!==s)return
      const answer=await invoke('live_session',{sdp:offer.sdp,consent:true,scope})
      const sdp=typeof answer==='string'?answer:answer.sdp
      if(typeof answer!=='string'){
        if(!answer.call)throw Error()
        s.id=answer.call
        if(s!==active)duration(s,'end').catch(()=>{})
      }
      if(s===active)await peer.setRemoteDescription({type:'answer',sdp})
    }catch(e){
      if(active===s)end(e.name==='NotAllowedError'?'Microphone permission denied. Check System Settings.':
        'Unable to start GPT Live. Check the microphone, connection and Live access.')
    }
  }
  consent.onchange=refresh
  start.onclick=connect
  $('[data-end]').onclick=()=>end()
  play.onclick=()=>playReply(active)
  mute.onclick=()=>{
    if(!active?.ready)return
    const track=active.stream.getAudioTracks()[0]
    track.enabled=!track.enabled
    mute.textContent=track.enabled?'Mute':'Unmute'
    state.textContent=track.enabled?'Live · Microphone on':'Live · Muted'
  }
  use.onclick=()=>{
    if(!active?.last)return
    const command=active.last
    end()
    review(command)
  }
  if($('[data-excerpt]'))$('[data-excerpt]').onclick=()=>{
    excerpt.value=outline(focused,{kind:'last'}).text.slice(0,350)
    excerpt.focus()
  }
  share.onclick=async()=>{
    try{await aiScope(focused)}catch(e){end(e.message);return}
    const s=active
    if(!s?.ready||s.pending||s.channel.readyState!=='open')return
    const content=excerpt.value.trim()
    if(!content||content.length>350){delivery.textContent='Enter 1 to 350 characters.';return}
    s.pending=crypto.randomUUID()
    share.disabled=true
    delivery.textContent='Waiting for receipt…'
    try{
      s.channel.send(JSON.stringify({type:'session.thinking.append',event_id:s.pending,delegation_id:null,content}))
    }catch{end('Disconnected while sharing. Delivery unconfirmed.');return}
    s.ackTimer=setTimeout(()=>{
      if(s===active&&s.pending)delivery.textContent='Delivery unconfirmed. Check the conversation before sharing again.'
    },8000)
  }
  function leave(){
    ++epoch
    if(active)end('Call ended. The microphone is off.')
    consent.checked=false
    refresh()
  }
  const hidden=()=>{if(document.hidden||document.documentElement.hidden)leave()}
  const lock=new MutationObserver(hidden)
  lock.observe(document.documentElement,{attributeFilter:['hidden']})
  window.addEventListener('pagehide',leave)
  document.addEventListener('visibilitychange',hidden)
  return {check,leave,dispose(){
    leave()
    lock.disconnect()
    window.removeEventListener('pagehide',leave)
    document.removeEventListener('visibilitychange',hidden)
  }}
}
