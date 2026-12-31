// These are search cues and negotiation questions, never conclusions about enforceability.
export const books={
  NDA:['Discloser','Recipient',[
    ['Confidential information',/\bconfidential information\b/i,'Define which disclosures are covered.','Identify exclusions and permitted disclosures.'],
    ['Return or destruction',/\b(return|destroy|destruction)\b/i,'Specify evidence of destruction.','Check retention and backup exceptions.']]],
  Employment:['Employer','Employee',[
    ['Compensation',/\b(salary|wages?|compensation)\b/i,'Separate fixed and variable pay.','Check payment frequency and deductions.'],
    ['Restrictions',/\b(non[- ]?compete|restraint|non[- ]?solicit\w*)\b/i,'Identify the activity the restriction targets.','Check scope, territory and duration.']]],
  Lease:['Landlord','Tenant',[
    ['Deposit',/\bdeposit\b/i,'Specify permitted deductions.','Check refund timing and deductions.'],
    ['Repairs',/\b(maintenance|repairs?)\b/i,'Allocate routine upkeep.','Check who pays for structural repairs.']]],
  Services:['Customer','Provider',[
    ['Acceptance',/\b(acceptance|deliverables?)\b/i,'Set measurable acceptance tests.','Request a deadline for rejection.'],
    ['Ownership',/\b(ownership|intellectual property|copyright)\b/i,'Confirm usage rights.','Identify pre-existing materials.']]],
  Construction:['Owner','Contractor',[
    ['Variations',/\b(variations?|change orders?)\b/i,'Identify who may approve extra cost.','Check payment for variations.'],
    ['Delay',/\b(delay\w*|extension of time)\b/i,'Check the completion milestone.','Identify extension triggers.']]],
  Supply:['Buyer','Supplier',[
    ['Delivery',/\b(deliver\w*|shipment)\b/i,'Check timing and transfer of risk.','Identify who pays for freight.'],
    ['Warranty',/\bwarrant(y|ies)\b/i,'Check repair or replacement terms.','Check warranty duration and exclusions.']]]
}

const hindi={
  NDA:[/गोपनीय (?:जानकारी|सूचना)/,/वापसी|नष्ट/],
  Employment:[/वेतन|पारिश्रमिक/,/प्रतिस्पर्धा|प्रतिबंध/],
  Lease:[/जमा राशि|सुरक्षा जमा/,/रखरखाव|मरम्मत/],
  Services:[/स्वीकृति|सुपुर्दगी/,/स्वामित्व|बौद्धिक संपदा/],
  Construction:[/परिवर्तन/,/विलंब|देरी/],
  Supply:[/आपूर्ति|वितरण/,/वारंटी|गारंटी/]
}

export function findings({rows,book,side,days,manual=[],rules=[]}){
  const cues=[...books[book][2],
    ['Termination',/\b(terminat\w*|cancel(?:l)?ation|expiry)\b/i,'Check exit rights and handover.','Check cure periods and obligations after exit.'],
    ['Liability',/\b(liabilit\w*|indemn\w*)\b/i,'Check available remedies and exclusions.','Check the cap and carve-outs.']]
  const found=new Set(),items=[],selected=new Set(manual)
  rows.forEach(({text},index)=>{
    const hints=[]
    const local=[...hindi[book],/समाप्ति|रद्द/,/देयता|दायित्व|क्षतिपूर्ति/]
    for(const [i,[label,pattern,a,b]] of cues.entries()){
      if(pattern.test(text)||local[i].test(text)){
        found.add(label)
        hints.push(label+' · '+(side===0?a:b))
      }
    }
    const flags=[]
    for(const [k,rule] of rules.entries()){
      if(text.toLowerCase().includes(rule.term.toLowerCase())){
        found.add('custom'+k)
        flags.push(rule.term+' · '+rule.hint)
      }
    }
    if(/असीमित/.test(text))flags.push('Check which party bears unlimited exposure.')
    if(/नोटिस|सूचना/.test(text)){
      const n=text.replace(/[०-९]/g,d=>d.charCodeAt(0)-2406).match(/(\d+)\s*दिन/)
      if(n&&Number(n[1])<days)flags.push('Check the notice period against your '+days+' day minimum.')
    }
    let suggestion
    if(/\b(unlimited|uncapped|without limit)\b/i.test(text))flags.push('Possible open-ended exposure. Check who bears it.')
    if(/\b(renew\w* automatically|automatic\w* renew\w*)\b/i.test(text))flags.push('Check renewal and opt-out dates.')
    if(/\bnotice\b/i.test(text)){
      for(const match of text.matchAll(/\b(\d+)\s*[- ]?\s*(?:(business|calendar|working)\s+)?days?\b/gi)){
        if(Number(match[1])<days){
          flags.push('Check '+match[0]+' against your '+days+' day notice minimum.')
          // Propose only an unambiguous, standalone day count directly qualifying notice.
          const before=text.slice(0,match.index),after=text.slice(match.index+match[1].length)
          if(!/[\d.,/-]$/.test(before)&&/^(?:\s+|-)(?:(?:business|calendar|working)\s+)?days?['’]?\s+(?:written\s+)?notice\b/i.test(after)&&
            (text.match(/\d+/g)||[]).length===1)suggestion=before+days+after
        }
      }
    }
    if(selected.has(index)&&!flags.length&&!hints.length)hints.push('Selected for manual review.')
    if(flags.length||hints.length)items.push({index,key:'p'+index,priority:flags.length?0:2,label:'Paragraph '+(index+1),suggestion,hints:[...flags,...hints]})
  })
  for(const [label,,a,b] of cues)if(!found.has(label)){
    items.push({index:-1,key:label,priority:1,label,hints:['No keyword match. Check for alternative wording.',side===0?a:b]})
  }
  for(const [i,rule] of rules.entries())if(!found.has('custom'+i)){
    items.push({key:'custom'+i,index:-1,priority:1,label:rule.term,hints:['No match for your phrase.',rule.hint]})
  }
  return items.sort((a,b)=>a.priority-b.priority)
}

// Build from source order, even when a lawyer reviews findings in risk order.
export function clauses(work){
  const output=work.rows.map(({text},i)=>({text,decision:work.decisions['p'+i]}))
  for(const item of findings(work))if(item.index<0&&work.decisions[item.key]?.action==='change'){
    output.push({text:'',decision:work.decisions[item.key]})
  }
  return output.map(({text,decision})=>({text,value:decision?.action==='change'?decision.value:text}))
}
