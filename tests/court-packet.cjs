const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1440,height:940}})
    p.setDefaultTimeout(6000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#cases')
    await p.waitForSelector('main')
    await p.evaluate(async()=>{
      const {sample}=await import('/model.js')
      const {save}=await import('/store.js')
      const [c,files]=sample()
      c.id='packet-test'
      c.register={
        exhibits:[{number:'P1',title:'Register',source:c.docs[0].id,page:'1',bundle:true}],
        hearings:[{title:'Prior hearing',date:'2026-11-22'}],
        tasks:[{title:'Bring originals',bundle:true},{title:'Exclude completed',done:true,bundle:true}]
      }
      c.preparation=[
        {id:'record',kind:'passage',title:'Quantity',source:c.docs[0].id,page:'1',quote:'60 rolls received'},
        {id:'w',kind:'witness',title:'Witness',notes:'PRIVATE WITNESS'},
        {id:'a',kind:'assessment',title:'PRIVATE ASSESSMENT'},
        {id:'i',kind:'argument',title:'Receipt',position:'Delivery admitted',opponent:'Buyer challenges',reply:'Signed receipt',facts:['record'],authorities:['law']},
        {id:'exclude',kind:'argument',title:'Private strategy',position:'EXCLUDE ME',facts:[],authorities:[]}
      ]
      c.research=[{id:'law',source:'Test citation',title:'Fictional judgment',evidence:{key:'test',page:9,checked:'yes',excerpt:'Judgment passage '+Array.from({length:1000},(_,i)=>'Token'+String(i).padStart(4,'0')+' ').join('')+'last words'}}]
      await save(c,files)
    })
    await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#brief/packet-test')
    await p.reload()
    await p.click('a[href="#packet/packet-test"]')
    const numbers=await p.evaluate(async()=>(await import('/court-packet.js')).pageNumbers('1, 3-5, 3'))
    assert.deepEqual(numbers,[1,3,4,5])
    await p.fill('.packet-range input','2')
    await p.click('form button.primary')
    await p.getByText(/Page 2 unavailable/).waitFor()
    await p.fill('.packet-range input','1')
    await p.fill('[name=objective]','Confirm evidence')
    await p.getByLabel('Receipt',{exact:true}).check()
    await p.getByLabel(/Prior hearing/).check()
    await p.click('form button.primary')
    await p.waitForSelector('.packet-ready')
    const body=await p.innerText('.packet-ready')
    for(const s of ['Confirm evidence','Prior hearing','Bring originals','Buyer challenges','Signed receipt','60 rolls received','last words','Five-minute oral brief','Evidence and authority index'])assert(body.includes(s),s)
    for(const s of ['Call the client','PRIVATE','EXCLUDE ME','Exclude completed'])assert(!body.includes(s),s)
    const sheets=await p.locator('.packet-sheet').allInnerTexts()
    assert(sheets.length>=8)
    for(const node of await p.locator('.packet-link').all()){
      const page=Number((await node.locator('b').innerText()).split(' ')[1])
      assert(sheets[page-1].includes(await node.locator('span').innerText()))
    }
    if(process.env.SHOTS){
      await p.screenshot({path:process.env.SHOTS+'/packet.png'})
      await p.pdf({path:process.env.SHOTS+'/packet.pdf',preferCSSPageSize:true})
      require('node:fs').writeFileSync(process.env.SHOTS+'/packet-count',String(sheets.length))
    }
    // Reproduce the concealed desktop document during session revalidation.
    await p.fill('[name=objective]','Wait for visible layout')
    await p.evaluate(async()=>{
      document.documentElement.hidden=true
      document.querySelector('.packet form').requestSubmit()
      await new Promise(resolve=>setTimeout(resolve,100))
      if(!document.querySelector('.packet-building')||document.querySelector('.packet-sheet'))
        throw Error('Measured concealed packet')
      document.documentElement.hidden=false
    })
    await p.waitForSelector('.packet-ready')
    // Simulate a one-pixel measurement difference and then a real overflow.
    await p.evaluate(()=>{
      const width=Object.getOwnPropertyDescriptor(Element.prototype,'scrollWidth').get
      Object.defineProperty(HTMLElement.prototype,'scrollWidth',{configurable:true,get(){
        return width.call(this)+(this.matches('.packet-copy')?window.testOverflow:0)
      }})
      window.testOverflow=1
    })
    await p.fill('[name=objective]','Rounding')
    await p.click('form button.primary')
    await p.waitForSelector('.packet-ready')
    await p.evaluate(()=>window.testOverflow=4)
    await p.fill('[name=objective]','Overflow')
    await p.click('form button.primary')
    await p.getByText(/Could not fit text|A page overflows/).waitFor()
    assert.equal(await p.locator('.packet-sheet').count(),0)
    await p.evaluate(()=>delete HTMLElement.prototype.scrollWidth)
    await p.fill('[name=objective]','Changed')
    assert.equal(await p.locator('.packet-ready').count(),0)
    await p.evaluate(async()=>{
      const {allCases,save}=await import('/store.js')
      const c=(await allCases()).find(r=>r.id==='packet-test')
      c.docs[0].scans={1:{text:'Edited text'}}
      await save(c)
    })
    await p.reload()
    await p.getByLabel('Receipt',{exact:true}).check()
    await p.click('form button.primary')
    await p.getByText(/Text changed in/).waitFor()
    assert.equal(await p.locator('.packet-sheet').count(),0)
    assert.deepEqual(errors,[])
    console.log(sheets.length+' printable pages, linked sources, private exclusions, long text and stale evidence passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
