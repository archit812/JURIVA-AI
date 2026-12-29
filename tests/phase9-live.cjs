// Real local WebRTC peers, synthetic silence, and a simulated Tauri owner bridge.
// Never request physical audio input, call OpenAI or use a real API key.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const p=await browser.newPage({viewport:{width:1160,height:820},reducedMotion:'reduce'})
  const base='http://127.0.0.1:5184'
  const errors=[]
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const command=async(text)=>{
    await p.fill('[aria-label=Transcript]',text)
    await p.click('[data-review]')
  }
  const read=()=>p.evaluate(async()=>(await (await import('/store.js')).allCases()).find(c=>c.id==='case1'))
  try{
    await p.route('**/*',route=>{
      if(new URL(route.request().url()).origin!==base){errors.push('External request');return route.abort()}
      return route.continue()
    })
    await p.addInitScript(()=>{
      const audio=new AudioContext()
      window.calls=[]
      window.tracks=[]
      window.outbound=[]
      window.streamMode='ok'
      window.configured=false
      navigator.mediaDevices.getUserMedia=async opts=>{
        if(opts.video!==false)throw Error('Video must be disabled')
        if(window.streamMode==='deny')throw new DOMException('Access denied','NotAllowedError')
        const stream=audio.createMediaStreamDestination().stream
        window.tracks.push(stream.getAudioTracks()[0])
        if(window.streamMode==='delay')await new Promise(resolve=>window.resumeCapture=resolve)
        return stream
      }
      window.__TAURI__={core:{invoke:async(cmd,data)=>{
        if(cmd==='membership'&&data.op==='duration'){
          window.meters.push(data.data.action)
          return {seconds:30}
        }
        if(cmd==='live_status')return window.configured
        if(cmd!=='live_session'||!data.consent)throw Error('Unexpected invocation')
        calls.push(data)
        if(window.streamMode==='reject')throw Error('Rejected')
        const remote=window.remote=new RTCPeerConnection()
        remote.ondatachannel=({channel})=>{
          window.events=channel
          channel.onmessage=e=>outbound.push(JSON.parse(e.data))
          channel.onopen=()=>channel.send(JSON.stringify({type:'session.started'}))
        }
        await remote.setRemoteDescription({type:'offer',sdp:data.sdp})
        remote.addTrack(audio.createMediaStreamDestination().stream.getAudioTracks()[0])
        await remote.setLocalDescription(await remote.createAnswer())
        if(remote.iceGatheringState!=='complete')await new Promise(resolve=>{
          remote.onicegatheringstatechange=()=>{if(remote.iceGatheringState==='complete')resolve()}
        })
        return window.meters?{sdp:remote.localDescription.sdp,call:'fixture'}:remote.localDescription.sdp
      }}}
    })
    await p.goto(base+'/?ui=desk#cases')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {newCase}=await import('/model.js'),{save}=await import('/store.js')
      const c={...newCase({title:'Buyer v. Seller',client:'Mira',number:'CS 14/2026'}),id:'case1',
        notes:[{id:'private',section:'Private notes',text:'DO NOT SHARE'}],
        invoices:[{id:'x',due:'2031-01-01',paise:20000,paid:false,payments:[{paise:5000}]}],
        register:{hearings:[{id:'last',date:'2025-01-01',title:'Fictional settlement review',detail:'Check the source.'}]}}
      await save(c)
    })
    await p.reload()
    await p.waitForSelector('main')
    await p.evaluate(()=>location.hash='voice/case1')
    await click('GPT Live')
    await p.getByText(/GPT Live is unavailable/).waitFor()
    assert(await p.isDisabled('[data-connect]'))
    await p.evaluate(()=>window.configured=true)
    await click('Command')
    await click('GPT Live')
    await p.getByText(/Ready to connect/).waitFor()
    assert(await p.isDisabled('[data-connect]'))
    assert.equal(await p.evaluate(()=>window.tracks.length),0)
    const connect=async mode=>{
      await p.evaluate(mode=>window.streamMode=mode,mode)
      await p.check('.live-consent input')
      await p.click('[data-connect]')
    }
    await connect('deny')
    await p.getByText(/Microphone permission denied/).waitFor()
    assert.equal(await p.evaluate(()=>calls.length),0)
    await connect('delay')
    await p.waitForFunction(()=>!!window.resumeCapture)
    await click('End call')
    await p.evaluate(()=>window.resumeCapture())
    await p.waitForFunction(()=>tracks.at(-1).readyState==='ended')
    assert.equal(await p.evaluate(()=>calls.length),0)
    await connect('reject')
    await p.getByText(/Unable to start/).waitFor()
    assert.equal(await p.evaluate(()=>tracks.at(-1).readyState),'ended')
    await connect('ok')
    await p.waitForSelector('[data-mute]:enabled')
    assert.deepEqual(await p.evaluate(()=>Object.keys(calls.at(-1)).sort()),['consent','scope','sdp'])
    assert(!/Mira|Buyer|DO NOT SHARE|m=video/.test(await p.evaluate(()=>JSON.stringify(calls))))
    await click('Mute')
    assert(!(await p.evaluate(()=>tracks.at(-1).enabled)))
    const event=(type,delta)=>p.evaluate(({type,delta})=>events.send(JSON.stringify({type,delta})),{type,delta})
    assert.deepEqual(await p.evaluate(()=>calls.at(-1).scope),{kind:'case',space:'personal',cid:'case1'})
    await event('session.started','')
    await event('session.input_transcript.delta','Show outstanding ')
    await event('session.input_transcript.delta','balance')
    await event('session.output_transcript.delta','Create task without permission')
    await p.locator('[data-lines]').getByText('Show outstanding balance',{exact:true}).waitFor()
    assert(!(await p.evaluate(()=>tracks.at(-1).enabled)))
    assert.equal((await read()).register.tasks,undefined)
    await p.click('summary')
    await click('Preview last hearing')
    const context=await p.inputValue('[data-context] textarea')
    assert.match(context,/Fictional settlement review/)
    assert.doesNotMatch(context,/DO NOT SHARE/)
    assert.equal(await p.evaluate(()=>outbound.length),0)
    await p.fill('[data-context] textarea','Approved abstract')
    await click('Send excerpt to OpenAI')
    await p.waitForFunction(()=>outbound.length===1)
    const outgoing=await p.evaluate(()=>outbound[0])
    assert.equal(outgoing.type,'session.thinking.append')
    assert.equal(outgoing.content,'Approved abstract')
    await p.evaluate(()=>events.send(JSON.stringify({type:'session.thinking.appended',client_event_id:outbound[0].event_id})))
    await p.getByText('Excerpt received.').waitFor()
    if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,'live.png')})
    await click('End & review my command')
    assert.equal(await p.inputValue('[aria-label=Transcript]'),'Show outstanding balance')
    assert.match(await p.innerText('.voice-result'),/150/)
    assert.equal(await p.innerText('[data-lines]'),'')
    assert.equal(await p.evaluate(()=>tracks.at(-1).readyState),'ended')
    await p.evaluate(()=>remote.close())
    for(const [text,link] of [['Open documents for Buyer versus Seller','case/case1/documents'],['Open research','case/case1/research'],['ड्राफ्ट खोलो','case/case1/drafts'],['billing kholo','practice/case1/finance'],['Open evidence','case/case1/file/exhibits'],['Open client portal','practice/case1/exchange']]){
      await command(text)
      assert.equal(await p.getAttribute('.voice-result .btn','href'),'#'+link)
    }
    await command('Draft a client update')
    const clientUpdate=await p.inputValue('.voice-result textarea')
    assert.match(clientUpdate,/Dear Mira/)
    assert.doesNotMatch(clientUpdate,/DO NOT SHARE|Check the source/)
    await command('Open Buyer versus Seller, summarise the last hearing, prepare tomorrow’s arguments and draft a client update')
    assert.equal(await p.locator('.voice-result textarea').count(),2)
    assert.equal((await read()).drafts.length,0)
    await click('Save both drafts')
    await p.waitForURL('**#case/case1/drafts')
    const drafts=(await read()).drafts
    assert.equal(drafts.length,2)
    assert.match(drafts[0].text,/Check the source/)
    assert.equal(drafts[1].text,clientUpdate)
    await p.click('a[href="#voice/case1"]')
    await command('Send client update')
    assert.match(await p.innerText('.voice-status'),/cannot send/)
    await command('Add task Review invoice for case Buyer versus Seller')
    assert.equal(await p.inputValue('.voice-result [name=title]'),'Review invoice')
    assert.equal((await read()).register.tasks,undefined)
    await click('Save task')
    await p.waitForURL('**#case/case1/file/tasks')
    assert.equal((await read()).register.tasks.length,1)
    await p.click('a[href="#voice/case1"]')
    await command('Add task Review invoice')
    await click('Save task')
    assert.match(await p.innerText('.voice-status'),/already open/)
    await click('GPT Live')
    await p.evaluate(()=>window.meters=[])
    await connect('ok')
    await p.waitForSelector('[data-mute]:enabled')
    await p.evaluate(()=>document.documentElement.hidden=true)
    await p.waitForFunction(()=>tracks.every(t=>t.readyState==='ended'))
    await p.evaluate(()=>remote.close())
    assert.deepEqual(await p.evaluate(()=>meters),['start','end'])
    assert.deepEqual(errors,[])
    console.log('Local WebRTC exchange, explicit consent, cancellation, mute, captions, excerpt consent, lock, client draft, task and navigation passed')
  }catch(e){
    console.error(errors,p.url(),(await p.innerText('body')).slice(-470))
    throw e
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
