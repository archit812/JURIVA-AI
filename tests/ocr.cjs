const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const samples={eng:'delivery evidence',hin:'भारत सरकार',mar:'महाराष्ट्र शासन',ben:'বাংলাদেশ সরকার',guj:'ગુજરાત સરકાર',tam:'தமிழ் அரசு',tel:'తెలుగు భాష'}
async function main(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    const p=await browser.newPage()
    const remote=[]
    p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:5184/'))remote.push(r.url())})
    p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))})
    await p.goto('http://127.0.0.1:5184/?demo=1&ui=desk#cases')
    let failed=0
    for(const [lang,text] of Object.entries(samples)){
      const row=await p.evaluate(async({lang,text})=>{
        const {recognize}=await import('/document-engine.js')
        const el=document.createElement('canvas')
        el.width=1200;el.height=210
        const g=el.getContext('2d')
        g.fillStyle='white';g.fillRect(0,0,1200,210)
        g.fillStyle='black';g.font='72px sans-serif';g.fillText(text,65,132)
        return recognize(el.toDataURL(),lang,new AbortController().signal)
      },{lang,text})
      console.log(lang,row.text,row.confidence)
      assert(row.regions.length>0&&row.confidence>=0&&row.confidence<=100)
      // Some trained models add optional join controls. Never strip these from the stored source.
      if(row.text.normalize().replace(/[\u200c\u200d]/g,'')!==text.normalize())failed++
    }
    assert.deepEqual(remote,[])
    assert.equal(failed,0)
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
