// Stable IDs and field names are stored in case backups. Dates are civil dates.
// Each register defines its own columns, progress states and document outline.
const plan=(name,subject,when,stages,fields,output,sections)=>({
  name,subject,when,stages:stages.split('|'),fields,output,sections:sections.split('|')
})
const cash=label=>[label,'amount']
const rate=label=>[label,'percent']
export const plans={
  criminal:plan('Custody and bail log','Person or proceeding','Order or arrest date','Pending|Remanded|Bail granted|Bail refused|Released',
    {event:'Arrest or order',grounds:'Grounds and objections',terms:'Conditions and compliance'},'Bail preparation note','Custody history|Case against the applicant|Response and proposed conditions|Relief requested'),
  civil:plan('Pleading and proof table','Pleading and paragraph','Pleading date','Unanswered|Admitted|Denied|Disputed|Proved',
    {allegation:'Pleaded fact',response:'Response and paragraph',evidence:'Evidence or outstanding proof'},'Issues and evidence brief','Issues|Facts admitted or in dispute|Evidence to produce|Relief'),
  corporate:plan('Due diligence register','Clause or request','Review date','Requested|Received|Exception|Cleared',
    {party:'Responsible party',risk:'Exposure',condition:'Closing condition or remedy'},'Due diligence report','Transaction scope|Exceptions and risk allocation|Conditions to closing|Outstanding requests'),
  banking:plan('Facility analysis','Facility and borrower','Valuation date','Proposed|Active|Default|Settled',
    {principal:cash('Principal'),rate:rate('Annual simple interest %'),days:['Elapsed days','days'],year:['Day-count basis','365|360|366'],fees:cash('Fees'),paid:cash('Repaid'),security:'Security and covenants'},'Facility review','Facilities and pricing|Security and priority|Covenants and defaults|Cure steps'),
  tax:plan('Notice responses','Notice reference','Reply due','Awaiting records|Drafted|Filed|Closed',
    {issuer:'Issuing authority',period:'Assessment period',query:'Question or adjustment',reply:'Response',annexure:'Enclosure'},'Reply to notice','Taxpayer and proceeding|Preliminary submissions|Request for relief|Verification and signature'),
  ip:plan('Trademark register','Mark','Renewal due','Search pending|Potential match|Applied|Registered|Renewed|Lapsed',
    {classes:'Class and goods',number:'Application number',owner:'Proprietor',scope:'Search date, registry and scope'},'Trademark search report','Instructions and scope|Search method|Earlier marks and distinctions|Renewal instructions'),
  family:plan('Maintenance estimate','Recipient or household','Effective date','Proposed|Negotiating|Agreed|Ordered',
    {costs:cash('Monthly needs'),income:cash('Monthly income available'),paid:cash('Support already received per month'),months:['Months','months'],terms:'Proposed or agreed terms'},'Settlement proposal','Parties and background|Maintenance and payment arrangements|Property, custody and access|Unresolved terms|Signatures'),
  labour:plan('Compliance and disputes','Obligation or dispute','Action date','Open|Notice sent|Hearing|Compliant|Resolved',
    {party:'Worker or team',rule:'Policy or requirement',response:'Response and corrective action'},'Employment dispute brief','Employment terms|Compliance issues|Events and response|Proposed resolution'),
  property:plan('Chain of title','Parcel identifier','Transfer date','Unchecked|Verified|Gap|Contested',
    {from:'Transferor',to:'Transferee',deed:'Deed or registration',burden:'Encumbrance and release'},'Title review','Parcel and boundaries|Ownership history|Encumbrances|Unresolved title issues'),
  constitutional:plan('Writ grounds','Order or action','Decision date','Researching|Supported|Distinguished|Excluded',
    {authority:'Public authority',right:'Right or provision',caseLaw:'Judgment and pinpoint',ground:'Ground for challenge'},'Writ petition','Court, jurisdiction and parties|Facts and challenged action|Maintainability and grounds|Interim relief|Prayer and verification'),
  arbitration:plan('Disclosure schedule','Request number','Production due','Requested|Objected|Ordered|Produced|Withheld',
    {request:'Documents requested',reason:'Relevance and materiality',objection:'Objection and response',decision:'Tribunal decision',award:'Award citation or reasoning'},'Disclosure schedule','Tribunal and reference|Applicable directions|Outstanding production|Award authorities'),
  privacy:plan('Incident response','Incident or action','Event date','Detected|Investigating|Contained|Notified|Closed',
    {time:'Time and time zone',affected:'Data categories and affected parties',action:'Containment or notification decision',owner:'Responsible person'},'Incident report','Scope and impact|Chronology|Containment|Notifications and outstanding actions'),
  competition:plan('Merger filing checklist','Filing requirement','Filing due','Missing|Collected|Checked|Filed',
    {parties:'Parties and control',market:'Market overlap',threshold:'Threshold and calculation basis',attachment:'Supporting schedule'},'Merger filing brief','Transaction and parties|Jurisdiction and thresholds|Relevant markets and effects|Supporting schedules and declaration'),
  environment:plan('Clearances and conditions','Permit or condition','Compliance due','Pending|Granted|Evidence due|Compliant|Expired',
    {site:'Project and site',issuer:'Regulator and permit number',condition:'Monitoring requirement',proof:'Compliance record'},'Clearance report','Project scope|Approvals|Conditions and monitoring|Corrective steps'),
  immigration:plan('Visa checklist','Eligibility or document requirement','Due or expiry date','Missing|Obtained|Verified|Not applicable|Submitted',
    {route:'Country and visa route',criterion:'Criterion and source',proof:'Evidence and validity',gap:'Missing translation or action'},'Visa submission checklist','Applicant and route|Eligibility basis|Documents and translations|Appointments and open items'),
  injury:plan('Compensation estimate','Claimant or loss item','Assessment date','Claimed|Supported|Disputed|Settled',
    {medical:cash('Medical expenses'),monthly:cash('Monthly income lost'),months:['Months lost','months'],other:cash('Other losses'),paid:cash('Amounts already paid')},'Compensation schedule','Incident and parties|Injuries and treatment|Losses and supporting proof|Insurance and relief'),
  health:plan('Medical chronology','Encounter or test','Care date','Unverified|Confirmed|Discrepancy|Expert review',
    {time:'Time',provider:'Provider',finding:'Observation or result',opinion:'Expert opinion',consent:'Consent record'},'Medical evidence brief','Scope and records|Treatment sequence|Consent|Questions for the expert'),
  estates:plan('Succession allocations','Asset identifier','Valuation date','Proposed|Disputed|Approved|Distributed',
    {value:cash('Total asset value'),debt:cash('Total liabilities on asset'),beneficiary:'Beneficiary',share:rate('Beneficiary share %'),instrument:'Instrument and conditions'},'Estate distribution plan','Instruments and executors|Assets and liabilities|Beneficiaries and conditions|Unallocated assets and disputes'),
  insolvency:plan('IBC claims','Creditor and claim reference','Claim date','Submitted|Under review|Admitted|Disputed|Paid',
    {category:'Creditor class',claimed:cash('Claimed'),admitted:cash('Admitted'),paid:cash('Paid'),order:'Order or supporting record'},'Claims register','Proceeding and commencement|Verification method|Claim reconciliation|Disputes and next milestones'),
  transport:plan('Carriage obligations','Voyage or flight','Performance date','Open|Performed|Delayed|Breach|Resolved',
    {carrier:'Carrier and route',clause:'Clause and obligation',actual:'Actual performance',limit:'Liability limit and notices'},'Carriage contract review','Parties and route|Contract duties|Performance and notice|Liability and remedy'),
  rights:plan('Legal-aid intake','Applicant alias or group','Intake date','Consent pending|Screening|Accepted|Referred|Closed',
    {consent:'Instructions and consent',need:'Assistance requested',impact:'Public impact',relief:'Relief or referral'},'Public interest petition','Court and parties|Standing and public interest|Affected group and facts|Grounds|Prayers and verification'),
  media:plan('Licences and royalties','Work or licence','Payment or renewal due','Active|Statement due|Disputed|Paid|Expired',
    {rights:'Rights and territory',term:'Licence term and statement period',revenue:cash('Gross revenue'),deductions:cash('Deductions'),rate:rate('Royalty %'),paid:cash('Paid')},'Royalty statement','Licence and scope|Statement periods|Revenue and deductions|Payments and exceptions')
}

