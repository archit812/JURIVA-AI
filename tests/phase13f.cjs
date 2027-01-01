const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'juriva-requests-'))
  const p=await browser.newPage({viewport:{width:1320,height:850}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(4300)
  const action=key=>p.locator('[data-work=docs-'+key+']').first().click()
  const field=key=>p.locator('dialog[open] [name="'+key+'"]').first()
  const submit=async()=>{
    await p.click('dialog[open] [type=submit]')
    await p.waitForSelector('dialog[open]',{state:'hidden'})
  }
  const read=()=>p.evaluate(async()=>(await (await import('/store.js')).allCases()).find(x=>x.id==='test'))
  const shot=name=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+name+'.png',animations:'disabled'}):null
  try{
    await p.goto('http://127.0.0.1:5184/?ui=desk#cases')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {save}=await import('/store.js')
      const {newCase}=await import('/model.js')
      await save({...newCase({title:'Private matter',client:'Sample client'}),id:'test',
        preparation:[{id:'gap',kind:'assessment',category:'Missing document',title:'Private suggestion',detail:'SECRET NOTES'}],
        register:{people:[{id:'one',role:'Client',title:'Sample client'},{id:'two',role:'Opposing party',title:'Opponent'}],
          exhibits:[{id:'doc',number:'C1',title:'Signed letter',status:'Outstanding'}]}})
      location.hash='practice/test/exchange'
    })
    await p.reload()
    await action('create')
    assert.doesNotMatch(await field('pid').textContent(),/Opponent/)
    await field('pid').selectOption('one')
    await field('message').fill('Please provide legible copies.')
    await field('due').fill('2090-06-12')
    await p.click('dialog[open] summary')
    await p.click('[data-suggest="0"]')
    assert.equal(await field('mode').inputValue(),'both')
    await p.click('[data-add]')
    await p.locator('.request-line input').last().fill('Invoice')
    await submit()
    const r=(await read()).documentRequests[0]
    const guards=await p.evaluate(async r=>{
      const {checkReply}=await import('/document-requests.js')
      const {seal}=await import('/exchange.js')
      const upload={id:r.items[0].id,file:{name:'letter.txt',data:btoa('example')},paper:{by:'client'}}
      const packet=async uploads=>new File([await seal(r.key,'documents/'+r.id,{uploads,note:'',id:crypto.randomUUID()})],'response.txt')
      const c={docs:[]}
      const rejected=async(request,uploads)=>{
        try{await checkReply(c,request,await packet(uploads));return false}catch{return true}
      }
      const one=await checkReply(c,r,await packet([upload]))
      const multi=await checkReply(c,r,await packet([upload,{...upload,id:r.items[1].id}]))
      return [
        !one.files[0].item.paper&&!one.files[0].paper,
        await rejected({...r,id:'another-request'},[upload]),
        await rejected(r,[upload,upload]),
        await rejected(r,[{...upload,id:'unknown-item'}]),
        await rejected({...r,items:[{...r.items[0],mode:'original'}]},[upload]),
        multi.files.length===2&&multi.files[1].doc.name==='letter (2).txt'
      ]
    },r)
    assert.deepEqual(guards,[true,true,true,true,true,true])
    await shot('checklist')
    const client=await browser.newPage()
    client.setDefaultTimeout(4200)
    client.on('pageerror',e=>errors.push(e.message))
    let index=0
    async function page(){
      const pathName=path.join(tmp,'client'+(++index)+'.html')
      const save=p.waitForEvent('download')
      await action('export')
      await (await save).saveAs(pathName)
      const html=await fs.readFile(pathName,'utf8')
      for(const word of [r.key,'Sample client','SECRET NOTES','Signed letter','Cabinet 1'])assert(!html.includes(word))
      await client.goto(pathToFileURL(pathName).href)
      await client.fill('#key',r.key)
      await client.click('#unlock')
      await client.waitForSelector('#content')
      assert.doesNotMatch(await client.locator('#content').innerText(),/SECRET NOTES|Private matter|Opponent|Private suggestion|Cabinet 1/)
    }
    await page()
    const inputs=client.locator('#checklist input')
    assert.equal(await inputs.count(),2)
    await client.click('#reply')
    await client.getByText(/Choose a requested file/).waitFor()
    async function reply(name,text){
      await inputs.first().setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)})
      const filename=path.join(tmp,'reply'+(++index)+'.txt')
      const save=client.waitForEvent('download')
      await client.click('#reply')
      await (await save).saveAs(filename)
      assert(!(await fs.readFile(filename,'utf8')).includes(text))
      return filename
    }
    const bad=await reply('fake.pdf','Not really a pdf')
    const first=await reply('copy.txt','Fictional first file')
    await action('import')
    const file=p.locator('dialog[open] [type=file]')
    await file.setInputFiles(bad)
    await p.getByText(/contents do not match/).waitFor()
    assert(await p.locator('dialog[open] [type=submit]').isDisabled())
    await file.setInputFiles(first)
    await p.click('dialog [data-preview] summary')
    await p.getByText('Fictional first file').waitFor()
    await field('pages0').fill('2')
    await field('confirmed').check()
    await submit()
    assert.equal((await read()).documentRequests[0].items[0].digital.pages,2)
    assert.equal((await read()).documentRequests[0].items[0].paper,undefined)
    await action('import')
    await file.setInputFiles(first)
    await p.getByText(/previously accepted/).waitFor()
    await p.keyboard.press('Escape')
    await action('paper')
    await field('reference').fill('Cabinet 1')
    await field('confirmed').check()
    await submit()
    await action('remind')
    const draft=await field('message').inputValue()
    assert.match(draft,/Invoice/)
    assert.doesNotMatch(draft,/Signed letter|Cabinet/)
    await p.keyboard.press('Escape')
    await page()
    await client.getByText(/Original received/).waitFor()
    assert.equal(await inputs.count(),1)
    const second=await reply('copy.txt','Fictional second file')
    await action('import')
    await file.setInputFiles(second)
    await field('pages0').waitFor()
    await field('confirmed').check()
    await submit()
    await p.reload()
    await p.getByText(/Sample client · Complete/).waitFor()
    assert.equal(await p.locator('[data-work=docs-remind]').count(),0)
    assert.deepEqual((await read()).docs.map(d=>d.name),['copy (2).txt','copy.txt'])
    await page()
    assert.equal(await inputs.count(),0)
    assert(await client.locator('#reply').isHidden())
    await p.setViewportSize({width:845,height:740})
    await shot('receipts')
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await action('close')
    await submit()
    assert.equal((await read()).documentRequests[0].key,'')
    assert.deepEqual(errors,[])
    console.log('Checklist, private suggestions, encrypted partial replies, original receipts, reminders and replay checks passed')
  }catch(e){
    console.error(await p.locator('body').innerText().catch(()=>''),errors)
    throw e
  }finally{await browser.close();await fs.rm(tmp,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})
