import {native,invoke} from './native.js'
import {personal} from './recovery.js'
import {shift} from './diary.js'

const origin='https://delhihighcourt.nic.in'
export const indiaDay=(now=Date.now())=>new Date(now+19800000).toISOString().slice(0,10)
export const delhi=c=>/^(?:delhi high court|high court of delhi|dhc)(?:,? (?:at )?new delhi)?$/i.test((c.court||'').trim().replace(/\s+/g,' '))
export const automatic=c=>delhi(c)&&c.courtFeed==='delhi'
export const following=c=>!c.archived&&(automatic(c)||!!c.watchUrl)
export const available=()=>native&&personal()&&!document.documentElement.hidden
const key=c=>JSON.stringify([c.court,c.cnr,c.number,c.watchUrl,automatic(c)])
const asDate=s=>{
  const m=s?.match(/^(\d\d)[./-](\d\d)[./-](20\d\d)$/)
  if(!m)return ''
  const day=m[3]+'-'+m[2]+'-'+m[1]
  return Number.isFinite(Date.parse(day))&&shift(day,0)===day?day:''
}

// Read only the published date and local PDF path. Never load external
// markup, scripts, embedded images, query strings or off-site links.
export function publications(html,today=indiaDay()){
  const files=new Map()
  for(const row of html.split(/<\/tr\s*>/i)){
    const date=asDate(row.match(/<td\b[^>]*\bview-field-date-table-column\b[^>]*>\s*([\d-]+)\s*</i)?.[1])
    if(!date||date<today||date>shift(today,7))continue
    const path=row.match(/<a\s[^>]*?href=["'](\/files\/20\d\d-\d\d\/cause-list\/[a-z0-9_.()-]{1,200}\.pdf)["']/i)?.[1]
    if(path&&!path.includes('..'))files.set(path,{url:origin+path,date})
  }
  return [...files.values()].sort((a,b)=>a.date.localeCompare(b.date))
}

export function boardRooms(data){
  const rooms=new Map()
  for(let n=1;n<=60;n++){
    const item=data?.all_courts?.[n]
    if(typeof item!=='string'&&!Number.isInteger(item))continue
    const value=String(item).trim().toUpperCase()
    if(!/^(?:\*|X|[A-Z]?\d{1,5}[A-Z]?)$/.test(value))continue
    rooms.set(n>51?'R'+(n-51):String(n),value)
  }
  if(!rooms.size)throw Error('No readable board data.')
  return rooms
}
export const roomKey=room=>String(room||'').toUpperCase().replace(/^(?:COURT(?:ROOM)?|ROOM)\s*(?:NO\.?)?\s*/,'').replace(/[\s-]/g,'')
export const freshBoard=(board,now=Date.now())=>board&&board.at<=now&&now-board.at<90000&&indiaDay(board.at)===indiaDay(now)
async function feed(source){
  return new TextDecoder().decode(new Uint8Array(await invoke('court_feed',{source})))
}
export async function fetchBoard(){
  const at=Date.now()
  const rooms=boardRooms(JSON.parse(await feed('delhi-board')))
  return {at,rooms}
}

const escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
export function identifiers(c){
  const patterns=[]
  const cnr=String(c.cnr||'').toUpperCase().replace(/[-\s]/g,'')
  if(/^[A-Z]{4}\d{12}$/.test(cnr))patterns.push([...cnr].join('[ -]*'))
  const number=String(c.number||'').toUpperCase().trim().replace(/\s+/g,' ')
  if(number.length<=240&&/\d/.test(number)&&/[A-Z/]/.test(number)){
    const pieces=number.match(/^([A-Z][A-Z .()&-]*[A-Z.)])(?:\s*-\s*|\s+)(\d+\s*\/\s*\d{2,4})$/)
    const spaced=s=>escapeRE(s.replace(/ *\/ */g,'/')).replace(/\s+/g,' *').replace(/\//g,' */ *')
    patterns.push(pieces?spaced(pieces[1])+'(?: *- *| +)'+spaced(pieces[2].replace(/\s/g,'')):spaced(number))
  }
  if(!patterns.length)throw Error('Add a CNR or a complete case number before following.')
  return new RegExp('(?:^|[^A-Z0-9/])('+patterns.join('|')+')(?=$|[^A-Z0-9/])','i')
}

// Suggestions are intentionally sparse. A room heading applies only to
// subsequent entries on its own page. Never infer a hearing time from prose.
export function findListings(c,pages,file){
  const pattern=identifiers(c),found=[]
  for(const [index,page] of pages.entries()){
    let room=''
    for(const raw of page.split(/\r?\n/)){
      const line=raw.trim().replace(/\s+/g,' ')
      if(!line)continue
      const heading=line.match(/^(?:COURT(?: ROOM)?\s*(?:NO\.?)?\s*[:.-]?\s*(\d{1,3})\b|(R\s*-\s*\d)\b)/i)
      if(heading)room=roomKey(heading[1]||heading[2])
      if(!/\d/.test(line))continue
      const match=pattern.exec(line)
      if(!match)continue
      const start=match.index+match[0].length-match[1].length
      const prefix=line.slice(0,start).trim()
      const itemNumber=prefix.match(/^(?:ITEM\s*(?:NO\.?)?\s*)?([A-Z]?\d{1,4}[A-Z]?)[.):]?$/i)?.[1]||''
      const direct=line.match(/\b(?:COURT(?: ROOM)?|ROOM)\s*(?:NO\.?)?\s*[:.-]?\s*(R?\d{1,3})\b/i)
      found.push({...file,page:index+1,room:direct?.[1]||room,itemNumber,
        text:line.slice(Math.max(0,start-75),start+match[1].length+120)})
      if(found.length===25)return found
    }
  }
  return found
}

async function readList(url){
  const bytes=new Uint8Array(await invoke('court_pdf',{url}))
  const pages=await invoke('read_pdf',bytes,{headers:{'x-research':'1'}})
  if(!pages.some(s=>s.trim()))throw Error('No readable text.')
  return {bytes,pages}
}
export async function previewListing(c,row){
  const {bytes,pages}=await readList(row.url)
  const rows=findListings(c,pages,{url:row.url,date:row.date})
  if(!rows.some(r=>r.page===row.page&&r.text===row.text&&r.itemNumber===row.itemNumber&&r.room===row.room))return null
  return invoke('page_image',bytes,{headers:{'x-page':String(row.page)}})
}
const snapshots=new Map()
export function snapshot(c){
  const result=snapshots.get(c.id)
  return following(c)&&result?.key===key(c)?result:null
}
export function clearSnapshot(id){snapshots.delete(id)}
export const fresh=(result,now=Date.now())=>result&&!result.error&&result.at<=now&&now-result.at<3600000&&indiaDay(result.at)===indiaDay(now)

export async function fingerprint(rows){
  const bytes=new TextEncoder().encode(JSON.stringify(rows))
  const data=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('')
}

let checking
export function refreshLists(getCases,notify){
  if(!available())return Promise.resolve()
  if(!checking)checking=scan(getCases,notify).finally(()=>{checking=null})
  return checking
}
async function scan(getCases,notify){
  const watching=getCases().filter(following)
  const at=Date.now(),jobs=new Map(),next=new Map()
  for(const [id] of snapshots)if(!watching.some(c=>c.id===id))snapshots.delete(id)
  let daily=[],failure=''
  if(watching.some(automatic)){
    try{
      daily=publications(await feed('delhi-index'),indiaDay(at))
      if(!daily.length)failure='No current PDFs found on the first page. Check the court index.'
    }catch{failure='Court index unavailable. Check the official list.'}
  }
  for(const c of watching){
    const files=automatic(c)?daily:[{url:c.watchUrl,date:''}]
    const result={key:key(c),at,rows:[],read:0,error:automatic(c)?failure:''}
    next.set(c.id,result)
    try{identifiers(c)}catch(e){result.error=e.message;continue}
    for(const file of files){
      if(!jobs.has(file.url))jobs.set(file.url,[])
      jobs.get(file.url).push({c,file,result})
    }
  }
  // Fetch each shared PDF once, then release its contents before the next.
  for(const [url,targets] of jobs){
    if(!available())return
    let pages
    try{pages=(await readList(url)).pages}catch{
      for(const {result} of targets)result.error='One or more PDFs could not be read. Check the official list.'
      continue
    }
    for(const {c,file,result} of targets){
      result.read++
      result.rows.push(...findListings(c,pages,file))
    }
  }
  if(!available())return
  let alerts=0,errors=0
  for(const c of getCases().filter(following)){
    const result=next.get(c.id)
    if(!result||result.key!==key(c))continue
    const prior=snapshot(c)
    result.digest=await fingerprint(result.rows)
    const reviewed=c.courtReceipt
    const previous=prior?.lastGood||reviewed
    if(result.error){
      result.lastGood=previous
      if(result.error!==prior?.error)errors++
    }else{
      result.lastGood={digest:result.digest,count:result.rows.length}
      result.missing=!result.rows.length&&!!(previous?.count||prior?.missing)
      if((result.rows.length||result.missing)&&result.digest!==previous?.digest)alerts++
    }
    snapshots.set(c.id,result)
  }
  window.dispatchEvent(new Event('juriva:court-updates'))
  if((alerts||errors)&&!document.querySelector('.court-updates'))notify([alerts&&alerts+(alerts===1?' court list change':' court list changes'),errors&&errors+(errors===1?' list check incomplete':' list checks incomplete'),'Open Court updates'].filter(Boolean).join(' · '))
}

export function monitorLists(getCases,notify){
  const run=()=>{if(available())refreshLists(getCases,notify).catch(()=>notify('Court check failed. Review the official list.'))}
  setTimeout(run,10000)
  setInterval(run,30*60000)
}
