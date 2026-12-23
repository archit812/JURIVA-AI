const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')

async function test(){
  const browser=await chromium.launch({channel:'chrome'})
  try {
    const page=await browser.newPage({viewport:{width:1320,height:860},reducedMotion:'reduce'})
    page.setDefaultTimeout(4000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const site='http://127.0.0.1:5184'
    await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==site||route.request().method()!=='GET'){
        errors.push(url.origin)
        return route.abort()
      }
      return route.fulfill({path:path.join('app',url.pathname==='/'?'index.html':url.pathname)})
    })
    await page.addInitScript(()=>{
      if(window===top)window.__TAURI__={core:{invoke:async(name,{percent}={})=>{
        if(name==='set_page_zoom')window.lastZoom=percent
      }}}
    })
    await page.goto(site+'/?demo=1&ui=desk#cases')
    await page.fill('#search','Sinha')
    await page.click('.access-launch')
    const frame=page.frameLocator('.account-screen iframe')
    const click=act=>frame.locator('[data-act="'+act+'"]').click()
    const submit=()=>frame.locator('form .primary').click()
    await frame.locator('.d8 #email').waitFor()
    assert.equal(await frame.locator('#pick').count(),0)
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/Juriva-Horizon.png'})
    await click('example')
    await frame.locator('#email').press('Meta+-')
    await page.waitForFunction(()=>window.lastZoom===90)
    await frame.locator('#email').press('Control+0')
    await page.waitForFunction(()=>window.lastZoom===100)
    await submit()
    await click('example')
    await submit()
    await frame.locator('.flow.done').waitFor()
    await page.click('.return-workspace')
    assert.equal(await page.inputValue('#search'),'Sinha')
    await page.click('.access-launch')
    assert.equal(await frame.locator('#email').inputValue(),'')
    await click('mode')
    await click('example')
    await submit()
    await click('example')
    await submit()
    await frame.locator('#code').fill('247')
    for(const [width,height] of [[1320,860],[1034,680],[480,520]]){
      await page.setViewportSize({width,height})
      await frame.locator('#code').evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      assert(await frame.locator('body').evaluate(el=>el.scrollWidth<=innerWidth))
      if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/otp-'+width+'.png'})
    }
    await frame.locator('#code').fill('247815')
    await submit()
    await frame.locator('.flow.done').waitFor()
    await page.keyboard.press('Escape')
    await page.waitForSelector('.account-screen',{state:'detached'})
    assert.equal(await page.inputValue('#search'),'Sinha')
    assert.deepEqual(errors,[])
    if(process.env.STUDIO){
      await page.unroute('**/*')
      await page.goto(pathToFileURL(path.resolve(process.env.STUDIO)).href)
      await page.click('#preview-note button')
      await page.click('.secondary')
      await page.fill('#code','247815')
      await page.click('form .primary')
      await page.waitForSelector('.d8 .flow.done')
    }
    console.log('Horizon sign-in, registration, OTP, shortcuts and workspace return passed')
  } finally {await browser.close()}
}
test()
