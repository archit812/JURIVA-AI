// Stable IDs keep review notes attached to the same issue across preset changes.
// Search terms only locate excerpts. They never determine the review outcome.
const catalogue=[
  ['criminal','Criminal','FIR','Charge sheet',[
    ['incident','Incident and reporting','Compare the occurrence, report and registration dates. Record any differences in place or time.','occurrence,reported,incident,date of information,घटना,तारीख'],
    ['accused','People and allegations','Match each named person to the conduct alleged in each account.','accused,informant,complainant,alleged,अभियुक्त,शिकायतकर्ता'],
    ['charges','Charges and supporting material','Compare cited sections with the charge sheet, witness accounts and seizure records.','section,offence,witness,seizure,धारा,गवाह'],
    ['bail','Custody and bail','Check arrest dates, remand orders, prior bail decisions and proposed conditions against the case papers.','arrest,custody,remand,bail,surety,जमानत,गिरफ्तार']
  ]],
  ['civil','Civil litigation','Pleading','Evidence',[
    ['parties','Parties and standing','Compare the parties named in the pleadings with the documents they rely on.','plaintiff,defendant,claimant,respondent,वादी,प्रतिवादी'],
    ['facts','Allegations and responses','Match each pleaded fact to an admission, denial or unanswered point.','alleges,admitted,denied,disputed,asserts'],
    ['proof','Proof of the claim','Compare dates, amounts and quantities against the underlying record.','delivery,receipt,invoice,payment,amount,received,paid'],
    ['relief','Relief and objections','Check the prayer against the response and supporting calculation.','relief,prayer,damages,injunction,interest,objection']
  ]],
  ['corporate','Corporate and commercial','Agreement','Diligence record',[
    ['authority','Authority and execution','Check names, signatories, delegations and approvals against company records.','signatory,authorised,authorized,board,resolution,execution'],
    ['payment','Commercial terms','Compare consideration, payment milestones and deliverables with the term sheet.','consideration,price,payment,milestone,deliverable'],
    ['risk','Risk allocation','Review exclusions, limitations, warranties and indemnities in context.','indemnity,indemnify,liability,cap,warranty,exclusion'],
    ['closing','Closing and exit','Record missing conditions, third-party consents and exit obligations.','condition precedent,termination,consent,closing,notice']
  ]],
  ['banking','Banking and finance','Facility agreement','Security document',[
    ['facility','Facility and pricing','Compare the sanctioned amount, interest terms and fees.','facility,principal,rate,interest,fee'],
    ['security','Security and guarantees','Trace pledged assets and guarantors to the supporting record.','security,pledge,guarantee,charge,collateral'],
    ['default','Default and cure','Record trigger events, cure periods and notices.','default,cure,notice,acceleration']
  ]],
  ['tax','Tax','Notice','Return or ledger',[
    ['notice','Notice details','Identify the issuer, tax period, reference and response date.','notice,assessment,year,period,reply'],
    ['amount','Amount in dispute','Reconcile each adjustment to a return, ledger or challan.','demand,tax,penalty,interest,adjustment'],
    ['reply','Reply and enclosures','Map each query to a response and a supporting exhibit.','explain,show cause,reply,enclosure,annexure']
  ]],
  ['ip','Intellectual property','Mark record','Search report',[
    ['mark','Mark and class','Compare spelling, goods, services and classes in the supplied records.','mark,class,goods,services'],
    ['overlap','Earlier marks','Record potential overlaps and the search scope to verify.','proprietor,similar,opposition,prior'],
    ['renewal','Renewal and use','Check renewal dates and proof of use against the record.','renewal,expiry,valid until,use']
  ]],
  ['family','Family and matrimonial','Application','Supporting record',[
    ['income','Income disclosures','Compare the reported income with statements and payslips.','income,salary,earnings,assets'],
    ['support','Support and expenses','Record recurring costs, dependants and payments already made.','maintenance,expenses,school,rent'],
    ['terms','Settlement terms','Separate agreed terms from unresolved proposals.','settlement,consent,custody,access']
  ]],
  ['labour','Employment and labour','Employment terms','Dispute record',[
    ['terms','Appointment and policies','Compare the appointment terms and applicable policy version.','employment,appointment,policy,probation'],
    ['pay','Wages and benefits','Reconcile pay periods, benefits and deductions.','salary,wages,leave,benefits'],
    ['dispute','Dispute chronology','Trace notices, responses and decisions.','notice,inquiry,disciplinary,termination']
  ]],
  ['property','Real estate and property','Title document','Prior instrument',[
    ['parcel','Property description','Match plot identifiers, boundaries, area and schedule.','survey,plot,boundary,schedule'],
    ['chain','Ownership history','Follow each transfer and record gaps or inconsistent names.','vendor,purchaser,grantor,transfer,deed'],
    ['burden','Encumbrances','Check the supplied searches, charges, releases and dates.','mortgage,charge,encumbrance,release']
  ]],
  ['constitutional','Constitutional and public law','Challenged action','Authority',[
    ['action','Challenged action','Identify the decision, date and public authority.','order,notification,decision,authority'],
    ['grounds','Rights and grounds','Match each ground to the supporting passage.','article,rights,arbitrary,grounds'],
    ['writ','Writ and relief','Outline the requested remedy and supporting facts.','writ,relief,prayer,interim']
  ]],
  ['arbitration','International arbitration','Agreement','Order or award',[
    ['clause','Arbitration clause','Compare the agreed rules, seat, language and tribunal.','seat,arbitration,tribunal,language'],
    ['disclosure','Disclosure schedule','Record requests, objections and deadlines.','production,disclosure,objection,request'],
    ['award','Awards and authorities','Identify the relevant reasoning and relief in supplied awards.','award,damages,costs,interest']
  ]],
  ['privacy','Cyber law and privacy','Incident report','Data policy',[
    ['incident','Incident timeline','Record discovery, containment and recovery events.','incident,detected,breach,contained'],
    ['data','Data and parties','Map affected data types and responsible parties.','personal data,processor,controller,records'],
    ['response','Response log','Verify decisions, notifications and follow-up evidence.','notify,notice,remediation,report']
  ]],
  ['competition','Competition','Transaction record','Filing materials',[
    ['parties','Control and parties','Map ownership and control before and after closing.','control,shares,acquisition,merger'],
    ['market','Market information','Identify overlaps, geographic scope and financial inputs.','market,turnover,assets,overlap'],
    ['filing','Filing materials','Match statements to supporting schedules and open requests.','filing,notification,submission,annexure']
  ]],
  ['environment','Environment and energy','Clearance','Compliance report',[
    ['scope','Project scope','Match site, operator and permitted activity.','project,site,capacity,operator'],
    ['permits','Clearances','Record approvals, issuing authorities and expiry dates.','clearance,permit,consent,validity'],
    ['conditions','Compliance conditions','Match each condition to monitoring evidence.','condition,monitoring,emission,report']
  ]],
  ['immigration','Immigration','Application','Supporting evidence',[
    ['identity','Identity and travel','Compare identity, passport and travel history.','passport,arrival,departure,nationality'],
    ['eligibility','Eligibility evidence','Match the stated visa category to the supplied requirements.','visa,category,eligibility,sponsor'],
    ['submission','Application documents','Record missing evidence, translations and appointments.','appointment,translation,certificate,expiry']
  ]],
  ['injury','Personal injury and insurance','Claim','Policy or evidence',[
    ['incident','Accident record','Compare the reported events and supporting accounts.','accident,injury,incident,witness'],
    ['loss','Loss and expenses','Reconcile bills, treatment costs and loss of income.','medical,expense,income,loss'],
    ['cover','Insurance cover','Check policy dates, limits, exclusions and settlements.','cover,limit,exclusion,settlement']
  ]],
  ['health','Healthcare','Medical record','Supporting evidence',[
    ['care','Treatment sequence','Order recorded visits, tests and procedures by date.','admission,procedure,discharge,treatment'],
    ['consent','Consent documents','Locate signed records and note any missing documentation.','consent,authorisation,signature,disclosure'],
    ['expert','Expert evidence','Distinguish the expert’s opinion from the underlying record.','opinion,report,expert,finding']
  ]],
  ['estates','Wills, trusts and estates','Instrument','Estate records',[
    ['instrument','Instruments and parties','Compare dates, executors, trustees and later amendments.','will,codicil,executor,trustee'],
    ['assets','Asset inventory','Trace listed assets, ownership and liabilities.','property,account,liability,asset'],
    ['beneficiaries','Beneficiaries','Record gifts, shares, conditions and disputed terms.','beneficiary,bequest,share,heir']
  ]],
  ['insolvency','Insolvency and restructuring','Order','Claim record',[
    ['timeline','IBC timeline','Record commencement, orders and verified milestone dates.','commencement,admission,moratorium,deadline'],
    ['claims','Claim reconciliation','Match creditor claims to amounts admitted and disputed.','claim,creditor,admitted,disputed'],
    ['resolution','Resolution process','Track proposals, decisions and required follow-ups.','resolution,committee,voting,plan']
  ]],
  ['transport','Maritime and aviation','Contract','Transport record',[
    ['route','Parties and route','Match carrier, route, shipment and identifiers.','carrier,vessel,aircraft,route'],
    ['terms','Contract obligations','Compare the agreed terms with performance records.','carriage,freight,delivery,delay'],
    ['liability','Loss and liability','Locate limitations, notices and supporting evidence.','loss,damage,notice,liability']
  ]],
  ['rights','Human rights','Intake record','Supporting evidence',[
    ['intake','Legal-aid intake','Record scope, instructions and consent without unnecessary identifiers.','consent,assistance,aid,authority'],
    ['facts','Documented impact','Separate individual accounts from corroborated material.','impact,statement,witness,report'],
    ['public','Public interest relief','Identify the affected group and relief sought.','public interest,petition,relief,remedy']
  ]],
  ['media','Media and sports','Licence','Royalty statement',[
    ['rights','Rights and territory','Compare the grant, permitted uses and territory.','licence,license,rights,territory'],
    ['royalty','Royalty terms','Reconcile the stated rate, deductions and receipts.','royalty,rate,revenue,deduction'],
    ['expiry','Term and renewal','Locate expiry, notice and renewal terms.','renewal,expiry,termination,term']
  ]]
]

export const areas=catalogue.map(([id,title,left,right,issues])=>({
  id,title,left,right,issues:issues.map(([key,label,hint,terms])=>({key,label,hint,terms}))
}))
const byKind=new Map([['Civil','civil'],['Commercial','corporate'],['Criminal','criminal'],['Writ','constitutional'],['Family','family']])
export function areaFor(c){
  const id=c.practiceArea||byKind.get(c.kind)
  return areas.find(area=>area.id===id)
}
export const choices=[['','Match matter type'],['general','General · no preset'],...areas.map(a=>[a.id,a.title])]
export const reviews=(c,area)=>area.issues.map(i=>c.specialistReviews?.find(r=>r.area===area.id&&r.issue===i.key))
