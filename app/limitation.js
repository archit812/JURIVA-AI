// India Code, Limitation Act 1963, Schedule pp. 11–12.
// Presets propose a base period only. Applicability and exclusions need review.
export const rules=[
  {id:'116a',article:'116(a)',label:'CPC appeal to a High Court',days:90},
  {id:'116b',article:'116(b)',label:'CPC appeal to a court other than a High Court',days:30},
  {id:'117',article:'117',label:'Appeal within the same High Court',days:30},
  {id:'124',article:'124',label:'Review of judgment outside the Supreme Court',days:30}
]
const dayMs=86400000
function parse(value){
  const n=Date.parse(value+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'0001-01-01'||!Number.isFinite(n)||key(n)!==value)
    throw Error('Enter valid dates in YYYY-MM-DD format.')
  return n
}
function key(ms){
  const date=new Date(ms)
  if(!Number.isFinite(ms)||date.getUTCFullYear()>9999||date.getUTCFullYear()<1)
    throw Error('The calculated date is out of range.')
  return date.toISOString().slice(0,10)
}
export function dates(text=''){
  const values=[...new Set(text.trim().split(/[\s,]+/).filter(Boolean))].sort()
  for(const day of values)parse(day)
  return values
}
export function calendar(holidays,openings){
  const closed=dates(holidays),open=dates(openings)
  const set=new Set(closed)
  const conflict=open.find(d=>set.has(d))
  if(conflict)throw Error(conflict+' cannot be both open and closed.')
  return {holidays:closed.join(', '),openings:open.join(', ')}
}
function anniversary(start,months){
  const end=new Date(start)
  const day=end.getUTCDate()
  end.setUTCMonth(end.getUTCMonth()+months+1,0)
  end.setUTCDate(Math.min(day,end.getUTCDate()))
  return +end
}

export function calculate(data){
  const rule=rules.find(r=>r.id===data.rule)
  if(data.rule&&data.rule!=='manual'&&!rule)throw Error('Select a supported proceeding or use a manual period.')
  const start=parse(data.start),include=data.first==='include'
  const count=Number(data.days),unit=data.unit||'days'
  const max={days:36500,working:36500,months:1200,years:100}
  if(!Object.hasOwn(max,unit)||!Number.isInteger(count)||count<1||count>max[unit])
    throw Error('Enter a positive whole period of up to 100 years, 1,200 months or 36,500 days.')
  if(rule&&(include||unit!=='days'||count!==rule.days))throw Error('Check the proposed rule or select a manual period.')
  const {holidays,openings}=calendar(data.holidays,data.openings)
  const closedDates=new Set(dates(holidays)),openDates=new Set(dates(openings))
  const closed=ms=>{
    const d=key(ms),weekday=new Date(ms).getUTCDay()
    return closedDates.has(d)||(!openDates.has(d)&&((data.weekends&&[0,6].includes(weekday))||(data.sundays&&weekday===0)))
  }
  const offset=include?0:dayMs
  let a,b
  if(data.copyFrom||data.copyTo){
    if(!data.copyFrom||!data.copyTo)throw Error('Enter both ends of the confirmed copy exclusion.')
    a=parse(data.copyFrom)
    b=parse(data.copyTo)
    if(a<start||b<a)throw Error('Check the copy interval against the starting date.')
  }
  function countWorking(exclude){
    let ms=start+offset,remaining=count
    while(true){
      if(exclude&&ms>=a&&ms<=b)ms=b+dayMs
      if(!closed(ms)&&--remaining===0)return ms
      ms+=dayMs
    }
  }
  const base=unit==='working'?countWorking(false):unit==='days'?start+offset+(count-1)*dayMs:
    anniversary(start,count*(unit==='years'?12:1))-(include?dayMs:0)
  const initial=key(base)
  let end=base
  if(a!==undefined){
    if(a>base)throw Error('The exclusion starts after the base date. Review the trigger and period.')
    // The lawyer supplies the eligible inclusive interval, not raw application
    // and delivery dates. Never count an excluded trigger or closure twice.
    const days=Math.max(0,(b-Math.max(start+offset,a))/dayMs+1)
    end=unit==='working'?countWorking(true):base+days*dayMs
  }
  const adjusted=key(end),skipped=[]
  if(data.roll)while(closed(end)){
    skipped.push(key(end))
    end+=dayMs
  }
  const result=key(end),usesCalendar=unit==='working'||data.roll
  const audit=[
    rule&&'India · Limitation Act, 1963 · Article '+rule.article+' · '+rule.label,
    'Start · '+data.start+' ('+(include?'included':'excluded')+')',
    'Period · '+count+' '+({working:'working day',days:'calendar day',months:'calendar month',years:'calendar year'})[unit]+(count===1?'':'s'),
    (unit==='months'||unit==='years')&&'Use the matching day or the last day of the target month, then subtract one day if the start is included.',
    'Unadjusted date · '+initial,
    a!==undefined?'Confirmed copy interval · '+data.copyFrom+' to '+data.copyTo+' inclusive. After exclusion · '+adjusted:'No copy interval excluded.',
    usesCalendar&&'Weekly closures · '+(data.weekends?'Saturday and Sunday':data.sundays?'Sunday':'None'),
    usesCalendar&&'Entered closure dates · '+(holidays||'None'),
    usesCalendar&&openings&&'Special openings · '+openings,
    data.roll?'Move a closed final day forward.':'No final-day adjustment.',
    skipped.length&&'Skipped · '+skipped.join(', '),
    'Proposed date · '+result,
    data.basis&&'Basis · '+data.basis
  ].filter(Boolean).join('\n')
  return {result,audit}
}
