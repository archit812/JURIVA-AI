const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function verify(){
  const b=await chromium.launch({channel:'chrome'})
  try{
    const p=await b.newPage({viewport:{width:1280,height:800},timezoneId:'Asia/Kolkata'})
    await p.clock.setFixedTime(new Date('2027-01-08T12:00:00+05:30'))
    p.setDefaultTimeout(4500)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    const button=name=>p.getByRole('button',{name,exact:true}).click()
    const go=async(hash,selector)=>{await p.goto(site+'/#'+hash);await p.waitForSelector(selector)}
    const site='http://127.0.0.1:5184'
    await p.goto(site+'/')
    await p.waitForSelector('.desk-side')
    const id=await p.evaluate(async()=>{
      const {sample,today}=await import('./model.js')
      const {save}=await import('./store.js')
      const [c,files]=sample()
      c.title='Archive fixture'
      c.register={tasks:[{id:'abc',title:'Diary fixture',done:false,date:today(1)}]}
      await save(c,files)
      return c.id
    })
    await p.reload()
    const open=()=>go('case/'+id,'.case-shortcuts')
    const archiveState=async()=>{
      await go('diary','.days')
      assert(!/Archive fixture|Diary fixture/.test(await p.innerText('main')))
      await go('tasks','main h1')
      assert(!(await p.innerText('main')).includes('Diary fixture'))
    }
    await open()
    await button('Archive case')
    await p.waitForSelector('.archived-notice')
    await archiveState()
    const alerts=await p.evaluate(async()=>{
      const {remind}=await import('./practice-tools.js')
      const {today}=await import('./model.js')
      const messages=[]
      const [fixture]=await (await import('./store.js')).allCases()
      const archived={...fixture,date:today(),time:'',register:{tasks:[{id:'test',title:'Archived task',date:today(),done:false}]}}
      const active={...archived,archived:false,id:'control',title:'Active',register:{}}
      document.querySelector('#status').textContent=''
      remind(()=>[archived],m=>messages.push(m))
      window.dispatchEvent(new Event('focus'))
      const hidden=messages.length
      remind(()=>[active],m=>messages.push(m))
      window.dispatchEvent(new Event('focus'))
      return [hidden,messages.length]
    })
    assert.deepEqual(alerts,[0,1])
    await open()
    await button('Delete case')
    await button('Cancel')
    assert.equal(await p.locator('.archived-notice').count(),1)
    await button('Delete case')
    await button('Move to Recently deleted')
    await p.waitForSelector('.deleted-row')
    assert.match(await p.innerText('.deleted-row'),/Archived · Expires/)
    if(process.env.SHOTS)await p.screenshot({animations:'disabled',path:process.env.SHOTS+'/trash.png'})
    const state=()=>p.evaluate(async id=>{
      const {allCases,recycle}=await import('./store.js')
      return [(await allCases()).length,(await recycle('trash_list')).length]
    },id)
    assert.deepEqual(await state(),[0,1])
    await p.reload()
    await button('Recover case')
    await p.waitForSelector('.archived-notice')
    await button('Restore case')
    await p.waitForSelector('[data-action=edit]')
    assert.deepEqual(await state(),[1,0])
    const content=await p.evaluate(async()=>{
      const {allCases,getFile}=await import('./store.js')
      const [c]=await allCases()
      return (await getFile(c.id,c.docs[0].id)).text()
    })
    assert.match(content,/Delivery register/)
    await go('diary','.days')
    assert.match(await p.innerText('.days'),/Diary fixture/)
    await open()
    await button('Edit case')
    await button('Delete case')
    await button('Move to Recently deleted')
    await p.waitForSelector('.deleted-row')
    await archiveState()
    await go('archive','a[href="#trash"]')
    await p.click('a[href="#trash"]')
    await p.waitForSelector('.deleted-row')
    const expiry=await p.evaluate(async()=>(await (await import('./store.js')).recycle('trash_list'))[0].expiresAt)
    await p.clock.setFixedTime(new Date(expiry))
    assert.deepEqual(await state(),[0,0])
    await p.reload()
    await p.getByText('No deleted cases.').waitFor()
    assert.deepEqual(errors,[])
    console.log('Archive, diary, tasks, cancel, recovery, files and 30-day expiry passed')
  }finally{await b.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1})
