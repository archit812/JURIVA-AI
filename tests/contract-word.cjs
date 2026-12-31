// Set PY to a Python with python-docx installed. No external network access.
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright')

async function main(){
  const shots=process.env.SHOTS||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'juriva-word-'))
  const check=(...args)=>execFileSync(process.env.PY||'python3',['-B',path.join(__dirname,'contract-word.py'),shots,...args],{stdio:'inherit'})
  check('--create')
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1380,height:900}})
    const url='http://127.0.0.1:5184/?demo=1&ui=desk#case/demo-0/contract'
    const errors=[],sent=[]
    p.on('pageerror',e=>errors.push(e.stack))
    p.setDefaultTimeout(6000)
    const click=s=>p.click(s)
    const response={score:4,quote:'10 days',replacement:'30 days',concern:'Fictional concern · do not export'}
    let answer={...response,quote:'absent from source'},hold=false,release
    let requestStarted
    const started=new Promise(resolve=>{requestStarted=resolve})
    await p.route('**/*',r=>{
      const u=new URL(r.request().url())
      if(u.origin!==new URL(url).origin)return r.abort()
      if(u.pathname!=='/api/ai/chat')return r.continue()
      sent.push(r.request().postDataJSON())
      if(hold){
        requestStarted()
        return new Promise(resolve=>{release=resolve}).then(()=>r.abort()).catch(()=>{})
      }
      return r.fulfill({json:{answer:JSON.stringify(answer)}})
    })
    await p.goto(url)
    await p.waitForSelector('#work-source')
    const bytes=fs.readFileSync(path.join(shots,'fixture.docx'))
    await p.evaluate(async encoded=>{
      const {save,allCases}=await import('/store.js')
      const c=(await allCases()).find(x=>x.id==='demo-0')
      const data=Uint8Array.from(atob(encoded),a=>a.charCodeAt(0))
      const doc={id:'fixture',name:'Contract.docx'}
      await save({...c,docs:[doc,...c.docs]},[[doc.id,new Blob([data])]])
    },bytes.toString('base64'))
    await p.reload()
    await p.selectOption('#work-source','0')
    await p.selectOption('#work-book','Services')
    await click('#work-start')
    await p.waitForFunction(()=>document.querySelector('#work-clean')||document.querySelector('#work-message').textContent)
    assert.equal(await p.innerText('#work-message'),'')
    await p.waitForSelector('#work-clean:disabled')
    assert.equal(await p.locator('[data-paragraph]').count(),6)
    await click('.assist-panel>summary')
    await click('#assist-preview>summary')
    assert.equal(sent.length,0)
    await click('#assist-send')
    await p.waitForFunction(()=>document.querySelector('.assist-panel [role=status]').textContent.includes('matched'))
    assert.deepEqual(JSON.parse(sent[0].context),{playbook:'Services',representing:'Customer',noticeMinimumDays:30,paragraph:'Termination on 10 days notice.'})
    assert.equal(await p.locator('#assist-use').count(),0)
    answer=response
    await click('#assist-send')
    await p.waitForSelector('#assist-use')
    assert.equal(await p.inputValue('#work-edit-text'),'Termination on 10 days notice.')
    await click('#assist-use')
    assert.equal(await p.inputValue('#work-edit-text'),'Termination on 30 days notice.')
    await click('#work-switch')
    assert.equal(await p.locator('#assist-use').count(),0)
    await click('#work-switch')
    await click('#work-save')
    await p.waitForFunction(()=>document.querySelector('#work-message').textContent.includes('Progress saved'))
    await p.reload()
    await click('#work-resume')
    assert.equal(await p.inputValue('#work-edit-text'),'Termination on 30 days notice.')
    await p.waitForSelector('#assist-use')
    await p.screenshot({path:path.join(shots,'review.png')})
    await click('#work-change')
    assert.match(await p.innerText('#work-edit h3'),/Ownership/)
    answer={...response,quote:'',replacement:'Ownership remains with A & B.'}
    await click('.assist-panel>summary')
    await click('#assist-preview>summary')
    await click('#assist-send')
    await click('#assist-use')
    assert.equal(JSON.parse(sent[2].context).topic,'Ownership')
    assert.equal(JSON.parse(sent[2].context).paragraph,undefined)
    assert.match(await p.innerText('#score-order span'),/2 of 4 scored/)
    await click('#score-sort')
    assert.equal(await p.getAttribute('#score-sort','aria-pressed'),'true')
    assert.match(await p.innerText('#work-edit h3'),/Ownership/)
    await click('#work-change')
    await click('#work-keep')
    await click('#work-keep')
    await click('[data-paragraph="4"]')
    await p.fill('#work-edit-text','Inspection within 7 days')
    await click('#work-change')
    await p.fill('#work-reviewer','Fictional reviewer')
    for(const [selector,file] of [['#work-clean','clean'],['#work-word','tracked']]){
      const download=p.waitForEvent('download')
      await click(selector)
      await (await download).saveAs(path.join(shots,file+'.docx'))
    }
    await click('#work-save')
    await p.waitForFunction(()=>document.querySelector('#work-message').textContent.includes('Progress saved'))
    await click('[data-paragraph="1"]')
    await click('#assist-preview>summary')
    hold=true
    await click('#assist-send')
    await started
    assert(await p.isDisabled('#work-word'))
    await click('#assist-stop')
    release()
    hold=false
    await p.waitForFunction(()=>document.querySelector('.assist-panel [role=status]').textContent.includes('Stopped'))
    assert.equal(await p.inputValue('#work-edit-text'),'Termination on 30 days notice.')
    assert(await p.isEnabled('#work-word'))
    const integrity=await p.evaluate(async()=>{
      const {getFile,allCases,save}=await import('/store.js')
      const {revisedWord,wordSource}=await import('/contract-word.js')
      const {unzipSync,zipSync,strToU8}=await import('/vendor/editor.js')
      const c=(await allCases()).find(x=>x.id==='demo-0')
      const file=await getFile(c.id,'fixture')
      const original=new Uint8Array(await file.arrayBuffer())
      const mismatch=structuredClone(c.contractReview)
      mismatch.word.digest='stale'
      const files=unzipSync(original)
      const parts={...files}
      const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
      let body=''
      for(let page=1;page<=100;page++){
        body+='<w:p><w:pPr>'+(page>1?'<w:pageBreakBefore/>':'')+'</w:pPr><w:r><w:t>Schedule '+page+'</w:t></w:r></w:p>'
        for(let i=1;i<=10;i++)body+='<w:p><w:r><w:t>Payment '+page+'.'+i+' · Fictional equipment supply and inspection period of </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>10</w:t></w:r><w:r><w:t> days.</w:t></w:r></w:p>'
      }
      parts['word/document.xml']=strToU8('<w:document xmlns:w="'+ns+'"><w:body>'+body+'<w:sectPr/></w:body></w:document>')
      files['word/comments.xml']=strToU8('<comments/>')
      const docs=[...c.docs,{name:'comments.docx',id:'comments'},{name:'long.docx',id:'long'}]
      await save({...c,aiDisabled:true,docs},[['comments',new Blob([zipSync(files)])],['long',new Blob([zipSync(parts)])]])
      const work={...await wordSource(c,'long'),book:'Supply',side:0,days:30,decisions:{},reviewer:'Test reviewer'}
      for(const i of [1,551,1099])work.decisions['p'+i]={action:'change',value:work.rows[i].text.replace('10 days','30 days')}
      const output=await revisedWord(c,work,true)
      const xml=new TextDecoder().decode(unzipSync(new Uint8Array(await output.arrayBuffer()))['word/document.xml'])
      const results=await Promise.allSettled([revisedWord(c,mismatch,true),wordSource(c,'comments')])
      return {large:[work.rows.length,(xml.match(/w:pageBreakBefore/g)||[]).length,(xml.match(/<w:ins /g)||[]).length],
        bytes:Array.from(original),errors:results.map(r=>r.reason?.message)}
    })
    assert.deepEqual(integrity.large,[1100,99,3])
    assert.deepEqual(Buffer.from(integrity.bytes),bytes)
    assert.match(integrity.errors[0],/changed/)
    assert.match(integrity.errors[1],/cannot be edited/)
    await click('[data-paragraph="1"]')
    await click('#assist-preview>summary')
    await click('#assist-send')
    await p.waitForFunction(()=>document.querySelector('.assist-panel [role=status]').textContent.includes('disabled'))
    await p.reload()
    await click('#work-resume')
    assert.equal(await p.locator('#assist-send').count(),0)
    assert.equal(sent.length,4)
    assert.deepEqual(errors,[])
    check()
    console.log('Clause scope, source mismatch, suggestions, saved reviews, AI controls, original and Word exports passed')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
