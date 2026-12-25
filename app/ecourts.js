// Parse only the fields a lawyer can review. Do not infer dates from the case history.
const label=/\b(?:CNR(?:\s*(?:number|no\.?))?|registration (?:number|no\.?)|case (?:number|no\.?)|stage of (?:the )?case|case stage|next (?:date of )?hearing(?: date)?|court (?:number|no\.?) and judge|court name|court complex|filing (?:number|date)|registration date|first hearing date|decision date|nature of disposal|case type|petitioner and advocate|respondent and advocate)\b/gi
export const courtId=s=>String(s||'').replace(/[\s-]/g,'').toUpperCase()
// Unlike CNR formatting, punctuation can distinguish two case numbers.
const numberId=s=>String(s||'').replace(/\s/g,'').toUpperCase()
const months='january february march april may june july august september october november december'.split(' ')
function parseDate(raw){
  const clean=raw.replace(/(\d)(?:st|nd|rd|th)\b/gi,'$1').trim()
  const iso=clean.match(/^(\d{4})-(\d\d)-(\d\d)\b/)
  const dmy=clean.match(/^(\d{1,2})[ ./-]+([A-Za-z]+|\d{1,2})[ ./,-]+(\d{4})\b/)
  if(!iso&&!dmy)return ''
  const [year,month,day]=iso?iso.slice(1):dmy.slice(1).reverse()
  const name=month.toLowerCase()
  const m=Number(month)||months.findIndex(full=>name===full||name===full.slice(0,3)||name==='sept'&&full==='september')+1
  const date=new Date(Date.UTC(+year,m-1,+day))
  return m&&date.getUTCMonth()===m-1&&date.getUTCDate()===+day?date.toISOString().slice(0,10):''
}
export function parseStatus(text){
  if(String(text).length>150000)throw Error('Result too long. Paste only the status of one case.')
  const block=String(text).replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ')
  const labels=[...block.matchAll(label)]
  const rows=labels.map((m,i)=>{
    const key=m[0]
    const raw=block.slice(m.index+key.length,labels[i+1]?.index)
    // An empty stage must not consume a heading from the following row.
    const cell=/stage/i.test(key)?raw.split('\n',1)[0]:raw
    const value=cell.replace(/^[\s:–.-]+/,'').split(/[\n\t]/,1)[0].trim()
    return [key,value.slice(0,180)]
  })
  const values=pattern=>rows.filter(([k,v])=>v&&pattern.test(k)).map(([,v])=>v)
  const ids=values(/^cnr/i).map(v=>v.match(/^([a-z]{4}[\s-]*\d{2}[\s-]*\d{6}[\s-]*\d{4})\b/i)?.[1]).filter(Boolean).map(courtId)
  const numbers=values(/^(registration (?:number|no)|case (?:number|no))/i).filter(v=>/\d/.test(v)&&!/^enter /i.test(v))
  const dates=values(/^next/i).map(parseDate).filter(Boolean)
  if(new Set(ids).size>1||new Set(dates).size>1||new Set(numbers.map(numberId)).size>1)throw Error('Multiple results found. Open a single case or paste its case status only.')
  const single=pattern=>{
    const unique=[...new Set(values(pattern))]
    if(unique.length>1)throw Error('Conflicting case details. Paste one current status without case history.')
    return unique[0]||''
  }
  return {cnr:ids[0],number:numbers[0]||'',stage:single(/stage/i),date:dates[0]||'',bench:single(/and judge/i),court:single(/^court name/i)}
}
export function verifyMatch(data,expected){
  const cnr=courtId(expected.cnr),number=numberId(expected.number)
  if(!data.cnr&&!data.number)throw Error('No case identifier found. Open one result or enter the details manually.')
  if(cnr&&cnr!==data.cnr)throw Error('CNRs differ or the result is missing a CNR. Check the result.')
  if(number&&(!cnr||data.number)&&number!==numberId(data.number))throw Error('Case numbers differ or the result is missing a number. Check the result before editing the case number manually.')
}
