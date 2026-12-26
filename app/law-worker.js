// Public data only. Keep decompression, normalization and ranking off the UI thread.
let rows,fields,topics,lookup,frequency
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[.']/g,'').replace(/[^\p{L}\p{M}\d]+/gu,' ').trim()
const compact=s=>norm(s).replaceAll(' ','')
const tokens=s=>s.split(' ').filter(Boolean)
const common=new Set(tokens('the a and in v vs versus of or to on for from by with other others anr ors an mr mrs ltd limited state union india government delhi petitioner respondent court cases case judgments judgement judgment order orders me my about where which are can is was what have has how i find show for related law rulings decisions matters'))
const words=s=>tokens(norm(s)).filter(w=>!common.has(w))
const proper=s=>[...new Set(words(s).filter(w=>w.length>2&&!/\d/.test(w)))]
function concepts(text){
  const key=' '+norm(text)+' '
  return Object.keys(topics).filter(k=>topics[k].some(alias=>key.includes(' '+alias+' ')))
}
async function load({bytes,map,prior=[]}){
  topics=Object.fromEntries(Object.entries(map).map(([name,aliases])=>[name,[name,...aliases].map(norm)]))
  const compressed=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const data=await new Response(compressed).json()
  rows=data.rows
  const stats={}
  frequency=new Map()
  lookup=new Map()
  fields=rows.map(([court,date,title,cite,neutral,cnr,judge,path,tags],i)=>{
    const summary=stats[court]??={count:0,newest:date,oldest:date,tagged:0}
    summary.count++
    summary.oldest=date
    if(tags.length)summary.tagged++
    lookup.set(path,i)
    for(const t of proper(title))frequency.set(t,(frequency.get(t)||0)+1)
    return {title:norm(title),cite:[cite,neutral,cnr].map(compact),judge:norm(judge),names:judge?judge.split(/,\s*(?!CHIEF JUSTICE)/i).length:0}
  })
  const dates=Object.fromEntries(prior.map(key=>[key,rows[lookup.get(key)]?.[1]]))
  postMessage({ready:true,stats,checked:data.checked,total:rows.length,dates})
}
function search({id,q,mode,court,judge,size,from,to,page=0,related,open}){
  const hits=[],terms=words(q),key=compact(q),literal=tokens(norm(q)),judges=tokens(norm(judge))
  const party=literal.filter(t=>!['v','vs','versus'].includes(t))
  const conceptsFound=mode==='smart'?concepts(q):[]
  const base=rows[lookup.get(related)]
  const near=base?proper(base[2]).filter(t=>frequency.get(t)<rows.length*.02):[]
  const exact=lookup.get(open)
  for(let i=0;i<rows.length;i++){
    if(open&&i!==exact)continue
    const [region,date,,,,,,path,tags]=rows[i],r=fields[i]
    if(court&&court!==region||from&&date<from||to&&date>to||
      size&&(size==='3'?r.names<3:r.names!==Number(size))||judges.some(t=>!r.judge.includes(t)))continue
    let score=0
    if(base){
      if(path===related)continue
      const shared=base[8].filter(t=>tags.includes(t)).length
      const names=near.length?proper(r.title).filter(t=>near.includes(t)):[]
      if(!shared&&!names.length)continue
      score=shared*10/(tags.length+base[8].length||1)+names.reduce((s,t)=>s+Math.log(rows.length/frequency.get(t)),0)
    }else if(q.trim()){
      if(!key)continue
      const citation=r.cite.some(c=>c.includes(key))
      if(mode==='citation'){
        if(!citation)continue
        score=r.cite.includes(key)?30:5
      }else if(mode==='party'){
        if(!party.length||!party.every(t=>r.title.includes(t)))continue
        score=1
      }else if(citation){
        score=r.cite.includes(key)?50:20
      }else{
        const needle=mode==='smart'&&terms.length?terms:literal
        const matches=needle.filter(t=>r.title.includes(t)||r.judge.includes(t)||tags.some(tag=>tag.toLowerCase().includes(t))).length
        const shared=conceptsFound.filter(t=>tags.includes(t))
        if(matches!==needle.length&&(!shared.length||shared.length!==conceptsFound.length))continue
        score=10*matches/needle.length+shared.length*3
      }
    }
    hits.push([i,score])
  }
  if(q||related)hits.sort((a,b)=>b[1]-a[1]||a[0]-b[0])
  const start=page*20
  postMessage({id,count:hits.length,concepts:conceptsFound,rows:hits.slice(start,start+20).map(([i])=>rows[i])})
}
// A broad search may return substrings. Never use those to confirm a citation.
function check({checks,id}){
  const requested=new Map(checks.slice(0,60).map(citation=>[compact(citation),{citation,total:0,matches:[]}]))
  requested.delete('')
  for(let i=0;i<rows.length;i++){
    for(const ref of fields[i].cite){
      const hit=ref&&requested.get(ref)
      if(!hit)continue
      hit.total++
      if(hit.total<=8)hit.matches.push(rows[i])
    }
  }
  postMessage({checks:[...requested.values()],id})
}
self.onmessage=async({data})=>{
  try{
    if(data.bytes)await load(data)
    else if(data.checks)check(data)
    else search(data)
  }catch{postMessage({error:true})}
}
