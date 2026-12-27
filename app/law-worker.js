// Public metadata only. Stream the pack in batches and retain compact columns.
let data,topics,dates,partitions,titles,names,files,groups,cnrs,refs,judgeInfo,last
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[.']/g,'').replace(/[^\p{L}\p{M}\d]+/gu,' ').trim()
const compact=s=>norm(s).replaceAll(' ','')
const tokens=s=>s.split(' ').filter(Boolean)
const common=new Set(tokens('the a and in v vs versus of or to on for from by with other others anr ors an mr mrs ltd limited state union india government delhi petitioner respondent court cases case judgments judgement judgment order orders me my about where which are can is was what have has how i find show for related law rulings decisions matters'))
const words=s=>tokens(norm(s)).filter(w=>!common.has(w))
const proper=s=>[...new Set(words(s).filter(w=>w.length>2&&!/\d/.test(w)))]
const titleIndex=[]
const normalized=i=>titleIndex[i]??=norm(titles[i])
const prefix=i=>data.partitions[partitions[i]]
const caseNumber=s=>s.includes(' of ')?s.slice(0,s.indexOf(' of ')):''
const stamp=s=>Number(s.replaceAll('-',''))
function row(i){
  const [region,path]=prefix(i),s=String(dates[i])
  return [region,s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6),titles[i],
    refs[i]?.[0]??caseNumber(titles[i]),refs[i]?.[1]||'',cnrs[i],data.judges[names[i]],
    path+files[i],data.groups[groups[i]][0].map(id=>data.labels[id])]
}
function find(key){
  if(!key)return -1
  const i=files.indexOf(key.slice(key.lastIndexOf('/')+1))
  return i>=0&&prefix(i)[1]+files[i]===key?i:-1
}
async function load({bytes,map,prior=[]}){
  topics=Object.fromEntries(Object.entries(map).map(([name,aliases])=>[name,[name,...aliases].map(norm)]))
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const decoder=new TextDecoder(),stats={},saved=new Set(prior),restored={}
  let pending='',i=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    const lines=(pending+decoder.decode(value,{stream:true})).split('\n')
    pending=lines.pop()
    for(const line of lines){
      if(!data){
        data=JSON.parse(line)
        if(data.version!==2||!data.total||data.partitions.length>256)throw Error()
        const n=data.total
        dates=new Uint32Array(n)
        names=new Uint32Array(n)
        partitions=new Uint8Array(n)
        groups=new Uint32Array(n)
        titles=new Array(n)
        files=new Array(n)
        cnrs=new Array(n)
        refs=new Array(n)
        judgeInfo=data.judges.map(s=>[norm(s),s?s.split(/,\s*(?!CHIEF JUSTICE)/i).length:0])
        continue
      }
      for(const [part,date,title,cnr,person,file,group,cite,neutral] of JSON.parse(line)){
        const [court,path]=data.partitions[part]
        partitions[i]=part
        dates[i]=stamp(date)
        names[i]=person
        groups[i]=group
        titles[i]=title
        files[i]=file
        cnrs[i]=cnr
        if(court==='India')refs[i]=[cite,neutral,compact(cite),compact(neutral)]
        const summary=stats[court]??={count:0,newest:date,oldest:date,tagged:0}
        summary.count++
        summary.oldest=date
        if(data.groups[group][0].length)summary.tagged++
        if(saved.size&&saved.has(path+file)){restored[path+file]=date;saved.delete(path+file)}
        i++
      }
    }
  }
  if(pending||i!==data.total)throw Error()
  postMessage({ready:true,model:{labels:data.labels,vocab:data.vocab,neighbors:data.neighbors},stats,checked:data.checked,total:i,dates:restored})
}

