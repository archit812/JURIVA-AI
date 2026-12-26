import {library,saveLibrary} from './store.js'
import {esc} from './desk-text.js'

// Editable outlines only. Never infer a party's role or invent court rules.
const litigation={
  'Legal notice':['Recipient and address','Instructions and material events','Obligation and alleged breach','Demand and proposed response date','Service details'],
  'Bail application':['Applicant and custody details','FIR and police station','Allegations and procedural history','Grounds for release','Proposed conditions and prayer'],
  'Anticipatory bail application':['Applicant and FIR details','Basis of apprehension','Facts and allegations','Grounds and cooperation offered','Interim and final relief'],
  'Plaint':['Parties and addresses','Material facts and cause of action','Jurisdiction and limitation','Valuation and court fee','Relief and verification'],
  'Written statement':['Parties and appearances','Preliminary objections','Paragraph-wise admissions and denials','Defence and supporting documents','Prayer and verification'],
  'Affidavit':['Deponent and capacity','Statements from personal knowledge','Other statements and sources','Annexures','Verification, place and date'],
  'Petition':['Petitioner and respondents','Jurisdiction and maintainability','Chronology and facts','Grounds','Interim relief and prayer'],
  'Appeal':['Appellant and respondents','Impugned order and date','Forum and limitation','Grounds of appeal','Stay and relief sought']
}
const personal={
  'Agreement':['Parties and effective date','Scope and obligations','Consideration and payment','Term and termination','Disputes and execution'],
  'Non-disclosure agreement (NDA)':['Parties and purpose','Confidential information and exclusions','Permitted use and disclosures','Return or deletion','Duration and execution'],
  'Employment contract':['Employer, employee and start date','Role and location','Compensation and benefits','Confidentiality and work product','Termination and signatures'],
  'Rent agreement':['Landlord and tenant','Premises and inventory','Rent and deposit','Term, maintenance and access','Termination and handover'],
  'Will':['Testator and declaration','Executor and substitute','Beneficiaries and specific gifts','Residuary estate','Execution and witnesses'],
  'Power of attorney':['Principal and agent','Specific powers granted','Restrictions and reporting','Duration and revocation','Execution and attestation'],
  'Tax notice reply':['Authority and notice reference','Taxpayer and assessment period','Issues raised','Point-wise response and supporting records','Request and enclosures']
}
const fields={title:'Case',client:'Client',number:'Case number',court:'Court'}
const tokens={Case:'title',Client:'client','Case number':'number',Court:'court'}
const prefill=(s,values)=>s.replace(/\[(Case|Client|Case number|Court)\]/g,(match,key)=>values[tokens[key]]||match)
const builtins=Object.entries({...litigation,...personal}).map(([name,sections])=>({
  name,kind:'template',text:[name,...(name in litigation?['[Court] · [Case number]','[Case]']:[]),'[Client]',...sections.map((s,i)=>(i+1)+'. '+s+'\n[Complete this section]')].join('\n')
}))

