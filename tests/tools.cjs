const {chromium} = require('playwright')
const assert = require('node:assert/strict')

async function verify() {
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const page = await browser.newPage({viewport:{width:1280,height:850}})
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror',error=>errors.push(error.message))
    const snap = async name=>{
      if (process.env.SCREENSHOTS) await page.screenshot({animations:'disabled',path:process.env.SCREENSHOTS+'/'+name+'.png'})
    }
    const click = name=>page.getByRole('button',{name,exact:true}).click()
    const checkFields = async scope=>{
      const controls = scope.locator('input:visible, textarea:visible, select:visible')
      for (const field of await controls.all()) {
        if (!await field.isEnabled()) continue
        const look = () => field.evaluate(el=>[el,el.closest('.composer,.search,.searchbox')].filter(Boolean).map(node=>{
          const style = getComputedStyle(node)
          return [style.outlineStyle,style.borderColor,style.boxShadow]
        }))
        const before = await look()
        await field.focus()
        const after = await look()
        if (await field.getAttribute("type") === "checkbox" && after[0][0] !== "none") {
          assert.equal(await field.evaluate(el=>getComputedStyle(el).outlineColor), "rgb(200, 200, 200)")
          continue
        }
        assert.equal(after[0][0], "none")
        assert.deepEqual(after,before)
      }
      return controls.count()
    }
    await page.goto('http://127.0.0.1:5184/')
    await page.locator('#sort').waitFor()
    await snap('home')
    assert.equal(await checkFields(page),2)
    await page.click('#filters')
    await page.locator('#stage').waitFor()
    assert.equal(await checkFields(page),8)
    await page.click('#filters')
    await click('New case')
    const client = page.locator('#client-choice')
    assert.equal(await client.inputValue(),'')
    await page.locator('dialog [name=practiceArea]').waitFor()
    await page.locator('dialog [name=aiDisabled]').waitFor()
    assert.equal(await checkFields(page.locator('dialog')),14)
    await client.selectOption('new')
    assert.equal(await page.locator('#client-details input:visible').count(),2)
    assert.equal(await checkFields(page.locator('dialog')),16)
    await client.selectOption('')
    assert.equal(await page.locator('#client-details input:visible').count(),0)
    await page.click('dialog .record-more:last-of-type summary')
    assert(await page.locator('dialog [name=itemNumber]').isVisible())
    assert.equal(await checkFields(page.locator('dialog')),21)
    await click('Close')
    await click('Try a sample case')
    await click('Add note')
    assert.equal(await checkFields(page.locator('dialog')),4)
    await click('Close')
    await page.getByRole('link',{name:'Case tools',exact:true}).click()
    await page.locator('.tool-card').first().waitFor()
    await snap('tools')
    const links = await page.locator('.tool-card').evaluateAll(links=>links.map(link=>link.href))
    assert.equal(links.length,19)
    for(const width of [1280,1034,390]) {
      await page.setViewportSize({width,height:840})
      let count = 0
      for (const link of links) {
        await page.goto(link.replace('#tool/','#example/'))
        const key=link.split('/').at(-2)
        if(key==='research'){
          await page.locator('.preview-bar').waitFor()
        }
        const frame = page.frameLocator('iframe')
        await frame.locator('html[data-desk]').waitFor()
        if (key==='scan' && (await page.locator('iframe').boundingBox()).width<1000) {
          await frame.locator('.camera').waitFor()
          await snap('scanner'+width)
        } else {
          await frame.locator('.main h1').first().waitFor()
          const h1=await frame.locator('.main h1').first().innerText()
          assert.notEqual(h1,'Good morning, Arjun',key)
        }
        if (['assistant','drafting','translate'].includes(key)) await snap(key+width)
        count += await checkFields(frame)
        const overflowing=await frame.locator('.main').evaluate(el=>el.scrollWidth>el.clientWidth+2)
        assert(!overflowing, key+' overflows at '+width)
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      console.log(width,'px, 19 tools opened,', count,'visible preview inputs tested')
      await page.getByRole('link',{name:'Back to case'}).click()
      await page.getByText('Case notes',{exact:true}).waitFor()
      await page.getByRole('link',{name:'Case tools',exact:true}).click()
      await page.locator('.tool-card').first().waitFor()
      await snap('catalogue'+width)
    }
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
