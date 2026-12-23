const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const palettes=['sapphire','jade','iris','ember']
async function main(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5000)
    const snap=async name=>{
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name)
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      if(process.env.SCREENSHOTS) await page.screenshot({path:process.env.SCREENSHOTS+'/'+name+'.png',animations:'disabled'})
    }
    const choose=async key=>{
      const button=page.locator('[data-choice='+key+']')
      await button.click()
      assert.equal(await button.getAttribute('aria-pressed'),'true')
      assert.equal(await page.locator('html').getAttribute('data-palette'),key)
    }
    const start='http://127.0.0.1:5184/?demo=1&compare=colors&look=sapphire'
    await page.goto(start+'#cases')
    await page.locator('a.folder').nth(5).waitFor()
    for (const palette of palettes){
      await choose(palette)
      await snap(palette+'-home')
      await page.locator('.folder[href="#case/demo-0"]').click()
      await page.locator('#question').waitFor()
      await snap(palette+'-chat')
      await page.locator('#question').fill('Test keyboard input')
      await choose('jade')
      await choose(palette)
      assert.equal(await page.inputValue('#question'),'Test keyboard input')
      await page.locator('#question').fill('')
      await page.getByRole('link',{name:'All case folders'}).click()
      await page.locator('a.folder').nth(5).waitFor()
    }
    await page.goto(start+'#tool/acts/demo-2')
    const frame=page.frameLocator('iframe')
    await frame.locator('.main h1').first().waitFor()
    for(const palette of palettes){
      await choose(palette)
      await frame.locator('html[data-palette='+palette+']').waitFor()
      const token=el=>getComputedStyle(el).getPropertyValue('--accent').trim()
      assert.equal(await frame.locator('html').evaluate(token),await page.locator('html').evaluate(token))
      await snap(palette+'-acts')
    }
    await page.reload()
    await frame.locator('html[data-palette=ember]').waitFor()
    for(const width of [1034,521]){
      await page.setViewportSize({width,height:823})
      await snap('acts-'+width)
      await page.getByRole('link',{name:'Back to case'}).click()
      await page.locator('#question').waitFor()
      await choose('sapphire')
      await page.getByRole('link',{name:'All case folders'}).click()
      await page.locator('a.folder').nth(5).waitFor()
      await snap('sapphire-'+width)
      await page.goto(start+'#tool/acts/demo-2')
      await frame.locator('.main h1').first().waitFor()
    }
    await page.goto('http://127.0.0.1:5184/#cases')
    await page.locator('#search').waitFor()
    assert.equal(await page.locator('html[data-palette]').count(),0)
    assert.deepEqual(errors,[])
    console.log('All four palettes, chat, Bare Acts, reload, three widths and workspace isolation passed')
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