// Compute once per distinct set of terms, not per document. Nearby terms
// are learned from shared metadata contexts. A direct match always ranks higher.
function meaning(q,base,expand){
  const phrase=' '+norm(q)+' ',weights=new Float32Array(data.vocab.length)
  const ids=base?base[1]:data.vocab.flatMap((t,i)=>phrase.includes(' '+norm(t)+' ')?[i]:[])
  const labels=base?base[0]:data.labels.flatMap((t,i)=>topics[t]?.some(a=>phrase.includes(' '+a+' '))?[i]:[])
  const nearby=new Set()
  for(const id of ids){
    weights[id]=1
    if(!expand)continue
    for(const [j,score] of data.neighbors[id]){
      if(score<.8||ids.includes(j))continue
      weights[j]=Math.max(weights[j],score*.55)
      nearby.add(data.vocab[j])
    }
  }
  const scores=data.groups.map(([tags,terms])=>{
    const shared=labels.filter(t=>tags.includes(t)).length
    // A known legal question must keep all of its topics. Terms that
    // co-occur with bail (e.g. police) are not alone evidence of a bail case.
    if(!base&&labels.length&&shared!==labels.length)return 0
    const match=terms.reduce((sum,t)=>sum+weights[t],0)
    return (match+shared*.8)/Math.sqrt((terms.length+tags.length||1)*(ids.length+labels.length||1))
  })
  const reasons=expand&&!base?data.groups.map(([,terms])=>
    terms.filter(i=>weights[i]).map(i=>data.vocab[i])):null
  return {scores,reasons,concepts:labels.map(i=>data.labels[i]),nearby:[...nearby].slice(0,4)}
}
function citationScore(i,key,upper,caseRef){
  const sc=refs[i]
  if(cnrs[i]===upper||sc&&(sc[2]===key||sc[3]===key))return 50
  if(cnrs[i].includes(upper)||sc&&(sc[2].includes(key)||sc[3].includes(key)))return 20
  if(!sc&&caseRef){
    const number=compact(caseNumber(titles[i]))
    if(number.includes(key))return number===key?50:20
  }
  return 0
}
function rank({q,mode,court,bench,judge,size,from,to,related,open}){
  const hits=[],terms=words(q),key=compact(q),literal=tokens(norm(q)),judges=tokens(norm(judge))
  const party=literal.filter(t=>!['v','vs','versus'].includes(t))
  const base=find(related),exact=find(open)
  const near=base>=0?proper(titles[base]):[]
  const semantic=base>=0||mode==='semantic'||mode==='smart'&&q.trim()
  const {scores,reasons,concepts,nearby}=semantic?meaning(q,base>=0?data.groups[groups[base]]:null,mode==='semantic'||base>=0):{concepts:[],nearby:[]}
  const score=new Float32Array(data.total)
  const allowed=data.partitions.map(([region,path])=>(!court||region===court)&&(!bench||path.endsWith('bench='+bench+'/')))
  const people=judgeInfo.map(([text,n])=>(!size||(size==='3'?n>=3:n===Number(size)))&&judges.every(t=>text.includes(t)))
  const start=stamp(from),end=stamp(to),upper=key.toUpperCase()
  const needle=mode==='smart'&&terms.length?terms:literal
  const reference=/^(?:[a-z]{4}[a-z0-9]{2}\d{10}|\d{4}(?:insc|(?:supp)?\d+scr)\d+)$/.test(key)
  const caseRef=!reference&&(mode==='citation'||/\d/.test(key))
  const checkRefs=mode==='citation'||/\d/.test(key)
  const keywords=!related&&key&&['smart','keyword'].includes(mode)
  const tagText=keywords?data.groups.map(([tags])=>tags.map(id=>data.labels[id].toLowerCase()).join(' ')):null
  if(open)return {hits:exact<0?[]:[exact],concepts,nearby}
  if(related&&base<0||q.trim()&&!key&&!related)return {hits,concepts,nearby}
  // Rare title words help find other orders concerning the same party.
  const uncommon=near.map(word=>{
    let n=0
    for(let i=0;i<data.total&&n<data.total*.02;i++)if(normalized(i).includes(word))n++
    return [word,n]
  }).filter(([,n])=>n&&n<data.total*.02)
  for(let i=0;i<data.total;i++){
    if(!allowed[partitions[i]]||!people[names[i]]||dates[i]<start||end&&dates[i]>end)continue
    let relevance=0
    if(related){
      if(i===base)continue
      relevance=10*scores[groups[i]]
      for(const [word,n] of uncommon)if(normalized(i).includes(word))relevance+=Math.log(data.total/n)
      if(!relevance)continue
    }else if(key){
      if(mode==='party'){
        if(!party.length||!party.every(t=>normalized(i).includes(t)))continue
      }else if(mode==='semantic'){
        relevance=scores[groups[i]]
        if(!relevance)continue
      }else{
        if(checkRefs)relevance=citationScore(i,key,upper,caseRef)
        if(!relevance){
          if(mode==='citation'||reference)continue
          const text=normalized(i),person=judgeInfo[names[i]][0],tags=tagText[groups[i]]
          const literalMatch=needle.every(t=>text.includes(t)||person.includes(t)||tags.includes(t))
          const hint=scores?.[groups[i]]||0
          if(!literalMatch&&!hint)continue
          relevance=(literalMatch?10:0)+hint*5
        }
      }
    }
    score[i]=relevance
    hits.push(i)
  }
  if(related||key&&mode!=='party')hits.sort((a,b)=>score[b]-score[a]||a-b)
  return {hits,concepts,nearby,reasons}
}
function search({id,page=0,...params}){
  const key=JSON.stringify(params)
  if(last?.key!==key)last={key,...rank(params)}
  const {hits,concepts,nearby}=last,start=page*20
  const rows=hits.slice(start,start+20).map(i=>{
    const record=row(i)
    if(last.reasons)record.push(last.reasons[groups[i]])
    return record
  })
  postMessage({id,count:hits.length,concepts,nearby,rows})
}
// Broad search can match substrings. Citation checks require exact references.
function check({checks,id}){
  const requested=new Map(checks.slice(0,60).map(citation=>[compact(citation),{citation,total:0,matches:[]}]))
  requested.delete('')
  const caseRefs=[...requested.keys()].some(k=>!/^([a-z]{4}[a-z0-9]{2}\d{10}|\d{4}(insc|supp|\d+scr))/.test(k))
  for(let i=0;i<data.total;i++){
    const sc=refs[i],cnr=cnrs[i].toLowerCase()
    const add=ref=>{
      const hit=ref&&requested.get(ref)
      if(!hit)return
      hit.total++
      if(hit.total<=8)hit.matches.push(row(i))
    }
    add(cnr)
    if(sc){add(sc[2]);add(sc[3])}
    else if(caseRefs)add(compact(caseNumber(titles[i])))
  }
  postMessage({checks:[...requested.values()],id})
}
self.onmessage=async({data})=>{
  try{
    if(data.file)await archive(data)
    else if(data.bytes)await load(data)
    else if(data.checks)check(data)
    else search(data)
  }catch{postMessage({error:true})}
}

