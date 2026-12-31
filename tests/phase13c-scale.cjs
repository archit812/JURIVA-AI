// Exercise every translation direction and multi-section requests. No credentials.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
async function main(){
  const b=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await b.newPage({viewport:{width:1140,height:790}})
    const base='http://127.0.0.1:5184/?demo=1&ui=desk#case/demo-0/'
    const failures=[],parts=[],pairs=[]
    let slow=false
    const samples={Hindi:'हिंदी',Marathi:'मराठी',Tamil:'தமிழ்',Telugu:'తెలుగు',Bengali:'বাংলা',
      Gujarati:'ગુજરાતી',Kannada:'ಕನ್ನಡ',Punjabi:'ਪੰਜਾਬੀ',Urdu:'اردو',Odia:'ଓଡ଼ିଆ',Malayalam:'മലയാളം',Assamese:'অসমীয়া',English:'English'}
    p.setDefaultTimeout(6000)
    p.on('dialog',d=>d.accept())
    p.on('pageerror',e=>failures.push(e.message))
    await p.route('**/*',async r=>{
      const url=new URL(r.request().url())
      if(url.origin!==new URL(base).origin)return r.abort()
      if(url.pathname!=='/api/ai/chat')return r.continue()
      const {question,context}=r.request().postDataJSON()
      const data=JSON.parse(context)
      let answer
      if(data.paragraphs){
        parts.push({question,context})
        const sources=data.paragraphs.slice(0,2).map(({id,text})=>({id,quote:text.slice(0,9)}))
        answer=JSON.stringify({findings:[{issue:'Check the terms together.',score:4,sources}]})
      }else{
        const [,from,to]=question.match(/from (\w+) to (\w+) for /)
        pairs.push([from,to,data.passage])
        answer=samples[to]+' 140'
      }
      if(slow)await new Promise(resolve=>setTimeout(resolve,250))
      await r.fulfill({json:{answer}}).catch(()=>{})
    })
    const click=s=>p.click(s)
    await p.goto(base+'translate')
    await p.waitForSelector('#work-lang')
    const languages=await p.locator('#work-lang option').allTextContents()
    assert.deepEqual(languages,Object.keys(samples).slice(0,-1))
    for(const lang of languages){
      for(const direction of ['From English','To English']){
        const [from,to]=direction==='From English'?['English',lang]:[lang,'English']
        await p.selectOption('#work-lang',lang)
        await p.selectOption('#work-direction',direction)
        await p.fill('#work-paste',samples[from]+' 140')
        await click('#work-start')
        await p.check('#work-consent')
        await click('#work-ai')
        await p.waitForFunction(()=>document.querySelector('#work-ai-status').textContent.includes('Check each paragraph'))
        assert.deepEqual(pairs.at(-1),[from,to,samples[from]+' 140'])
        assert.equal(await p.inputValue('[data-target="0"]'),samples[to]+' 140')
        await click('#work-new')
      }
    }
    assert.equal(pairs.length,24)
    await p.goto(base+'contract')
    await p.fill('#work-paste',Array.from({length:100},(_,i)=>'Section '+i+' · '+('Fictional notice. '.repeat(40))).join('\n'))
    await click('#work-start')
    await click('#agreement>details>summary')
    await click('#agreement-preview>summary')
    await p.check('#agreement-consent')
    await click('#agreement-send')
    await p.waitForSelector('#agreement-report h3')
    assert.equal(parts.length,4)
    assert(parts.at(-1).question.includes('Compare these excerpts'))
    assert(parts.every(x=>x.context.length<=30000))
    const ids=parts.slice(0,-1).flatMap(x=>JSON.parse(x.context).paragraphs.map(o=>o.id))
    assert.deepEqual(ids,Array.from({length:100},(_,i)=>i+1))
    assert.equal(await p.locator('#agreement-report b').count(),4)
    await click('#agreement-preview>summary')
    slow=true
    await p.check('#agreement-consent')
    await click('#agreement-send')
    await click('#agreement-stop')
    await p.waitForFunction(()=>document.querySelector('#agreement-preview [role=status]').textContent.includes('Stopped'))
    assert.equal(await p.locator('#agreement-report b').count(),4)
    assert(parts.length<=5)
    assert.deepEqual(failures,[])
    console.log('24 simulated directions, 100 sections, source coverage, comparison and cancellation passed')
  }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