// Use minor units throughout. Round once at the relevant monetary boundary.
export function units(raw,limit=999999999999999n){
  if(!/^\d{1,13}(?:\.\d{1,2})?$/.test(raw))throw Error('Enter non-negative amounts with up to two decimal places.')
  const [major,minor='']=raw.split('.')
  const value=BigInt(major)*100n+BigInt(minor.padEnd(2,'0'))
  if(value>limit)throw Error('Value exceeds the permitted range.')
  return value
}
const round=(value,denominator)=>(value+denominator/2n)/denominator
const net=(v,label)=>v<0n?{Credit:-v}:{[label]:v}
export const money=n=>(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0')
export function compute(area,values){
  const x={}
  for(const [key,field] of Object.entries(plans[area].fields)){
    if(typeof field==='string')continue
    const [label,type]=field,raw=values[key]||''
    if(type==='amount'||type==='percent'){
      try{x[key]=units(raw,type==='percent'?10000n:undefined)}
      catch(e){throw Error(label+' · '+(type==='percent'?'Enter 0 to 100 with up to two decimal places.':e.message))}
    }else if(type==='months'||type==='days'){
      if(!/^\d{1,5}$/.test(raw)||+raw>(type==='days'?36500:1200)||(!+raw&&area==='family'))throw Error('Check '+label.toLowerCase()+'.')
      x[key]=BigInt(raw)
    }else{
      if(!type.split('|').includes(raw))throw Error('Choose '+label.toLowerCase()+'.')
      x[key]=BigInt(raw)
    }
  }
  switch(area){
    case 'banking':{
      const interest=round(x.principal*x.rate*x.days,x.year*10000n)
      return {Interest:interest,...net(x.principal+interest+x.fees-x.paid,'Balance')}
    }
    case 'family':{
      const gap=x.costs-x.income-x.paid
      const monthly=gap>0n?gap:0n
      return {'Monthly gap':monthly,'Period gap':monthly*x.months}
    }
    case 'injury':{
      const loss=x.monthly*x.months
      return {'Lost income':loss,...net(x.medical+loss+x.other-x.paid,'Outstanding')}
    }
    case 'estates':
      if(x.debt>x.value)throw Error('Liabilities exceed the asset value. Review the deficit separately.')
      if(!values.beneficiary?.trim())throw Error('Enter the beneficiary.')
      return {Allocation:round((x.value-x.debt)*x.share,10000n)}
    case 'insolvency':
      if(x.admitted>x.claimed||x.paid>x.admitted)throw Error('Check amounts. Paid cannot exceed admitted, and admitted cannot exceed claimed.')
      return {'Not admitted':x.claimed-x.admitted,'Admitted balance':x.admitted-x.paid}
    case 'media':{
      if(x.deductions>x.revenue)throw Error('Deductions exceed revenue.')
      const royalty=round((x.revenue-x.deductions)*x.rate,10000n)
      return {Royalty:royalty,...net(royalty-x.paid,'Balance')}
    }
    default:return {}
  }
}
export const methods={
  banking:'Simple interest on principal × annual rate × elapsed days ÷ day-count basis. Add fees and subtract repayments.',
  family:'Monthly needs less available income and prior support, floored at zero, multiplied by months.',
  injury:'Medical costs plus lost monthly income × months plus other losses, less payments.',
  estates:'Asset value less liabilities, multiplied by share. Use the same asset identifier for each beneficiary.',
  insolvency:'Claimed less admitted, and admitted less paid.',
  media:'Revenue less deductions, multiplied by royalty rate, then reduced by payments.'
}
export const resultText=row=>Object.entries(compute(row.area,row.values)).map(([label,n])=>label+' · '+row.currency+' '+money(n)).join('   ')
const normalize=s=>s.trim().replace(/\s+/g,' ').toLowerCase()
export function checkAllocation(row,others){
  if(row.area!=='estates')return
  const group=others.filter(r=>r.id!==row.id&&r.area==='estates'&&normalize(r.title)===normalize(row.title))
  for(const r of group){
    if(r.currency!==row.currency||['value','debt'].some(k=>units(r.values[k])!==units(row.values[k])))
      throw Error('Use the same valuation, liabilities and currency for this asset.')
  }
  const all=[...group,row]
  const total=all.reduce((sum,r)=>sum+units(r.values.share),0n)
  if(total>10000n)throw Error('Combined shares exceed 100% for this asset.')
  const allocated=all.reduce((sum,r)=>sum+compute('estates',r.values).Allocation,0n)
  const left=units(row.values.value)-units(row.values.debt)-allocated
  if(left<0n)throw Error('Rounded shares exceed the net asset value. Reconcile the rounding before saving.')
  return 'Unallocated · '+money(10000n-total)+'% · '+row.currency+' '+money(left)
}
export function chain(rows){
  const last=new Map(),warnings=[]
  for(const row of rows){
    const parcel=normalize(row.title),prev=last.get(parcel)
    if(!row.date||!row.values.from||!row.values.to)warnings.push(row.title+' · incomplete transfer')
    if(prev&&(!prev.values.to||normalize(prev.values.to)!==normalize(row.values.from)))warnings.push(row.title+' · verify transfer from '+(prev.values.to||'?')+' to '+(row.values.from||'?'))
    if(prev&&prev.date===row.date)warnings.push(row.title+' · confirm order of same-day transfers')
    last.set(parcel,row)
  }
  return warnings
}
