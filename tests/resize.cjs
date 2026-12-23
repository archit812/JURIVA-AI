const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try {
 const p=await browser.newPage()
 p.setDefaultTimeout(3500)
 await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#cases')
 await p.waitForSelector('.folio-card')
 for(const width of [1440,1034,991,990,841,840,768,521,390,521,1280]){
  await p.setViewportSize({width,height:823})
  await p.waitForTimeout(310)
  const stats=await p.evaluate(()=>[document.body.scrollWidth,document.querySelector('.folio-card').getBoundingClientRect().top,document.querySelector('.desk-side').clientHeight])
  console.log(width,stats)
  assert(stats[0]<=width&&stats[1]<350)
  if(width<=990){
   assert(stats[2]<75)
   await p.click('#collapse')
   await p.waitForSelector('nav a[href="#cases"]')
   await p.keyboard.press('Escape')
   await p.mouse.click(100,28)
   assert(!(await p.locator('nav').isVisible()))
  }
  if(width===521 && process.env.SCREENSHOTS) await p.screenshot({animations:"disabled",path:process.env.SCREENSHOTS+'/narrow.png'})
 }
 await p.setViewportSize({width:521,height:823})
 await p.click('.folio-card a[href="#case/demo-1"]')
 await p.click('.case-tabs a[href$="/chat"]')
 await p.waitForSelector('#question')
 await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))))
 if(process.env.SCREENSHOTS) await p.screenshot({animations:"disabled",path:process.env.SCREENSHOTS+'/narrowchat.png'})
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 await p.goto('http://127.0.0.1:5184/')
 await p.waitForSelector('.desk-side')
 await p.click('[data-action=sample]')
 await p.waitForSelector('#question')
 console.log('Default workspace and window resizing passed')
 }finally{await browser.close()}
})()
