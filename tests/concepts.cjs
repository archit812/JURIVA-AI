const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test() {
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
    const errors=[]
    const click=key=>page.locator('[data-do="'+key+'"]').first().click()
    const snap=async name=>{
      if(process.env.SCREENSHOTS)await page.screenshot({path:process.env.SCREENSHOTS+'/'+name+'.png',fullPage:true})
    }
    page.setDefaultTimeout(4000)
    page.on('pageerror',e=>errors.push(e))
    await page.goto(process.argv[2]||'http://127.0.0.1:5184/concepts/')
    await page.locator('.thumb').last().waitFor()
    assert.equal(await page.locator('.thumb').count(),15)
    await snap('collection')
    await click('save-1')
    await click('save-3')
    await click('saved')
    assert.equal(await page.locator('.thumb').count(),2)
    await click('compare')
    await page.locator('.comparison').waitFor()
    assert.equal(await page.locator('[data-side=right]').inputValue(),'3')
    await page.locator('[data-side=right]').selectOption('4')
    await page.waitForURL(/#compare-1-4$/)
    await page.locator('.comparison .d4').waitFor()
    await snap('compare')
    await click('all')
    await page.locator('.gallery').waitFor()
    await page.locator('.thumb a').first().click()
    for(const [width,height] of [[1440,900],[1280,800],[1034,823]]) {
      await page.setViewportSize({width,height})
      for(let n=1;n<=15;n++) {
        await page.locator('.viewer .scene.d'+n).waitFor()
        const overflow=await page.locator('.stage .screen').evaluate(el=>{
          const box=el.getBoundingClientRect()
          const hits=[...el.querySelectorAll('input,button,h1,h2')].filter(node=>{
            const r=node.getBoundingClientRect()
            return r.right>box.right+2 || r.left<box.left-2
          })
          return hits.map(hit=>hit.textContent||hit.placeholder)
        })
        assert.deepEqual(overflow,[],width+' · '+n)
        if(width===1440) {
          await snap('desktop-'+n)
          await page.locator('.scene [data-do=voice]').first().click()
          await click('review')
          await page.locator('dialog [data-do=draft]').click()
          await page.locator('dialog [aria-label=Close]').click()
        }
        await click('next')
      }
      console.log(width+'×'+height,'15 designs passed')
    }
    await page.locator('.viewer .d1').waitFor()
    await page.keyboard.press('v')
    await click('say-1')
    await click('review')
    await page.locator('dialog [data-do=diary]').click()
    await page.locator('dialog [data-do=event0]').waitFor()
    await page.keyboard.press('Escape')
    await page.keyboard.press('ArrowLeft')
    await page.locator('.viewer .d15').waitFor()
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
}
test().catch(err=>{console.error(err);process.exitCode=1})
