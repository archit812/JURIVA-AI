const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function main(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:1440,height:950}})
    page.setDefaultTimeout(4500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const snap=async name=>{
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name)
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      if(process.env.SCREENSHOTS) await page.screenshot({path:process.env.SCREENSHOTS+'/'+name+'.png',animations:'disabled'})
    }
    const open='http://127.0.0.1:5184/?demo=1&compare=dark&look=refined#cases'
    await page.goto(open)
    await page.locator('a.folder').nth(5).waitFor()
    assert.equal(await page.locator('[data-choice]').count(),2)
    await snap('dark-cases')
    assert(await page.locator('.folder-number').first().isVisible())
    await page.setViewportSize({width:1280,height:820})
    await page.locator('a.folder .inline-number').first().waitFor()
    assert.equal(await page.locator('.folder-number').first().isVisible(),false)
    await page.setViewportSize({width:1034,height:823})
    await snap('dark-medium')
    await page.setViewportSize({width:521,height:823})
    await snap('dark-panel')
    await page.setViewportSize({width:1440,height:950})
    await page.locator('#search').fill('Sharma')
    for (const key of ['original','refined']){
      await page.locator('[data-choice='+key+']').click()
      assert.equal(await page.locator('a.folder').count(),1)
      assert.equal(await page.inputValue('#search'),'Sharma')
    }
    await page.locator('a.folder').click()
    await page.locator('#question').waitFor()
    await snap('dark-case')
    await page.setViewportSize({width:1034,height:823})
    await snap('dark-case-medium')
    await page.locator('#question').fill('Delivery')
    for (const key of ['original','refined']){
      await page.locator('[data-choice='+key+']').click()
      assert.equal(await page.inputValue('#question'),'Delivery')
    }
    await page.reload()
    await page.locator('#question').waitFor()
    assert.equal(await page.locator('[data-choice=refined]').getAttribute('aria-pressed'),'true')
    await page.getByRole('link',{name:'All case folders'}).click()
    await page.getByRole('button',{name:'New case'}).click()
    await page.locator('dialog [name=title]').fill('Proof of delivery')
    await page.getByRole('button',{name:'Create folder'}).click()
    await page.locator('#question').fill('Next hearing')
    await page.locator('#question').press('Enter')
    await page.locator('.answer').getByText('No hearing date recorded.').waitFor()
    await page.getByRole('link',{name:'All case folders'}).click()
    await page.locator('a.folder').filter({hasText:'Proof of delivery'}).waitFor()
    assert.deepEqual(errors,[])
    console.log('Dark comparison, search, chat, new case, reload passed')
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
