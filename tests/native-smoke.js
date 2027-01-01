(async()=>{
  // Compiled only with --features smoke-test. Use the separate fictional demo.
  if(window.top!==window||window.__jurivaTest)return
  window.__jurivaTest=true
  const invoke=window.__TAURI__.core.invoke
  const progress=stage=>invoke('check_result',{result:'progress: '+stage})
  const pause=()=>new Promise(resolve=>setTimeout(resolve,80))
  const see=async selector=>{
    for(let k=0;k<90;k++){const node=document.querySelector(selector); if(node)return node;await pause()}
    throw Error('Missing '+selector)
  }
  const checkBrand=async selector=>{
    const mark=await see(selector+' img.juriva-mark')
    await mark.decode()
    if(!mark.naturalWidth || !mark.src.endsWith('/brand/juriva-mark.svg'))throw Error('Missing Juriva logo')
  }
  try{
    // Exercise enrollment and a new sign-in in the isolated smoke-test app.
    // Use WebCrypto independently of the Rust authenticator implementation.
    await progress(location.pathname)
    const extra = sessionStorage.getItem('fixture-account')
    if (location.pathname.endsWith('/access/login.html')) {
      await checkBrand('.juriva-brand')
      if(extra==='deleted'){
        await see('#email')
        const state=await invoke('account',{action:'status',data:{}})
        if(!state.registered || state.token) throw Error('Account deletion scope failed')
        ;(await see('#email')).value='disposable@example.test'
        ;(await see('form .primary')).click()
        ;(await see('#password')).value='fictional only 123!'
        ;(await see('form .primary')).click()
        const confirm=await see('#restore')
        if(!confirm.required||confirm.checked)throw Error('Missing restoration consent')
        await invoke('check_result',{result:'pass'})
        return
      }
      if(extra==='new') (await see('[data-go=signup]')).click()
      const nextCode = sessionStorage.getItem('fixture-next')
      const submit = async () => (await see('form .primary')).click()
      ;(await see('#email')).value=extra?'disposable@example.test':'fixture@example.test'
      await submit()
      ;(await see('#password')).value='fictional only 123!'
      if (!nextCode) (await see('#confirm')).value='fictional only 123!'
      await submit()
      let code=nextCode
      if (!nextCode) {
        const saved=await see('#backupKey')
        if(saved.value.length!==43)throw Error('Missing backup key')
        document.querySelector('.confirm input').click()
        await submit()
        const secret=(await see('#manual')).value
        const img=await see('#qr')
        await img.decode()
        if(!img.naturalWidth) throw Error('QR image missing')
        const binary=Array.from(secret,c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('')
        const bytes=Uint8Array.from(binary.match(/.{8}/g),b=>parseInt(b,2))
        const key=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-1'},false,['sign'])
        const generate=async step=>{
          const counter=new DataView(new ArrayBuffer(8))
          counter.setUint32(4,step)
          const mac=new DataView(await crypto.subtle.sign('HMAC',key,counter.buffer))
          return String((mac.getUint32(mac.getUint8(19)&15)&0x7fffffff)%1000000).padStart(6,'0')
        }
        const step=Math.floor(Date.now()/30000)
        code=await generate(step)
        sessionStorage.setItem('fixture-next',await generate(step+1))
      } else {
        sessionStorage.removeItem('fixture-next')
      }
      const field=await see('#code')
      field.value=code
      field.dispatchEvent(new Event('input'))
      await submit()
      await new Promise(resolve=>setTimeout(resolve,4000))
      throw Error('Verification did not open workspace: '+document.querySelector('#validation')?.textContent)
    }
    if(extra==='new'){
      await see('.desk-side')
      const storage=await import('./store.js')
      const {vault,identity}=await import('./session.js')
      if(identity.email!=='disposable@example.test'||(await storage.allCases()).length ||
        (await vault('backup_status')).items.length)throw Error('Account isolation failed')
      const counts=(await vault('ai_activity')).months[0]
      if(counts.tokens||counts.reported||counts.live)throw Error('Usage leaked across accounts')
      const {sample}=await import('./model.js')
      const [record,files]=sample()
      record.title='Temporary account only'
      await storage.save(record,files)
      if((await invoke('mobile_device',{token:identity.token,data:{op:'list'}})).length)
        throw Error('Device list leaked across accounts')
      await vault('auto_backup')
      location.hash='tool/security'
      await see('[data-manage="check_local"]')
      ;(await see('[data-manage="delete"]')).click()
      ;(await see('dialog[open] [name=confirm]')).value=identity.email
      document.querySelector('dialog [name=password]').value='fictional only 123!'
      document.querySelector('dialog [name=code]').value=sessionStorage.getItem('fixture-next')
      sessionStorage.removeItem('fixture-next')
      sessionStorage.setItem('fixture-account','deleted')
      document.querySelector('dialog button[type=submit]').click()
      await new Promise(resolve=>setTimeout(resolve,8000))
      throw Error('Account deletion did not return to sign-in')
    }
    if(sessionStorage.getItem('fixture-next')){
      ;(await see('[data-action="sign-out"]')).click()
      return
    }
    if(!location.search.includes('demo=1')){
      await see('.desk-side')
      const storage=await import('./store.js')
      const {sample}=await import('./model.js')
      const {vault,identity}=await import('./session.js')
      const [record,files]=sample()
      record.register={people:[{id:'fictional',title:'Fictional client',role:'Client',email:'client@example.test',phone:'+1 202 555 0111'}]}
      record.practiceArea='civil'
      const reviewQuote='12 March — 60 rolls received.'
      const offset=(await files[0][1].text()).indexOf(reviewQuote)
      if(offset<0)throw Error('Specialist fixture source missing')
      record.specialistEntries=[{id:'entry1',area:'civil',title:'Plaint paragraph 3',stage:'Denied',date:'2028-02-29',
        currency:'',source:record.docs[0].id,page:1,detail:'Verify delivery',values:{allegation:'Short supply',response:'See register',evidence:'Receipt'}}]
      record.specialistReviews=[{area:'civil',issue:'proof',state:'Follow up',finding:'Verify signed register',
        clips:{left:{source:record.docs[0].id,offset,page:1,quote:reviewQuote}}}]
      await storage.save(record,files)
      const device=data=>invoke('mobile_device',{token:identity.token,data})
      const request={op:'create',label:'Fictional tablet',confirmed:true,cid:record.id}
      for(const data of [{...request,confirmed:false},{...request,cid:'missing'}]){
        if(await device(data).then(()=>true,()=>false))throw Error('Invalid pairing allowed')
      }
      const pair=await device(request)
      const devices=await device({op:'list'})
      if(devices.length!==1||devices[0].id!==pair.id||devices[0].key||devices[0].auth||
        !pair.key||!pair.invite||pair.auth||!(await device({op:'status',id:pair.id})).claimed)
        throw Error('Unexpected mobile device metadata')
      if(await device({op:'approve',id:pair.id,code:'654321'}).then(()=>true,()=>false))throw Error('Incorrect code accepted')
      await device({op:'approve',id:pair.id,code:'012345'})
      const mobile=data=>device({id:pair.id,cid:record.id,...data})
      if(await mobile({op:'content_key',cid:'other'}).then(()=>true,()=>false))throw Error('Wrong case allowed')
      const {seal}=await import('./exchange.js')
      const payload=await seal(await mobile({op:'content_key'}),'brief/'+pair.id+'/1',{version:1,title:record.title})
      if((await mobile({op:'publish',base:0,payload})).version!==1)throw Error('Mobile publish failed')
      if(await mobile({op:'publish',base:0,payload}).then(()=>true,()=>false))throw Error('Stale publish allowed')
      await progress('Native pairing, approval, key scope and update passed')
      await vault('auto_backup')
      location.hash='tool/security'
      ;(await see('[data-manage="check_local"]')).click()
      for(let k=0;k<50&&!document.querySelector('#transfer-status')?.textContent.startsWith('Verified');k++)await pause()
      if(!document.querySelector('#transfer-status').textContent.startsWith('Verified'))throw Error('Snapshot check failed')
      ;(await see('[data-manage="restore_local"]')).click()
      ;(await see('dialog[open] button[type=submit]')).click()
      for(let k=0;k<50&&document.querySelector('dialog[open]');k++)await pause()
      const restored=await storage.allCases()
      if(restored.length!==2)throw Error('Snapshot restore failed')
      const copy=restored.find(c=>c.id!==record.id)
      const attachment=await storage.getFile(copy.id,copy.docs[0].id)
      if(!attachment || await attachment.text()!==await files[0][1].text())throw Error('Restored attachment mismatch')
      if(copy.practiceArea!=='civil'||copy.specialistReviews[0].clips.left.source!==copy.docs[0].id)throw Error('Restored specialist links missing')
      const afterRestore=await device({op:'list'})
      if(afterRestore.length!==1||afterRestore[0].cid!==record.id)throw Error('Pairing copied during restore')
      if(!(await mobile({op:'revoke'})).revoked||(await device({op:'list'})).length)
        throw Error('Mobile revocation failed')
      await progress('Backups exclude paired devices and native revocation passed')
      location.hash='case/'+copy.id+'/specialist'
      ;(await see('.specialist nav button:nth-child(3)')).click()
      if((await see('.area-clip blockquote')).textContent!==reviewQuote)throw Error('Restored excerpt mismatch')
      ;(await see('.area-clip button')).click()
      if((await see('dialog[open] #source-copy mark')).textContent!==reviewQuote)throw Error('Restored excerpt does not open')
      document.querySelector('dialog[open] [data-action=close]').click()
      await pause()
      ;(await see('.plan summary')).click()
      if(!(await see('.plan-rows article')).textContent.includes('Short supply'))throw Error('Specialist register missing on restore')
      const editEntry=[...document.querySelectorAll('.plan-rows button')].find(b=>b.textContent==='Edit')
      editEntry.click()
      ;(await see('dialog[open] [name=v_response]')).value='Verified in copy'
      document.querySelector('dialog[open] [type=submit]').click()
      for(let k=0;k<90&&editEntry.isConnected;k++)await pause()
      if(editEntry.isConnected||!(await see('.plan-rows article')).textContent.includes('Verified in copy'))throw Error('Specialist register update failed')
      ;(await see('.specialist nav button:nth-child(3)')).click()
      const finding=await see('.specialist [name=finding]')
      finding.value='Checked restored copy'
      finding.dispatchEvent(new Event('input',{bubbles:true}))
      document.querySelector('.specialist [data-save]').click()
      for(let k=0;k<80&&finding.isConnected;k++)await pause()
      const checkReviews=await storage.allCases()
      if(checkReviews.find(x=>x.id===record.id).specialistEntries[0].values.response!=='See register')throw Error('Edited original register')
      if(checkReviews.find(x=>x.id===copy.id).specialistReviews[0].finding!=='Checked restored copy'||
        checkReviews.find(x=>x.id===record.id).specialistReviews[0].finding!=='Verify signed register')throw Error('Specialist copy isolation failed · '+document.querySelector('#status')?.textContent)
      await progress('Restored specialist review, source highlight and separate save passed')
      {
        const finish=async()=>{
          document.querySelector('dialog[open] [type=submit]').click()
          for(let i=0;i<90&&document.querySelector('dialog[open]');i++)await pause()
          if(document.querySelector('dialog[open]'))throw Error('Specialist save failed '+document.querySelector('dialog #error')?.textContent)
        }
        const fillForm=async values=>{
          const form=await see('dialog[open] form')
          for(const [k,v] of Object.entries(values)){
            const el=form.elements.namedItem(k)
            el.value=v
            el.dispatchEvent(new Event('input',{bubbles:true}))
          }
        }
        ;(await see('[data-preset]')).click()
        await fillForm({practiceArea:'media'})
        await finish()
        ;(await see('.plan summary')).click()
        ;(await see('.plan-actions .primary')).click()
        await fillForm({title:'Music licence',v_revenue:'110.05',v_deductions:'10',v_rate:'10',v_paid:'1'})
        if(!document.querySelector('.plan-preview').textContent.includes('INR 9.01'))throw Error('Royalty rounding error')
        document.querySelector('dialog [name=checked]').click()
        await finish()
        ;[...document.querySelectorAll('.plan-actions button')].find(b=>b.textContent==='Build schedule').click()
        await fillForm({start:'2032-02-28',basis:'Fictional agreement',lines:'1 Prepare royalty statement\n10 Review payment'})
        document.querySelector('dialog [name=confirmed]').click()
        await finish()
        const updated=(await storage.allCases()).find(x=>x.id===copy.id)
        if(!updated.register.tasks.some(task=>task.title==='Prepare royalty statement'&&task.date==='2032-02-29')||
          updated.specialistEntries.length!==2||updated.specialistEntries[1].values.rate!=='10')throw Error('Saved calculation or schedule missing')
        await progress('Mac royalty calculator and reviewed leap-day schedule passed')
      }
      const events=(await vault('backup_status')).events.map(v=>v.event)
      for(const label of ['Signed out','Signed in','Automatic backup verified','Backup restored as copies']){
        if(!events.includes(label))throw Error('Missing activity '+label)
      }
      location.hash='case/'+record.id+'/drafts'
      ;(await see('[data-action="drafts"]')).click()
      const draft=await see('dialog[open] textarea[name="text"]')
      draft.value='A fictional unsaved draft'
      draft.dispatchEvent(new Event('input',{bubbles:true}))
      for(let k=0;k<50&&!(await vault('working_list',{space:'personal'})).length;k++)await pause()
      document.querySelector('dialog').close()
      location.hash='tool/security'
      ;(await see('[data-manage="recover"]')).click()
      const recovered=await see('dialog[open] textarea[name="text"]')
      if(recovered.value!==draft.value)throw Error('Lost draft contents')
      document.querySelector('dialog [name="title"]').value='Draft test'
      document.querySelector('dialog button[type=submit]').click()
      for(let k=0;k<50&&document.querySelector('dialog[open]');k++)await pause()
      if((await vault('working_list',{space:'personal'})).length)throw Error('Stale draft')
      if(!(await storage.allCases()).some(c=>c.drafts?.[0]?.text==='A fictional unsaved draft'))throw Error('Draft was not saved')
      location.hash='case/'+record.id+'/drafts'
      ;(await see('#drafts [data-action="studio"]')).click()
      const rich=await see('.studio .ProseMirror')
      if(rich.textContent!=='A fictional unsaved draft')throw Error('Plain text import failed')
      const title=await see('.studio-heading input')
      title.value='Revised fictional draft'
      title.dispatchEvent(new Event('input',{bubbles:true}))
      const style=await see('[data-style="block"]')
      style.value='heading'
      style.dispatchEvent(new Event('change',{bubbles:true}))
      for(let k=0;k<70&&document.querySelector('#studio-status').textContent!=='Saved locally';k++)await pause()
      const updated=(await storage.allCases()).find(c=>c.id===record.id).drafts[0]
      if(updated.title!==title.value||updated.document?.content[0]?.type!=='heading'||updated.versions[0]?.title!=='Draft test')throw Error('Native rich draft persistence failed')
      if((await vault('working_list',{space:'personal'})).length)throw Error('Stale rich draft recovery slot')
      ;(await see('#studio-library')).click()
      ;(await see('#library-name')).value='Fictional local template'
      ;(await see('#library-kind')).value='template'
      ;(await see('#library-save')).click()
      await see('#library-delete')
      if((await storage.library()).items[0].text!==updated.text)throw Error('Native template save failed')
      ;(await see('#studio-export')).click()
      ;(await see('#export-word')).click()
      for(let k=0;k<60&&!document.querySelector('#export-status').textContent;k++)await pause()
      if(document.querySelector('#export-status').textContent!=='Word copy exported')throw Error('Native Word export failed')
      ;(await see('#studio-preview')).click()
      if(!(await see('#studio-pages h2')).textContent.includes('fictional unsaved draft'))throw Error('Native preview failed')
      ;(await see('#studio-exit')).click()
      for(let k=0;k<50&&document.querySelector('.studio');k++)await pause()
      for(const kind of ['contract','translate']){
        location.hash='case/'+record.id+'/'+kind
        ;(await see('#work-paste')).value='Fictional termination on 7 days notice.'
        ;(await see('#work-start')).click()
        if(kind==='contract'){
          ;(await see('#work-keep')).click()
        }else{
          const target=await see('[data-target="0"]')
          target.value='सात दिन'
          target.dispatchEvent(new Event('input',{bubbles:true}))
        }
        ;(await see('#work-save')).click()
        const notice=await see('#work-message')
        for(let k=0;k<90&&!notice.textContent;k++)await pause()
        if(!notice.textContent.includes('Progress saved'))throw Error('Review save failed '+notice.textContent)
      }
      const reviews=(await storage.allCases()).find(c=>c.id===record.id)
      if(reviews.contractReview?.decisions?.p0?.action!=='keep'||reviews.translationReview?.rows[0].target!=='सात दिन')throw Error('Review data missing from vault')
      await progress('Contract and manual translation saved in Mac vault')
      location.hash='case/'+record.id+'/prepare/passage'
      ;(await see('[data-prep="passage"]')).click()
      ;(await see('dialog[open] [name="title"]')).value='Delivery'
      document.querySelector('dialog [name="quote"]').value='Delivery register'
      document.querySelector('dialog button[type=submit]').click()
      await see('[data-check-passage]')
      ;(await see('.prep a[href$="/argument"]')).click()
      ;(await see('[data-prep="argument"]')).click()
      ;(await see('dialog[open] [name="title"]')).value='Receipt issue'
      document.querySelector('dialog [name="facts-0"]').checked=true
      document.querySelector('dialog [name="oral"]').value='Private submission'
      document.querySelector('.prep-assist summary').click()
      document.querySelector('[data-review]').click()
      ;(await see('[data-preview] button')).click()
      await see('[data-preview] p')
      document.querySelector('[data-preview] button').click()
      if(!document.querySelector('dialog [name="position"]').value.includes('Mock answer'))throw Error('AI prep draft not applied')
      document.querySelector('dialog [name="destination"]').value='challenge'
      document.querySelector('[data-review]').click()
      ;(await see('[data-preview] button')).click()
      await see('[data-preview] p')
      document.querySelector('[data-preview] button').click()
      if(!document.querySelector('dialog [name="weakness"]').value.includes('Private gap'))throw Error('Paired source check failed')
      document.querySelector('dialog [name="destination"]').value='simulate'
      document.querySelector('[data-review]').click()
      ;(await see('[data-preview] button')).click()
      await see('[data-preview] p')
      document.querySelector('[data-preview] button').click()
      if(!document.querySelector('dialog [name="counter"]').value.includes('Hypothetical objection'))throw Error('Rehearsal failed')
      document.querySelector('dialog button[type=submit]').click()
      await see('.prep-ref')
      const preparation=(await storage.allCases()).find(c=>c.id===record.id).preparation
      if(!preparation.some(a=>a.kind==='assessment'&&a.issueId===preparation[0].id&&a.detail.includes('Private gap')))throw Error('Linked assessment missing')
      if(preparation[0].facts[0]!==preparation[1].id||preparation[1].source!==record.docs[0].id)throw Error('Native preparation links lost')
      ;(await see('[data-prep="find-issues"]')).click()
      ;(await see('dialog [name="role0"]')).value='record'
      document.querySelector('[data-scan]').click()
      ;(await see('[data-generate]')).click()
      ;(await see('dialog [name="pick0"]')).checked=true
      document.querySelector('dialog [type=submit]').click()
      await see('.prep [data-prep="down"]')
      const saved=(await storage.allCases()).find(c=>c.id===record.id).preparation
      if(saved[0].title!=='Was delivery recorded?'||saved[0].facts[0]!==preparation[1].id||
         !saved[1].reply.includes('Proposed rebuttal'))throw Error('Generated issue or rehearsal missing')
      await progress('Pleading issue, existing passage reuse and opposing counsel simulation passed')
      ;(await see('.prep a[href$="/witness"]')).click()
      ;(await see('[data-prep="witness"]')).click()
      ;(await see('dialog[open] [name="title"]')).value='Witness Alpha'
      document.querySelector('dialog [name="notes"]').value='Private witness notes'
      document.querySelector('dialog [name="facts-0"]').checked=true
      document.querySelector('dialog [type=submit]').click()
      ;(await see('[data-prep="cross-add"]')).click()
      ;(await see('dialog [name="answer"]')).value='Private rehearsal answer'
      document.querySelector('[data-cross-ai]').click()
      ;(await see('.cross-preview button')).click()
      await see('.cross-preview div')
      document.querySelector('.cross-preview button').click()
      document.querySelector('dialog [name="outcome"]').value='yes'
      document.querySelector('dialog [type=submit]').click()
      await see('[data-prep="cross-edit"]')
      const witness=(await storage.allCases()).find(c=>c.id===record.id).preparation.find(r=>r.kind==='witness')
      if(witness.cross[0].yes!=='On which date?'||witness.cross[0].answer!=='Private rehearsal answer')throw Error('Witness plan missing')
      await progress('Native witness question, follow-ups and private rehearsal saved')
      location.hash='brief/'+record.id
      if((await see('.paper')).textContent.includes('Private submission'))throw Error('Private argument in brief')
      ;(await see('[data-action="mobile-brief"]')).click()
      const picks=await see('dialog[open] .brief-picks')
      if(picks.textContent.includes('Call the client')||picks.textContent.includes('Private submission'))throw Error('Private mobile brief option')
      picks.querySelector('input').click()
      document.querySelector('dialog[open] [type=submit]').click()
      const mobileKey=await see('dialog[open] [data-brief-key]')
      if(mobileKey.type!=='password'||mobileKey.value.length!==44)throw Error('Mobile export failed')
      document.querySelector('dialog[open] [type=submit]').click()
      await pause()
      if(mobileKey.value)throw Error('Mobile key left in dialog')
      await progress('Encrypted hearing copy saved and temporary key cleared')
      ;(await see('a[href^="#packet/"]')).click()
      ;(await see('.packet form input[name=oral]')).checked=false
      const issue=[...document.querySelectorAll('.packet label')].find(n=>n.textContent.includes('Receipt issue'))
      issue.querySelector('input').checked=true
      if(document.documentElement.hidden)await progress('Concealed session before preview')
      document.querySelector('.packet form button.primary').click()
      const preview=await see('.packet-ready').catch(error=>{
        throw Error(error.message+' · '+(document.querySelector('.packet [role=alert]')?.textContent||location.hash))
      })
      if(!preview.textContent.includes('Private submission')||preview.textContent.includes('Call the client')||preview.textContent.includes('Private gap'))throw Error('Selected argument preview failed')
      const at=Number(preview.querySelector('.packet-link b').textContent.split(' ')[1])
      if(!preview.children[at-1].textContent.includes('Delivery register'))throw Error('Missing paper target')
      const widths=[...preview.querySelectorAll('.packet-copy')].map(el=>el.scrollWidth-el.clientWidth)
      await progress('Paired issue, private assessment exclusion and record reference passed · maximum width difference '+Math.max(...widths)+' px')
      const hearingForm=document.querySelector('.packet form')
      hearingForm.elements.format.value='note'
      hearingForm.elements.oral.click()
      hearingForm.querySelector('[data-minutes="15"]').click()
      ;[...hearingForm.querySelectorAll('label')].find(n=>n.textContent.includes('Witness Alpha')).querySelector('input').checked=true
      hearingForm.querySelector('button.primary').click()
      const note=await see('.packet-ready')
      const textOfNote=[...note.querySelectorAll('.packet-copy h2,.packet-copy h3,.packet-copy p')].map(n=>n.textContent).join(' ').replace(/\s+/g,' ')
      for(const term of ['15-minute oral brief','On which date?','Hearing note ·']){
        if(!textOfNote.includes(term))throw Error('Missing '+term+' in fictional note · '+textOfNote)
      }
      if(/Private rehearsal answer|Private witness notes|Private gap/.test(textOfNote))throw Error('Witness privacy failed')
      await progress('Timed 15-minute hearing note and witness privacy passed')
      location.hash='diary'
      ;(await see('.diary-modes [data-mode="Month"]')).click()
      await see('[data-view="Month"] .days')
      document.querySelector('[data-action="reminders"]').click()
      ;(await see('dialog[open] [name="morning"]')).value='08:25'
      document.querySelector('dialog[open] button[type=submit]').click()
      await see('dialog:not([open])')
      if((await storage.reminderSettings()).timing?.morning!=='08:25')throw Error('Diary timing missing')
      if((await vault('list',{space:'diary-desk-demo'})).length)throw Error('Diary preferences leaked to demo')
      await progress('Month diary and account-scoped reminder settings passed')
      ;(await see('[data-practice="calculate"]')).click()
      const dueForm=(await see('dialog[open] .deadline-fields')).closest('form')
      const due=dueForm.elements
      due.caseId.value=record.id
      due.namedItem('title').value='Review order'
      due.start.value='2032-02-29'
      due.rule.value='124'
      due.rule.dispatchEvent(new Event('change',{bubbles:true}))
      if(due.reviewed.disabled||due.days.value!=='30')throw Error('Missing review rule')
      due.reviewed.checked=true
      dueForm.querySelector('[type=submit]').click()
      await see('dialog:not([open])')
      const reviewedDate=(await storage.allCases()).find(c=>c.id===record.id).register.tasks.find(t=>t.title==='Review order')
      if(!reviewedDate?.limitation?.alerts||reviewedDate.date!=='2032-03-30')throw Error('Deadline persistence failed')
      await progress('Reviewed leap-day limitation date and staged reminder preference saved')
      location.hash='moot'
      ;(await see('.moot [name=title]')).value='Fictional practice'
      document.querySelector('.moot [name=issues]').value='Fictional issue'
      document.querySelector('.moot [name=bench]').value='Excluded bench question'
      document.querySelector('#export-memorial').click()
      await pause()
      document.querySelector('#start-round').click()
      ;(await see('#finish')).click()
      await see('.moot-log')
      if((await storage.practiceFiles()).items[0].rounds.length!==1)throw Error('Native moot round missing')
      location.hash='case/'+record.id+'/file/exhibits'
      ;(await see('[data-entry="add"]')).click()
      ;(await see('dialog[open] [name="number"]')).value='P-1'
      document.querySelector('dialog [name="title"]').value='Delivery evidence'
      document.querySelector('dialog [name="source"]').value=record.docs[0].id
      document.querySelector('dialog [name="page"]').value='1'
      document.querySelector('dialog button[type=submit]').click()
      ;(await see('.source-link')).click()
      if(!(await see('#source-copy')).textContent.includes('Delivery register'))throw Error('Linked evidence not found')
      document.querySelector('dialog').close()
      const stored=await storage.allCases()
      if(stored.find(c=>c.id===record.id)?.register?.exhibits?.[0]?.number!=='P-1'||stored.some(c=>c.id!==record.id&&c.register?.exhibits?.length))throw Error('Case exhibit isolation failed')
      location.hash='brief/'+record.id
      ;(await see('[data-action=choose-bundle]')).click()
      ;(await see('dialog[open] [name=exhibits-0]')).checked=true
      document.querySelector('dialog button[type=submit]').click()
      await see('.paper section:last-child .copy')
      for(let k=0;k<60&&!document.querySelector('.paper')?.textContent.includes('P-1');k++)await pause()
      if(!document.querySelector('.paper')?.textContent.includes('P-1'))throw Error('Brief selection missing')
      ;(await see('[data-action=bundle]')).click()
      for(let k=0;k<110&&!document.querySelector('#status')?.textContent.includes('Indexed hearing PDF saved');k++)await pause()
      if(!document.querySelector('#status')?.textContent.includes('Indexed hearing PDF saved'))throw Error('PDF export failed: '+document.querySelector('#status')?.textContent)
      await progress('Hearing packet selection and PDF generation passed')
      location.hash='contacts'
      ;(await see('[data-practice=sender]')).click()
      ;(await see('dialog[open] [name=sender]')).value='lawyer@example.test'
      document.querySelector('dialog [name=apiKey]').value='re_local_fixture'
      document.querySelector('dialog button[type=submit]').click()
      for(let k=0;k<50&&document.querySelector('dialog[open]');k++)await pause()
      location.hash='case/'+record.id+'/file/hearings'
      ;(await see('[data-group=hearings][data-entry=add]')).click()
      ;(await see('dialog[open] [name=title]')).value='Fictional hearing outcome'
      document.querySelector('dialog [name=detail]').value='Internal note never sent'
      document.querySelector('dialog [name=next_date]').value='2032-03-08'
      document.querySelector('dialog [name=charge]').click()
      document.querySelector('dialog [name=fee]').value='2850.25'
      document.querySelector('dialog button[type=submit]').click()
      ;(await see('[data-practice=hearing-client]')).click()
      const outcome=(await storage.allCases()).find(c=>c.id===record.id)
      const hearing=outcome.register.hearings[0]
      const linked=outcome.invoices.filter(r=>r.hearingId===hearing.id)
      if(linked.length!==1||linked[0].paise!==285025||outcome.date!=='2032-03-08')throw Error('Hearing and fee were not saved together')
      const body=document.querySelector('dialog [name=message]').value
      if(!body.includes(hearing.title)||body.includes('Internal note')||body.includes('2850'))throw Error('Hearing draft scope failed')
      ;(await see('dialog[open] [name=message]')).value='Fictional hearing update for local verification.'
      ;(await see('button[data-mail=review]')).click()
      const confirmSend=await see('button[data-mail=send]')
      const query={cid:record.id,pid:'fictional'}
      if((await vault('mail_history',query)).length)throw Error('Sent without confirmation')
      confirmSend.click()
      for(let k=0;k<110&&!document.querySelector('#delivery')?.textContent.includes('Delivered to mail server');k++)await pause()
      const log=await vault('mail_history',query)
      if(log.length!==1||log[0].status!=='delivered')throw Error('Local delivery test failed: '+document.querySelector('.delivery-feedback')?.textContent)
      if(document.querySelector('dialog [name=ack]').value)throw Error('Provider delivery set a client acknowledgement')
      document.querySelector('dialog').close()
      document.querySelector('[data-practice=hearing-client]').click()
      await see('.delivery-item')
      if(document.querySelector('[data-mail=review]'))throw Error('Duplicate outcome send offered')
      document.querySelector('dialog').close()
      const repeat={...query,hearing:hearing.id,revision:outcome.revision,action:'send',confirmed:true,body:log[0].body,subject:log[0].subject,to:log[0].to,from:log[0].from}
      let blocked=false
      try{await invoke('hearing_mail',{token:identity.token,data:repeat})}catch(e){blocked=String(e).includes('cannot be retried')}
      if(!blocked)throw Error('Duplicate hearing mail was not blocked')
      await progress('hearing fee, draft scope and repeat delivery protection passed')
      await vault('connections',{op:'connect',service:'whatsapp',label:'Local fixture',phone:'123456789',accessToken:'fictional-whatsapp',confirmed:true})
      location.hash='client-reminders'
      const selectHearing=await see('.client-reminders [data-hearing]')
      selectHearing.value=record.id
      selectHearing.dispatchEvent(new Event('change'))
      const toClient=await see('.client-reminders [data-recipient]')
      toClient.value='fictional'
      toClient.dispatchEvent(new Event('change'))
      ;(await see('[data-review=whatsapp]')).click()
      const consent=await see('dialog[open] [name=consent]')
      consent.checked=true
      consent.form.elements.confirmed.checked=true
      consent.form.requestSubmit()
      await see('[data-result=whatsapp]')
      ;(await see('[data-review=email]')).click()
      const fallback=await see('dialog[open] [name=fallback]')
      fallback.checked=true
      fallback.form.elements.confirmed.checked=true
      fallback.form.requestSubmit()
      ;(await see('.client-reminders [data-refresh]')).click()
      for(let k=0;k<60&&!document.querySelector('[data-result=email]')?.textContent.includes('Delivered to mail server');k++)await pause()
      if(!document.querySelector('[data-result=email]')?.textContent.includes('Delivered to mail server'))throw Error('Fallback delivery failed')
      if((await vault('mail_history',query)).length!==1)throw Error('Reminder leaked into ordinary mail history')
      const senderId=(await vault('connections',{op:'list'})).whatsapp.id
      await vault('connections',{op:'disconnect',service:'whatsapp',connection:senderId,confirmed:true})
      await progress('Opted-in reminder refusal, reviewed fallback and receipt passed')
      await vault('mail_remove')
      location.hash='cause-list/2032-03-08'
      ;(await see('.cause-page [data-edit]')).click()
      const causeForm=(await see('.cause-edit a[href="#case/'+record.id+'"]')).closest('form')
      causeForm.elements.namedItem('title').value='Adjourned'
      causeForm.querySelector('[data-offset="7"]').click()
      causeForm.elements.next_itemNumber.value='14A'
      document.querySelector('[data-review]').click()
      await see('.cause-review')
      document.querySelector('[data-review]').click()
      await see('.cause-page [role=status]:not(:empty)')
      const relisted=(await storage.allCases()).find(c=>c.id===record.id)
      if(relisted.date!=='2032-03-15'||relisted.itemNumber!=='14A'||relisted.register.hearings[0].date!=='2032-03-08'||relisted.register.hearings[1].id!==hearing.id)throw Error('Cause list relisting failed')
      await progress('Daily cause list review, next item and outcome history saved')
      location.hash='court-updates'
      await see('.court-updates [data-follow]')
      if(window.__testDelhi){
        const feed=await import('./court-feed.js')
        const rooms=await feed.fetchBoard()
        if(!feed.freshBoard(rooms)||!rooms.rooms.size)throw Error('No current court board reading')
        await progress('Delhi board read · '+rooms.rooms.size+' rooms')
        const fixture={id:'public-check',court:'Delhi High Court',number:'TEST 99999999/2099',courtFeed:'delhi'}
        await feed.refreshLists(()=>[fixture],()=>{})
        const result=feed.snapshot(fixture)
        if(!result?.read||result.error||result.rows.length)throw Error(result?.error||'Public list check failed')
        await progress('Delhi published PDF extraction passed · '+result.read+' files')
        feed.clearSnapshot(fixture.id)
      }
      location.hash='practice/'+record.id+'/finance'
      ;(await see('[data-work=collect]')).click()
      ;(await see('dialog[open] [name=amount]')).value='850.25'
      document.querySelector('dialog [name=reference]').value='QA-bank'
      document.querySelector('dialog button[type=submit]').click()
      await see('[data-work=remind]')
      for(let k=0;k<50&&document.querySelector('dialog[open]');k++)await pause()
      const partial=(await storage.allCases()).find(c=>c.id===record.id)
      if(partial.invoices.find(r=>r.hearingId===hearing.id)?.payments?.[0]?.paise!==85025)throw Error('Partial payment missing')
      location.hash='practice/'+record.id+'/exchange'
      ;(await see('[data-work=create]')).click()
      ;(await see('dialog[open] [name=message]')).value='Isolated approval request'
      document.querySelector('dialog button[type=submit]').click()
      ;(await see('[data-work=export]')).click()
      for(let k=0;k<50&&!document.querySelector('#status')?.textContent.includes('Client page saved');k++)await pause()
      if(!document.querySelector('#status')?.textContent.includes('Client page saved'))throw Error('Encrypted portal export failed')
      await progress('Encrypted portal export and partial receipt passed')
      ;(await see('[data-work=docs-create]')).click()
      const requestForm=(await see('dialog[open] [name=pid]')).form
      requestForm.elements.pid.value='fictional'
      requestForm.elements.due.value='2090-06-12'
      requestForm.elements.message.value='Bring a legible copy'
      requestForm.querySelector('.request-line input').value='Example letter'
      requestForm.elements.mode.value='both'
      // Simulate a separate user turn after the practice action opens its modal.
      await pause()
      requestForm.requestSubmit()
      for(let k=0;k<55&&!document.querySelector('[data-work=docs-paper]');k++)await pause()
      if(!document.querySelector('[data-work=docs-paper]'))throw Error('Checklist creation failed '+JSON.stringify({status:document.querySelector('#status')?.textContent,error:document.querySelector('dialog #error')?.textContent,invalid:[...requestForm.querySelectorAll(':invalid')].map(x=>x.name),client:requestForm.elements.pid.value,mode:requestForm.elements.mode.value,saved:(await storage.allCases()).find(c=>c.id===record.id)?.documentRequests?.length}))
      document.querySelector('[data-work=docs-paper]').click()
      const receiptForm=(await see('dialog[open] [name=reference]')).form
      receiptForm.elements.reference.value='Vault A'
      receiptForm.elements.confirmed.checked=true
      await pause()
      receiptForm.requestSubmit()
      for(let k=0;k<65&&document.querySelector('[data-work=docs-paper]');k++)await pause()
      const checklist=(await storage.allCases()).find(c=>c.id===record.id).documentRequests[0]
      if(checklist.items[0].paper?.by!==identity.email||checklist.items[0].digital)throw Error('Paper receipt was not independent')
      const exchange=await import('./exchange.js')
      const sealedReply=await exchange.seal(checklist.key,'documents/'+checklist.id,{id:crypto.randomUUID(),note:'Reviewed copy',
        uploads:[{id:checklist.items[0].id,file:{name:'sample.txt',data:btoa('Fictional upload')}}]})
      ;(await see('[data-work=docs-import]')).click()
      const responseField=await see('dialog[open] input[type=file]')
      const transfer=new DataTransfer()
      transfer.items.add(new File([sealedReply],'response.txt',{type:'text/plain'}))
      responseField.files=transfer.files
      responseField.dispatchEvent(new Event('change'))
      await see('dialog[open] [name=pages0]')
      responseField.form.elements.confirmed.checked=true
      responseField.form.requestSubmit()
      for(let k=0;k<65&&document.querySelector('[data-work=docs-import]');k++)await pause()
      const receiptItem=(await storage.allCases()).find(c=>c.id===record.id).documentRequests[0].items[0]
      if(!receiptItem.paper||!receiptItem.digital||await (await storage.getFile(record.id,receiptItem.digital.doc)).text()!=='Fictional upload')throw Error('Checklist import failed')
      let portalBlocked=false
      try{await invoke('document_portal',{token:identity.token,data:{op:'status'}})}
      catch(e){portalBlocked=String(e).includes('Online portal unavailable')}
      if(!portalBlocked)throw Error('Smoke account must not have access to a live portal')
      await progress('Checklist, owner-only original, encrypted upload and portal isolation passed')
      location.hash='voice/'+record.id
      if(!navigator.mediaDevices?.getUserMedia||!await invoke('live_status'))throw Error('Live unavailable in Mac test build')
      // Generate an actual WebKit offer without capturing any microphone input.
      const livePeer=new RTCPeerConnection()
      try{
        livePeer.addTransceiver('audio',{direction:'sendrecv'})
        livePeer.createDataChannel('oai-events')
        const {sdp}=await livePeer.createOffer()
        let rejected=false
        try{await invoke('live_session',{scope:{kind:'general'},sdp,consent:false})}catch{rejected=true}
        if(!rejected)throw Error('Live consent was not enforced')
        const answer=await invoke('live_session',{scope:{kind:'general'},sdp,consent:true})
        if(answer!==sdp)throw Error('Unexpected Live test service response')
      }finally{livePeer.close()}
      await progress('WebKit Live offer and private socket negotiation passed')
      const transcript=await see('.voice-page [aria-label=Transcript]')
      await see('[data-listen]')
      // Verify the real native bridge without requesting microphone access.
      let noCapture=false
      try{await invoke('voice_capture',{id:crypto.randomUUID(),op:'poll',language:'en-IN'})}
      catch(error){noCapture=String(error).includes('Speech session unavailable')}
      if(!noCapture)throw Error('Unexpected microphone session')
      transcript.value='Prepare a printable brief for this case'
      document.querySelector('[data-review]').click()
      const reviewed=await see('.voice-result textarea')
      if(!reviewed.value.includes(record.title))throw Error('Wrong voice target')
      reviewed.value+='\\nReviewed voice fixture'
      document.querySelector('.voice-result button.primary').click()
      await see('#drafts [data-resource]')
      const savedVoice=(await storage.allCases()).find(x=>x.id===record.id)
      if(!savedVoice.drafts[0].text.includes('Reviewed voice fixture'))throw Error('Missing reviewed voice draft')
      await progress('Reviewed voice draft and idle microphone bridge passed')
      {
      location.hash='voice/'+record.id
      ;(await see('[data-mode=meeting]')).click()
      const consent=await see('[data-consent]')
      if(!document.querySelector('[data-listen]').disabled)throw Error('Meeting without consent')
      consent.click()
      document.querySelector('[aria-label=Transcript]').value='We agreed to meet in June. Please collect the exhibits.'
      document.querySelector('[data-review]').click()
      ;(await see('.meeting-items input')).click()
      document.querySelector('.voice-result .primary').click()
      await see('a[href="#firm/'+record.id+'"]')
      for(let k=0;k<60&&!location.hash.endsWith('/file/tasks');k++)await pause()
      const minutes=(await storage.allCases()).find(c=>c.id===record.id)
      if(!minutes.notes[0].text.includes('June')||!minutes.register.tasks.some(x=>x.title==='Please collect the exhibits.'))throw Error('Meeting was not saved with selected task')
      location.hash='firm/'+record.id
      const create=await see('form[data-op=create]')
      create.closest('details').open=true
      create.elements.firm.value='Fictional firm'
      create.elements.namedItem('name').value='Fictional folder'
      create.elements.confirmed.checked=true
      create.requestSubmit()
      const publish=await see('form[data-op=publish]')
      publish.closest('details').open=true
      publish.querySelector('[data-source]').value=savedVoice.drafts[0].id
      publish.querySelector('[data-source]').dispatchEvent(new Event('change'))
      if(!publish.elements.title.value||!publish.elements.text.value.includes('Reviewed voice fixture'))throw Error('Shared draft preview mismatch')
      publish.elements.confirmed.checked=true
      publish.requestSubmit()
      const edit=await see('form[data-op=edit]')
      edit.closest('details').open=true
      edit.elements.text.value='A new shared revision'
      edit.requestSubmit()
      await see('.firm-body pre')
      if(!(await storage.allCases()).find(c=>c.id===record.id).drafts[0].text.includes('Reviewed voice fixture'))throw Error('Shared edit altered private copy')
      const folders=await vault('firm',{op:'list'})
      if(folders.length!==1)throw Error('Unexpected shared folder count')
      const shared=await vault('firm',{op:'read',fid:folders[0].fid})
      if(shared.documents[0].text!=='A new shared revision'||shared.audit.length!==3)throw Error('Missing shared edit or audit')
      let blocked=false
      try{await vault('trash_case',{cid:record.id,space:'personal',confirmed:true,revision:minutes.revision})}catch(e){blocked=e.message.includes('shared folders')}
      if(!blocked)throw Error('Expected active folder protection')
      const close=await see('form[data-op=close]')
      close.closest('details').open=true
      close.elements.namedItem('name').value='Fictional folder'
      close.elements.confirmed.checked=true
      close.requestSubmit()
      await see('form[data-op=create]')
      if((await vault('firm',{op:'list'})).length)throw Error('Folder close failed')
      location.hash='connections/'+record.id
      await see('form[data-op=word]')
      const select=document.querySelector('[data-service]')
      select.value='gmail'
      select.dispatchEvent(new Event('change'))
      const connect=await see('form[data-op=connect]')
      connect.elements.label.value='Fixture'
      connect.elements.accessToken.value='fictional-only-credential'
      connect.elements.confirmed.checked=true
      connect.requestSubmit()
      await see('form[data-op=draft]')
      const links=await vault('connections',{op:'list'})
      if(!links.gmail||JSON.stringify(links).includes('fictional-only-credential'))throw Error('Connector credential exposure')
      const revoke=await see('form[data-op=disconnect]')
      revoke.closest('details').open=true
      revoke.elements.confirmed.checked=true
      revoke.requestSubmit()
      await see('form[data-op=connect]')
      if((await vault('connections',{op:'list'})).gmail)throw Error('Connection removal failed')
      await progress('Reviewed meeting, shared revision, audit, deletion guard and connector removal passed')
      location.hash='calendar-sync/outlookCalendar'
      ;(await see('.calendar-sync a[href="#connections//outlookCalendar"]')).click()
      const outlookForm=await see('form[data-op=connect]')
      if(document.querySelector('[data-service]').value!=='outlookCalendar')throw Error('Wrong calendar service')
      outlookForm.elements.label.value='Offline calendar'
      outlookForm.elements.accessToken.value='fictional-calendar-token'
      outlookForm.elements.confirmed.checked=true
      outlookForm.requestSubmit()
      await see('form[data-op=identity]')
      const calendarAccount=(await vault('connections',{op:'list'})).outlookCalendar
      if(!calendarAccount||JSON.stringify(calendarAccount).includes('fictional-calendar-token'))throw Error('Calendar setup failed')
      location.hash='calendar-sync/outlookCalendar'
      await see('.calendar-sync [data-account] strong')
      const calendarLink={service:'outlookCalendar',connection:calendarAccount.id}
      const localCalendar=await vault('connections',{op:'diary_links',...calendarLink})
      if(localCalendar.verified||localCalendar.rows.length||!document.querySelector('.calendar-sync [data-list]').hidden)throw Error('Unverified calendar was enabled')
      await vault('connections',{op:'disconnect',...calendarLink,confirmed:true})
      await progress('Offline calendar setup, identity gate and disconnection passed')
      }
      location.hash='case/'+record.id
      ;(await see('[data-action=archive]')).click()
      ;(await see('[data-practice=offline-copy]')).click()
      await see('dialog[open] [name=password]')
      document.querySelector('dialog').close()
      ;(await see('.archived-notice [data-action=delete-case]')).click()
      ;(await see('dialog[open] button[type=submit]')).click()
      ;(await see('[data-recover]'))
      if((await storage.allCases()).some(c=>c.id===record.id)||await storage.getFile(record.id,record.docs[0].id))throw Error('Deleted case was still accessible')
      if((await vault('mail_history',query)).length)throw Error('Deleted case mail visible')
      document.querySelector('[data-recover]').click()
      await see('.archived-notice')
      if(!(await storage.getFile(record.id,record.docs[0].id))||(await vault('mail_history',query)).length!==1)throw Error('Case recovery incomplete')
      ;(await see('[data-action=archive]')).click()
      await see('[data-action=edit]')
      location.hash='assistant'
      ;(await see('.general-chat [data-thread=new]')).click()
      ;(await see('dialog[open] [name=title]')).value='Separate test thread'
      document.querySelector('dialog button[type=submit]').click()
      await see('#conversation option:nth-child(2)')
      const generalInput=await see('#question')
      generalInput.value='Hi'
      generalInput.form.requestSubmit()
      await see('.general-chat .turn')
      const general=await storage.generalChat()
      if(general.chat[0].answer!=='Mock answer'||general.threads[0].id!==general.chat[0].thread)throw Error('General chat persistence failed')
      if((await storage.allCases()).some(c=>c.id===general.id))throw Error('General chat leaked into cases')
      {
        // Exercise the original-layout path in WKWebView with a real vault attachment.
        const {wordFile,saveWordFile}=await import('./studio-export.js')
        const {describe}=await import('./model.js')
        const {wordSource,revisedWord}=await import('./contract-word.js')
        const root=document.createElement('div')
        root.innerHTML='<p>Notice of <strong>10</strong> days.</p>'
        const data=wordFile(root,{margin:'normal',spacing:1.15,header:'Fictional header',footer:'',numbers:true})
        const file=new File([data],'Terms.docx',{type:data.type}),doc=describe(file)
        const read=async()=>(await storage.allCases()).find(item=>item.id===record.id)
        const source=await read()
        await storage.save({...source,docs:[...source.docs,doc]},[[doc.id,file]])
        const attached=await read()
        const work={...await wordSource(attached,doc.id),book:'Services',side:0,days:30,
          decisions:{p0:{action:'change',value:'Notice of 30 days.'}},reviewer:'Test reviewer'}
        const copy=await revisedWord(attached,work,true)
        if(!await saveWordFile(copy,'Fictional terms',true))throw Error('Mac Word redline export failed')
        await storage.save({...attached,docs:source.docs},[],[doc.id])
        await progress('Word attachment revised in the Mac vault and exported')
      }
      location.replace('?demo=1&ui=desk#cases')
      return
    }
    await see('.folio-card')
    const zoom=async (key,modifier,percent)=>{
      const event=new KeyboardEvent('keydown',{key,[modifier]:true,cancelable:true,bubbles:true})
      document.querySelector('#search').dispatchEvent(event)
      if(!event.defaultPrevented)throw Error('Shortcut was not handled')
      for(let i=0;i<30;i++){
        if(document.querySelector('#zoom-status')?.textContent==='Zoom '+percent+'%')return
        await pause()
      }
      throw Error('Zoom did not reach '+percent)
    }
    await checkBrand('.desk-brand')
    await zoom('0','metaKey',100)
    const baseline=innerWidth
    await zoom('-','metaKey',90)
    await zoom('-','ctrlKey',80)
    await zoom('-','metaKey',70)
    await pause()
    if(innerWidth<=baseline)throw Error('Webview did not zoom out')
    await zoom('+','metaKey',80)
    await zoom('=','ctrlKey',90)
    await zoom('0','ctrlKey',100)
    for(const percent of [110,125,150,175,200])await zoom('+','metaKey',percent)
    await zoom('0','metaKey',100)
    for(const percent of [90,80,70,60,50])await zoom('-','ctrlKey',percent)
    await zoom('0','ctrlKey',100)
    await pause()
    if(Math.abs(innerWidth-baseline)>1)throw Error('Webview did not reset')
    const status=await invoke('chat_status')
    if(typeof status.enabled!=='boolean')throw Error('Chat status failed')
    const {getFile,allCases}=await import('./store.js')
    const demo=(await allCases()).find(c=>c.id==='demo-0')
    const file=await getFile(demo.id,demo.docs[0].id)
    if(!(await file.text()).includes('Delivery register'))throw Error('Document check failed')
    if(status.model!=='openai/gpt-6.3-astra'||!status.enabled)throw Error('Missing test backend')
    if(status.mac){
      await progress('Preparing native PDF and scan fixtures')
      const pdf=new Uint8Array(await invoke('sample_pdf'))
      const pages=await invoke('read_pdf',pdf)
      const extract=await invoke('case_pages',pdf,{headers:{'x-format':'pdf'}})
      if(extract[0]!==pages[0])throw Error('Case reader mismatch')
      const pageImage=await invoke('page_image',pdf,{headers:{'x-page':'1'}})
      if(!pageImage.startsWith('iVBOR'))throw Error('Missing page preview')
      if(!pages[0]?.includes('14 March')) throw Error('Native PDF IPC failed')
    }
    location.hash='case/demo-0/agent'
    await see('#provider')
    await see('[data-row]')
    if(document.querySelector('#generate').disabled||document.querySelector('#connect'))throw Error('Expected managed AI')
    const records=[{id:1,label:'Fictional note',kind:'Key facts'}]
    const plan=await invoke('agent_step',{scope:{kind:'case',space:'desk-demo',cid:'demo-0'},stage:'plan',task:'Summarise',records:JSON.stringify(records)})
    if(plan.ids[0]!==1)throw Error('Agent did not receive the plan')
    const draft=await invoke('agent_step',{scope:{kind:'case',space:'desk-demo',cid:'demo-0'},stage:'write',task:'Summarise',records:JSON.stringify({skill:plan.skill,sources:[{...records[0],text:'Test'}]})})
    if(draft.title!=='Mock draft')throw Error('No draft')
    document.querySelector('#pick').click()
    document.querySelector('[data-skill="0"]').click()
    document.querySelector('#local').click()
    const proposed=(await see('#doc-body')).value
    if(!proposed.includes('supplier seeks payment')||proposed.includes('Call the client'))throw Error('Invalid proposal')
    document.querySelector('#save').click()
    await see('#drafts [data-action="export-pdf"]')
    await progress('opening research')
    location.hash='tool/research'
    await see('.reading')
    ;(await see('.research-body a[href$="/courts"]')).click()
    await see('.law-library [data-index="0"]')
    ;(await see('#law-form [name=q]')).value='2017 INSC 801'
    ;(await see('#law-form .primary')).click()
    await see('[data-key$="2017_10_569_999_EN.pdf"]')
    if(!document.querySelector('#law-open'))throw Error('Missing court reader')
    if(window.__testCourtPdf){
      document.querySelector('#law-form [type=reset]').click()
      document.querySelector('#coverage').click()
      const compare=await see('#law-coverage button')
      compare.click()
      for(let k=0;k<600&&compare.disabled;k++)await pause()
      const status=document.querySelector('#law-coverage [role=status]').textContent
      if(!status.startsWith('Checked '))throw Error('Archive check: '+status)
      await progress('court index update check passed')
      document.querySelector('#coverage').click()
      const region=document.querySelector('#law-form [name=court]')
      region.value='Sikkim'
      region.dispatchEvent(new Event('change',{bubbles:true}))
      document.querySelector('#archive-controls input').value='2023'
      document.querySelector('#archive-load').click()
      for(let k=0;k<700&&document.querySelector('#archive-load').disabled;k++)await pause()
      await progress('archive: '+document.querySelector('#archive-controls small').textContent)
      await see('[data-key^="year=2023/court=11_24/"]')
      await progress('historical court archive indexed')
      document.querySelector('#archive-stop').click()
      document.querySelector('#law-form [type=reset]').click()
      document.querySelectorAll('.law-modes button')[6].click()
      const refresh=await see('#law-panel .law-filters button')
      refresh.click()
      for(let k=0;k<600&&refresh.disabled;k++)await pause()
      if(!document.querySelector('#law-panel .law-books button'))throw Error('SEBI update unavailable: '+document.querySelector('#law-panel [role=status]').textContent)
      const provider=document.querySelector('#law-panel select')
      provider.value='nclat'
      provider.dispatchEvent(new Event('change'))
      refresh.click()
      for(let k=0;k<600&&refresh.disabled;k++)await pause()
      if(!document.querySelector('#law-panel .law-books button'))throw Error('Tribunal listing failed: '+document.querySelector('#law-panel [role=status]').textContent)
      await progress('SEBI notices and NCLAT orders loaded')
      document.querySelectorAll('.law-modes button')[0].click()
      const search=document.querySelector('#law-form [name=q]')
      search.value='DLHC010991802024'
      document.querySelector('#law-form .primary').click()
      await see('[data-key$="DLHC010991802024_1_2024-12-30.pdf"]')
      const target=await see('#law-case')
      target.selectedIndex=1
      target.dispatchEvent(new Event('change'))
      const batch=await see('#batch button')
      batch.click()
      for(let k=0;k<600&&batch.textContent==='Stop indexing';k++)await pause()
      const summary=document.querySelector('#batch small').textContent
      if(!summary.startsWith('1 of 1 available'))throw Error('Full text indexing: '+summary)
      await progress('indexed public full text')
      await progress('loading public PDF')
      document.querySelector('#law-open').click()
      const img=await see('.law-pdf img')
      for(let k=0;k<300&&img.hidden&&/^(Loading|Opening)/.test(document.querySelector('.law-pdf p')?.textContent);k++)await pause()
      if(img.hidden)throw Error('Court PDF failed: '+document.querySelector('.law-pdf p')?.textContent)
      await progress('decoding page')
      await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('PDF image timeout')),6000))])
      if(!img.naturalWidth)throw Error('No rendered court page')
      const text=(await see('.law-pdf .source-page')).textContent
      if(!text||text.startsWith('No extractable'))throw Error('Missing judgment text')
      const quote=await see('.law-pdf textarea')
      quote.value='intentionally absent quote xyz'
      const keep=await see('#keep-quote')
      keep.click()
      const result=await see('#check-status')
      if(!result.textContent.startsWith('Unresolved'))throw Error(result.textContent||'Mismatch accepted')
      quote.value=text.slice(0,80)
      keep.click()
      for(let k=0;k<60&&!result.textContent.startsWith('Saved to');k++)await pause()
      if(!result.textContent.startsWith('Saved to'))throw Error('Passage save failed '+result.textContent)
      document.querySelector('#law-close').click()
      await progress('checked public PDF and saved quote')
      document.querySelectorAll('.law-modes button')[3].click()
      ;(await see('.text-query input')).value=quote.value
      document.querySelector('.text-query button').click()
      await see('.passage-hits button')
      try{
        const scores=await invoke('research_distances',{items:['a court decision','a court decision','a field of flowers']})
        if(scores.length!==2||!(scores[0]<scores[1]))throw Error('Invalid semantic comparison')
        await progress('local semantic comparison passed')
      }catch(e){
        if(!String(e).includes('unavailable on this Mac'))throw e
        await progress('semantic model unavailable')
      }
      await progress('checking government PDF')
      const table=new Uint8Array(await invoke('research_pdf',{key:'act:BSAmap'}))
      const pages=await invoke('read_pdf',table)
      if(!pages[8]?.trim())throw Error('Missing comparison text')
      await progress('read government PDF')
      const order=new Uint8Array(await invoke('research_pdf',{key:'material:ncl1'}))
      const tribunal=await invoke('read_pdf',order)
      if(!/UCO\s+Bank/i.test(tribunal[0]))throw Error('Missing tribunal order text')
      const report=new Uint8Array(await invoke('research_pdf',{key:'report:LCI2-2022080577-1'}))
      if(String.fromCharCode(...report.slice(0,5))!=='%PDF-')throw Error('Report download failed')
      await progress('read tribunal order and downloaded Law Commission report')
      const large=new Uint8Array(await invoke('research_pdf',{key:'year=2017/english/2017_10_569_999_EN.pdf'}))
      const longText=await invoke('read_pdf',large,{headers:{'x-research':'1'}})
      if(longText.length<=250||!longText[250].trim())throw Error('Long text extraction failed')
      await progress('read '+longText.length+' judgment pages')
      const ref=await invoke('research_web',{index:4})
      if(!ref||new URL(ref.url).hostname!=='lawcommissionofindia.nic.in'||!ref.text.trim())throw Error('Web research capture failed')
      await progress('isolated public website capture passed')
    }
    location.hash='case/demo-1/chat'
    await see('#question')
    const count=document.querySelectorAll('.turn').length
    const input=document.querySelector('#question')
    input.value='Hi'
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))
    if(document.querySelector('dialog[open]')||!document.querySelector('.chat-pending'))throw Error('Chat not sent inline')
    await see('.turn:nth-child('+(count+1)+')')
    if(document.querySelector('.turn:last-child .copy').textContent!=='Mock answer')throw Error('Chat response missing')
    document.querySelector('[data-mode=local]').click()
    document.querySelector('[data-action=ask]').click()
    await see('.turn:nth-child('+(count+2)+')')
    if(document.documentElement.hidden){
      await progress('Concealed session before workspace search')
      await see('html:not([hidden])')
    }
    await progress('workspace search')
    // Use the native webview and its account-scoped store, including demo separation.
    document.dispatchEvent(new KeyboardEvent('keydown',{metaKey:true,key:'k',bubbles:true}))
    const finder=await see('#workspace-query')
    finder.value='Delivery register'
    finder.dispatchEvent(new Event('input',{bubbles:true}))
    ;(await see('[data-group=Documents]')).click()
    const choice=await see('#workspace-results [role=option]')
    if(document.querySelectorAll('#workspace-results [role=option]').length!==1 ||
      !choice.textContent.includes('Sharma v. Kapoor'))throw Error('Unexpected demo search results')
    finder.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
    const resource=await see('#docs [data-resource]')
    await progress('document target '+resource.tabIndex+' active '+document.activeElement?.tagName)
    // A background Mac webview can retain the active element without matching :focus.
    for(let k=0;k<90 && document.activeElement!==resource;k++)await pause()
    if(document.activeElement!==resource)throw Error('Expected document focus, got '+document.activeElement?.tagName+'#'+document.activeElement?.id)
    if(!document.querySelector('.selected-case')?.textContent.includes('Sharma v. Kapoor'))throw Error('Case context missing')
    if(innerWidth>990){
      const toggle=await see('#collapse')
      if(toggle.getAttribute('aria-expanded')==='true')toggle.click()
      const link=await see('.compact-case')
      if(!link.offsetWidth || !link.textContent.includes('Sharma v. Kapoor'))throw Error('Collapsed case context missing')
      toggle.click()
    }
    if(status.mac){
      await progress('Preparing native PDF and scan fixtures')
      const pdf=new Uint8Array(await invoke('sample_pdf'))
      const png=await invoke('page_image',pdf,{headers:{'x-page':'1'}})
      const files=new DataTransfer()
      files.items.add(new File([pdf],'Pleading.pdf',{type:'application/pdf'}))
      files.items.add(new File([Uint8Array.from(atob(png),ch=>ch.charCodeAt(0))],'Scan.png',{type:'image/png'}))
      const input=await see('#file')
      input.files=files.files
      input.dispatchEvent(new Event('change'))
      await see('#docs .entry:nth-child(3)')
      await progress('Imported PDF and scan fixtures')
      const {mountPacket}=await import('./court-packet.js')
      const folder=(await allCases()).find(c=>c.id===demo.id)
      const exhibitPages=folder.docs.filter(d=>/\.(pdf|png)$/i.test(d.name)).map((d,i)=>({
        id:'ex-'+i,number:'T-'+i,title:d.name,source:d.id,page:'1',bundle:true
      }))
      const packet=document.createElement('div')
      packet.className='packet'
      document.body.append(packet)
      mountPacket(packet,{...folder,register:{exhibits:exhibitPages}})
      if(document.documentElement.hidden)await progress('Concealed session before preview')
      packet.querySelector('form button.primary').click()
      await see('.packet-ready')
      const images=packet.querySelectorAll('.packet-ready img')
      if(images.length!==2||![...images].every(img=>img.naturalWidth>0))throw Error('PDF and scan exhibit previews failed')
      packet.remove()
      await progress('numbered PDF and image exhibits passed')
      ;(await see('[data-action=document-review]')).click()
      for(const field of document.querySelectorAll('.review-files input'))field.click()
      ;(await see('#review-dates')).click()
      await see('#review-results article')
      const hits=[...document.querySelectorAll('#review-results article')]
      for(const name of ['Pleading.pdf','Scan.png','Delivery register.txt']){
        if(!hits.some(el=>el.textContent.includes(name)&&el.textContent.includes('14 March')))throw Error('Missing dated passage in '+name)
      }
      hits[0].querySelector('[data-read]').click()
      if(!(await see('#source-copy mark')).textContent.includes('14 March'))throw Error('Citation highlight missing')
      ;(await see('#show-original')).click()
      await see('#page-preview[src]')
      ;(await see('dialog[open] [data-action=close]')).click()
      hits[0].querySelector('input').click()
      ;(await see('#review-task')).value='Which date is on the pleading?'
      ;(await see('#review-ai')).click()
      ;(await see('#review-send')).click()
      ;(await see('[data-evidence="0"]')).click()
      if((await see('dialog[open] #source-copy mark')).textContent!=='14 March')throw Error('AI quote highlight mismatch')
      ;(await see('dialog[open] [data-action=close]')).click()
      ;(await see('#review-note')).click()
      ;(await see('#review-save')).click()
      for(let k=0;k<80&&document.querySelector('.document-review[open]');k++)await pause()
      const saved=(await allCases()).find(c=>c.id===demo.id).notes[0]
      if(saved.section!=='Private notes'||saved.citations?.length!==1||!saved.text.includes('14 March. [S1]'))throw Error('Missing cited note')
    }
    if(status.mac){
      ;(await see('[data-action=document-review]')).click()
      ;(await see('.review-files input')).click()
      ;(await see('#summary summary')).click()
      ;(await see('#summary-review')).click()
      ;(await see('#summary-send')).click()
      ;(await see('[data-point="0"]')).click()
      if((await see('dialog[open] #source-copy mark')).textContent!=='14 March')throw Error('Summary citation missing')
      ;(await see('#show-original')).click()
      const overlay=await see('.image-page:not([hidden]) canvas')
      const pixels=overlay.getContext('2d').getImageData(0,0,overlay.width,overlay.height).data
      if(!pixels.some(x=>x))throw Error('Missing PDF highlight')
      ;(await see('dialog[open] [data-action=close]')).click()
      ;(await see('#review-close')).click()
      const docs=await see('#docs')
      const scan=[...docs.querySelectorAll('[data-open-page]')].find(el=>el.textContent.includes('Scan.png'))
      scan.click()
      await see('dialog[open] #ocr-run')
      if(!document.querySelector('#source-message').textContent.includes('confidence'))throw Error('Missing Vision confidence')
      document.querySelector('#ocr-run').click()
      const recognized=await see('#ocr-result textarea, .reader #error:not(:empty)')
      if(!recognized.value?.includes('14 March'))throw Error('Local OCR mismatch '+recognized.textContent.slice(0,150))
      ;(await see('#ocr-result button')).click()
      for(let k=0;k<90&&!document.querySelector('#source-message')?.textContent.includes('Tesseract');k++)await pause()
      if(!document.querySelector('#source-message')?.textContent.includes('Tesseract'))throw Error('Saved OCR missing')
      ;(await see('dialog[open] [data-action=close]')).click()
    }
    await progress('billing')
    location.hash='billing/demo-0'
    const billRow='.invoice[data-invoice-case="demo-0"]'
    const invoiceId=demo.invoices[0].id
    async function invoiceAction(label){
      const btn=await see(billRow+' [aria-label="'+label+'"]')
      const rows=[...document.querySelectorAll('.invoice')].map(x=>x.dataset.invoiceCase)
      if(location.hash!=='#billing/demo-0'||rows.length!==1||btn.dataset.id!==invoiceId)
        throw Error('Unexpected billing scope '+location.hash+' for '+label+' with rows '+rows.join(','))
      btn.click()
    }
    await invoiceAction('Save invoice')
    for(let k=0;k<70&&document.querySelector('#status')?.textContent!=='Invoice saved';k++)await pause()
    if(document.querySelector('#status')?.textContent!=='Invoice saved')throw Error('Expected Invoice saved')
    await invoiceAction('Mark paid')
    await invoiceAction('Save receipt')
    for(let k=0;k<70&&document.querySelector('#status')?.textContent!=='Receipt saved';k++)await pause()
    if(document.querySelector('#status')?.textContent!=='Receipt saved')throw Error('Expected Receipt saved')
    for(const name of ['Intake A','Intake B']){
      location.hash='cases'
      ;(await see('.new-case')).click()
      const picker=await see('dialog[open] #client-choice')
      const fields=picker.form.elements
      fields.title.value=name
      fields.client.value='Fictional intake client'
      picker.value=name==='Intake A'?'new':[...picker.options].find(o=>o.textContent.includes('Intake A')).value
      picker.dispatchEvent(new Event('change'))
      if(name==='Intake A')fields.clientEmail.value='intake@example.test'
      picker.form.requestSubmit()
      await see('main.matter')
    }
    const intake=(await allCases()).filter(c=>c.title.startsWith('Intake '))
    const contacts=intake.map(c=>c.register.people.find(p=>p.id===c.clientPartyId))
    if(contacts.length!==2||!contacts[0].contactId||contacts[0].contactId!==contacts[1].contactId||
      contacts.some(p=>p.email!=='intake@example.test'))throw Error('Client intake link failed')
    ;(await see('.desk-side a[href="#plans"]')).click()
    if((await see('[data-total]')).textContent!=='11'||(await see('[data-tokens]')).textContent!=='407'||
       (await see('[data-live]')).textContent!=='1')throw Error('Incorrect native activity totals')
    await see('[data-updates] p')
    if(!document.querySelector('[data-access]').hidden)throw Error('Unexpected managed plan')
    document.querySelector('[data-cycle=year]').click()
    if(!document.querySelector('.plan-options').textContent.includes('14,990'))throw Error('Plan period failed')
    await progress('Usage, token totals, Live negotiation and plan comparison passed')
    sessionStorage.setItem('fixture-account','new')
    ;(await see('[data-action="sign-out"]')).click()
  }catch(err){await invoke('check_result',{result:String(err)})}
})()
