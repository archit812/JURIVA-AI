import { newCase, sample, today } from './model.js'
import { caseAnswer } from './case-chat.js'
import { save, deskDemo } from './store.js'

// Seed the isolated demo workspace once. IDs guard against duplicate seeds across tabs.
export async function seedDemo() {
  const [first,files] = sample()
  const rows = [
    ['Verma v. Northfield','Anita Verma','Delhi High Court','W.P.(C) 9034/2026','Reply',2,'12:15','The client is waiting for a copy of the reply.','Confirm that the updated address is recorded.'],
    ['Sinha v. Oakwood','Aditi Sinha','Saket Courts','CS 118/2026','Mediation',4,'11:00','The parties are discussing the final handover date.','Bring the handover checklist and repair estimate.'],
    ['Mehra v. Riverbend','Mehra Studios','Tis Hazari Courts','CS 842/2026','Evidence',6,'14:30','Two versions of the project schedule are on record.','Compare the signed schedule with the revised version.'],
    ['Nair v. Apex Logistics','Vikram Nair','Delhi High Court','FAO 67/2026','Directions',9,'10:00','The dispatch entries need to be reconciled.','Ask the accounts team for the transport receipts.'],
    ['Rao v. Willow Estates','Tara Rao','Patiala House Courts','CS 210/2026','Preliminary hearing',15,'11:45','The client has supplied the original lease.','Confirm the inventory list with the client.']
  ]
  const examples = [first, ...rows.map(([title,client,court,number,stage,day,time,summary,task])=>{
    const c = newCase({title,client,court,number,stage,date:today(day),time,sample:true})
    c.notes = [['Case summary',summary],['Key facts',task]].map(([section,text])=>({id:crypto.randomUUID(),section,text}))
    return c
  })]
  first.research=[{id:crypto.randomUUID(),title:'Delivery dates',source:'Delivery register.txt · p. 1',text:'The second delivery was made on 14 March. Compare the complaint dated 19 March.'}]
  first.drafts=[{id:crypto.randomUUID(),title:'Questions for the client',text:'When were the rolls inspected? Who was present when the damage was recorded?'}]
  for(const [index,c] of examples.entries()) {
    c.id='demo-'+index
    c.pinned=index===0 || index===2
    if (deskDemo) {
      c.pinned=index===0
      if (!index) c.title='Sharma v. Kapoor'
      c.invoices=[{id:crypto.randomUUID(),title:['Hearing fee','Reply preparation','Consultation','Evidence review','Filing fee','Retainer'][index],
        paise:[32000,18500,12000,24000,8500,42000][index]*100,due:today([5,-4,-11,10,15,-2][index]),paid:index===2||index===5}]
    }
    if (index%2===0) {
      const question=index===0?'What are our arguments?':'Case summary'
      c.chat.push({at:Date.now(),question,answer:caseAnswer(c,question)})
    }
    try { await save(c,index===0?files:[]) }
    catch (err) {
      if (!err.message.includes('changed in another tab')) throw err
    }
  }
}
