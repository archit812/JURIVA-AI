// Exercise the real login page under a simulated clock and a delayed desktop bridge.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')

async function test() {
  const browser = await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH ? {} : {channel:'chrome'})
  try {
    const page = await browser.newPage({reducedMotion:'reduce'})
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.clock.install()
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== 'http://127.0.0.1:5184') return route.abort()
      return route.fulfill({path:path.join('app',url.pathname)})
    })
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {}
      window.__TAURI__ = {core:{invoke:async (_, {action}) => {
        switch (action) {
          case 'status': return {registered:false, verificationPending:false}
          case 'logout': window.signedOut = true; return
          case 'cancel':
            if (window.failCancel) throw Error('Offline')
            return
          case 'signup': return {manual:'TEST',qr:'',recovery:'test key',expiresAt:Date.now()+600000}
          case 'signin': return {expiresAt:Date.now()+300000}
          case 'verify':
            if (window.delay) return new Promise((resolve, reject) => {
              window.acceptVerification = resolve
              window.rejectVerification = () => reject(Error('Late response'))
            })
            throw Error('Too many attempts. Start again.')
          default: throw Error('Unexpected action')
        }
      }}}
    })
    await page.goto('http://127.0.0.1:5184/access/login.html')
    const submit = () => page.click('form .primary')
    const begin = async signup => {
      await page.fill('#email','demo@example.test')
      await submit()
      await page.fill('#password','example passphrase')
      if (signup) await page.fill('#confirm','example passphrase')
      await submit()
    }
    const expired = async () => {
      await page.waitForSelector('#email')
      assert.match(await page.textContent('#validation'), /expired/)
      assert.equal(await page.locator('#backupKey,#manual,#qr,#code,#password').count(), 0)
    }
    await begin(true)
    await page.waitForSelector('#backupKey')
    await page.evaluate(() => { window.failCancel = true })
    await page.clock.fastForward(600001)
    await expired()

    await page.evaluate(() => { window.failCancel = false; window.delay = true })
    await begin(true)
    await page.check('.confirm input')
    await submit()
    await page.click('summary')
    await page.fill('#code','123456')
    await submit()
    await page.waitForFunction(() => !!window.rejectVerification)
    await page.clock.fastForward(600001)
    await expired()
    await page.evaluate(() => { window.rejectVerification(); window.delay = false })
    await expired()

    await page.click('[data-go=signin]')
    await begin(false)
    await page.waitForSelector('#code')
    // Time passes while timers are suspended. Focus must enforce expiry.
    await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now()+300001)))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expired()
    await begin(false)
    await page.fill('#code','111111')
    await submit()
    await page.waitForSelector('#email')
    assert.match(await page.textContent('#validation'), /Too many attempts/)
    await page.evaluate(() => { window.delay = true; window.acceptVerification = null })
    await begin(false)
    await page.fill('#code','123456')
    await submit()
    await page.waitForFunction(() => !!window.acceptVerification)
    await page.clock.fastForward(300001)
    await expired()
    await page.evaluate(() => window.acceptVerification({ok:true}))
    await page.waitForFunction(() => window.signedOut)
    await expired()
    assert.match(page.url(), /login\.html$/)
    assert.deepEqual(errors,[])
    console.log('Verification expiry, failed cancellation, delayed response, wake and exhausted attempts passed')
  } finally { await browser.close() }
}
test().catch(e => { console.error(e); process.exitCode = 1 })
