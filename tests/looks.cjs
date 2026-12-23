const { chromium }=require('playwright')
const assert=require('node:assert/strict')
const looks=['chambers','ledger','dusk','folio','refined','original']
async function main(){
  const browser=await chromium.launch({channel:'chrome'})
  try {
    const page=await browser.newPage({reducedMotion:'reduce'})
    page.setDefaultTimeout(4000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const check=async(name)=>{
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' page overflow')
      if (process.env.SCREENSHOTS) await page.screenshot({path:process.env.SCREENSHOTS+'/'+name+'.png',animations:'disabled'})
    }
    await page.goto('http://127.0.0.1:5184/?demo=1&look=chambers#cases')
    await page.locator('a.folder').nth(5).waitFor()
    for(const width of [1440,1034]) {
      await page.setViewportSize({width,height:width===1440?950:823})
      for (const look of looks) {
        const name=look+width
        const control=page.locator('[data-choice='+look+']')
        await control.click()
        assert.equal(await control.getAttribute('aria-pressed'),'true')
        await check(name)
        await page.locator('.folder[href="#case/demo-0"]').click()
        await page.locator('#question').fill('Case summary')
        await check(name+'-case')
        await page.locator('[data-choice=ledger]').click()
        await control.click()
        assert.equal(await page.inputValue('#question'),'Case summary')
        await page.getByRole('link',{name:'All case folders'}).click()
        await page.locator('a.folder').nth(5).waitFor()
        console.log(name+' passed')
      }
    }
    await page.setViewportSize({width:521,height:823})
    for (const look of looks) {
      await page.locator('[data-choice='+look+']').click()
      await page.locator('.folder[href="#case/demo-0"] h3').click()
      for (const [tab,element] of [['Chat','#question'],['Documents','#docs'],['Research','#research'],['Drafting','#drafts']]) {
        await page.getByRole('link',{name:tab,exact:true}).click()
        await page.locator('.case-tabs [aria-current]').filter({hasText:tab}).waitFor()
        const target=page.locator(element)
        await target.waitFor()
        const box=await target.boundingBox()
        assert(box.y>=0 && box.y+Math.min(box.height,60)<=823,look+' '+tab+' beyond visible area')
      }
      await page.getByRole('link',{name:'All case folders'}).click()
      await page.locator('a.folder').nth(5).waitFor()
    }
    console.log('All four case tabs visible in 521px desktop panel across all designs')
    await page.locator('.demo-notice a').click()
    await page.getByRole('button',{name:'New case'}).waitFor()
    assert.equal(await page.locator('[data-choice],html[data-look]').count(),0)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