// A freshly requested partition runs in a separate worker. Switching back to
// the verified pack does not require downloading or decoding it again.
async function archive({file,path,region,model,map}){
  const sc=region==='India',seen=new Set(),rows=[]
  const {parquetMetadata,parquetReadObjects}=self.archiveReader
  const metadata=parquetMetadata(file)
  if(metadata.num_rows>400000n)throw Error()
  const columns=['title','judge','decision_date','cnr','description',...(sc?['path','citation','case_id']:['pdf_link'])]
  const available=new Set(metadata.schema.map(c=>c.name))
  topics=Object.fromEntries(Object.entries(map).map(([name,a])=>[name,[name,...a].map(norm)]))
  const clean=s=>String(s??'').replace(/\s+/g,' ').trim()
  const labels=new Map(),vocab=new Map(),sets=new Map(),people=new Map()
  model.labels.forEach((name,i)=>topics[name].forEach(t=>labels.set(t,i)))
  model.vocab.forEach((t,i)=>vocab.set(norm(t),i))
  const matches=new RegExp('\\b(?:'+[...vocab.keys()].sort((a,b)=>b.length-a.length).join('|')+')\\b','g')
  data={...model,groups:[],partitions:[[region,path+(sc?'/english/':'/')]]}
  const total=Number(metadata.num_rows)
  for(let start=0;start<total;start+=8192){
    const batch=await parquetReadObjects({file,metadata,columns:columns.filter(c=>available.has(c)),rowStart:start,rowEnd:Math.min(total,start+8192)})
    for(const r of batch){
      const title=clean(r.title),cnr=clean(r.cnr).toUpperCase()
      const day=r.decision_date instanceof Date?r.decision_date.toISOString().slice(0,10):
        clean(r.decision_date).slice(0,10).replace(/^(\d\d)-(\d\d)-(\d{4})$/,'$3-$2-$1')
      const pdf=sc?clean(r.path)+'_EN.pdf':clean(r.pdf_link).split('/').pop()
      if(!title||!cnr||!/^[-A-Za-z0-9_]{1,96}\.pdf$/.test(pdf)||seen.has(pdf)||
        !/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||sc&&!r.path)continue
      seen.add(pdf)
      const judge=clean(r.judge).replace(/(?:HON['’]?BLE\s+)?(?:(?:MR|MS|MRS)\.?\s+)?JUSTICE\s+/gi,'')
      if(!people.has(judge))people.set(judge,people.size)
      const words=[...new Set(norm(title+' '+clean(r.description)).match(matches)||[])].sort()
      const k=words.join('|')
      if(!sets.has(k)){
        sets.set(k,sets.size)
        data.groups.push([[...new Set(words.filter(t=>labels.has(t)).map(t=>labels.get(t)))],words.map(t=>vocab.get(t))])
      }
      const cite=clean(r.citation),id=clean(r.case_id)
      rows.push([stamp(day),title,cnr,people.get(judge),pdf,sets.get(k),sc?[cite,id,compact(cite),compact(id)]:null])
    }
  }
  if(!rows.length)throw Error()
  rows.sort((a,b)=>b[0]-a[0])
  data.total=rows.length
  data.judges=[...people.keys()]
  judgeInfo=data.judges.map(s=>[norm(s),s?s.split(/,\s*(?!CHIEF JUSTICE)/i).length:0])
  partitions=new Uint8Array(rows.length)
  dates=[];titles=[];cnrs=[];names=[];files=[];groups=[];refs=[]
  rows.forEach((r,i)=>{[dates[i],titles[i],cnrs[i],names[i],files[i],groups[i],refs[i]]=r})
  postMessage({archive:true,total:rows.length,excluded:total-rows.length,first:row(rows.length-1)[1],last:row(0)[1]})
}