export async function openLibrary(panel,c,editor,title,open,error,settings,setLayout){
  open('Library')
  const root=document.createElement('div')
  root.className='studio-form'
  panel.append(root)
  let data=await library()
  function draw(selected=0){
    const all=[...builtins,...data.items]
    const item=all[selected]
    root.innerHTML='<select id="library-item" aria-label="Templates, clauses and court layouts">'+
      all.map((x,i)=>'<option value="'+i+'">'+(i<builtins.length?'':esc(x.kind)+' · ')+esc(x.name)+'</option>').join('')+
      '</select><div id="library-fields" class="studio-form"></div>'+
      '<button id="library-use">Insert at cursor</button>'+
      (selected>=builtins.length?'<button id="library-delete">Delete saved item</button>':'')+
      '<hr><b>Save for other cases</b><p>Check for private details. Saved items are shared across your cases on this account.</p>'+
      '<input id="library-name" aria-label="Library item name" placeholder="Name" maxlength="90">'+
      '<select id="library-kind" aria-label="Save as"><option value="clause">Selection as clause</option><option value="template">Draft as firm template</option><option value="layout">Current court layout</option></select>'+
      '<p>Templates keep plain text. Use [Client], [Case], [Court] and [Case number] as placeholders. Layouts keep margins, numbering and line spacing.</p>'+
      '<button id="library-save">Save to library</button>'
    const $=s=>root.querySelector(s),pick=$('#library-item'),group=$('#library-fields'),use=$('#library-use')
    pick.value=String(selected)
    pick.onchange=()=>draw(Number(pick.value))
    if(item.kind==='layout'){
      group.textContent='A4 · '+item.layout.margin+' margins · '+item.layout.spacing+' spacing'
      use.textContent='Apply court layout'
      use.onclick=()=>setLayout({...settings(),...item.layout})
    }else{
      const values={}
      if(item.kind==='template'){
        for(const [key,label] of Object.entries(fields)){
          const field=document.createElement('label')
          field.textContent=label
          const input=document.createElement('input')
          input.value=values[key]=c[key]||''
          input.oninput=()=>{values[key]=input.value.trim();confirm.checked=false;preview.textContent=prefill(item.text,values)}
          field.append(input)
          group.append(field)
        }
      }
      const preview=document.createElement('div')
      preview.className='library-preview'
      preview.textContent=prefill(item.text,values)
      group.append(preview)
      const confirm=document.createElement('input')
      if(item.kind==='template'){
        confirm.type='checkbox'
        confirm.id='library-confirm'
        const label=document.createElement('label')
        label.append(confirm,' I checked the case details and placeholders.')
        group.append(label)
        group.oninput=()=>{use.disabled=!confirm.checked}
        use.disabled=true
      }
      use.onclick=()=>{
        const {view}=editor,{state}=view,{schema}=state
        const text=preview.textContent
        if(item.kind==='template'){
          if(!confirm.checked)return
          const blocks=text.split(/\r?\n/).map((line,i)=>{
            const type=selected>=builtins.length?'paragraph':!i?'title':/^\d+\. /.test(line)?'heading':'paragraph'
            return schema.nodes[type].create(null,line?schema.text(line):null)
          })
          const empty=!state.doc.textContent&&state.doc.childCount===1&&state.doc.firstChild.isTextblock
          const tr=state.tr
          if(empty)tr.replaceWith(0,state.doc.content.size,blocks)
          else tr.insert(state.selection.to,blocks)
          if(!title.value.trim())title.value=item.name
          view.dispatch(tr.scrollIntoView())
        }else{
          const pos=state.selection.to
          const lines=text.split('\n')
          const nodes=[]
          lines.forEach((line,i)=>{
            if(i)nodes.push(schema.nodes.break.create())
            if(line)nodes.push(schema.text(line))
          })
          view.dispatch(state.tr.insert(pos,nodes).scrollIntoView())
        }
        view.focus()
      }
    }
    async function save(items,index){
      const controls=[...root.querySelectorAll('button,select,input')].filter(el=>!el.disabled)
      controls.forEach(el=>el.disabled=true)
      try{
        data=await saveLibrary({...data,items})
        draw(index)
      }catch(e){controls.forEach(el=>el.disabled=false);error(e)}
    }
    if($('#library-delete'))$('#library-delete').onclick=()=>{
      if(confirm('Delete this library item from all your cases? Existing drafts stay unchanged.'))
        save(data.items.filter(x=>x.id!==item.id),0)
    }
    $('#library-save').onclick=()=>{
      const kind=$('#library-kind').value,name=$('#library-name').value.trim()
      if(!name)return error(Error('Name this library item.'))
      const value={id:crypto.randomUUID(),name,kind}
      if(kind==='layout'){
        const {margin,numbers,spacing}=settings()
        value.layout={margin,numbers,spacing}
      }else{
        value.text=kind==='template'?editor.text():editor.selection().text
        if(!value.text.trim())return error(Error('Select a clause or write a draft first.'))
        if(value.text.length>100000)return error(Error('Save up to 100,000 characters per item.'))
      }
      save([value,...data.items],builtins.length)
    }
  }
  draw()
}
