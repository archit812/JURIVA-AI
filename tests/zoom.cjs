const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async()=>{
  const browser = await chromium.launch({channel:'chrome'})
  try {
    const page = await browser.newPage()
    const url = 'http://127.0.0.1:5184/?demo=1&ui=desk#cases'
    page.setDefaultTimeout(4000)
    await page.goto(url)
    await page.waitForSelector('.folio-card')
    // On the website leave browser zoom alone.
    assert(await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'-',cancelable:true}))))
    await page.addInitScript(()=>{
      if(window.top!==window)return
      window.calls=[]
      window.__TAURI__={core:{invoke:async(cmd,{percent})=>{
        if(cmd==='set_page_zoom')window.calls.push(percent)
      }}}
    })
    await page.reload()
    await page.focus('#search')
    await page.keyboard.press('Meta+-')
    await page.keyboard.press('Control+-')
    await page.keyboard.press('Meta+-')
    assert.deepEqual(await page.evaluate(()=>window.calls),[90,80,70])
    await page.reload()
    await page.waitForSelector('.folio-card')
    assert.deepEqual(await page.evaluate(()=>window.calls),[70])
    await page.keyboard.press('Control+=')
    await page.keyboard.press('Meta+Shift+=')
    await page.keyboard.press('Control+0')
    assert.deepEqual(await page.evaluate(()=>window.calls),[70,80,90,100])
    await page.goto(url.replace('#cases','#example/acts'))
    const frame=page.frameLocator('iframe')
    await frame.locator('.main').waitFor()
    await frame.locator('body').press('Control+-')
    await page.waitForFunction(()=>window.calls.at(-1)===90)
    await page.keyboard.press('Meta+0')
    await page.waitForFunction(()=>window.calls.at(-1)===100)
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('juriva:zoom',{detail:1})))
    assert.equal(await page.evaluate(()=>window.calls.at(-1)),110)
    console.log('Zoom shortcuts, browser defaults, focus, reload, tool frames and menu events passed')
  }finally{await browser.close()}
})()
