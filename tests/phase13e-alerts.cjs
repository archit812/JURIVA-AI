const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function test(){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{channel:'chrome'})
  try{
    // Keep an unrelated device clock to detect accidental local-time parsing.
    const p=await browser.newPage({timezoneId:'America/New_York'})
    await p.clock.setFixedTime(new Date('2028-02-29T10:45:00+05:30'))
    await p.goto('http://127.0.0.1:5184/?ui=desk#diary')
    await p.waitForSelector('.court-diary')
    const checks=await p.evaluate(async()=>{
      const {defaults,readTiming,quietAt,eventTimes,wallTime}=await import('/reminder-time.js')
      const {dueReminders,remind}=await import('/reminders.js')
      const {calendarEvents}=await import('/practice-court.js')
      const {monthStep}=await import('/diary.js')
      const options={...defaults,enabled:true,outcomes:true}
      const hearing={id:'test',title:'Test',time:'11:00',date:'2028-02-29'}
      const ms=s=>Date.parse('2028-02-'+s+'+05:30')
      const due=(s,c=hearing,changes={})=>dueReminders([c],{...options,...changes},ms(s))
      let n=0
      function check(value,msg){
        if(!value)throw Error(msg)
        n++
      }
      check(monthStep('2028-01-31',1)==='2028-02-29'&&monthStep('2028-12-31',1)==='2029-01-31','month clamp')
      for(const overrides of [{lead:0},{lead:1441},{lead:'0.5'},{morning:'25:00'},{quietStart:'07:00'},{quietEnd:''},{zone:'other'},{before:'',morning:'',lead:''}]){
        let rejected=false
        try{readTiming({...options,...overrides})}catch{rejected=true}
        check(rejected,'Accepted invalid setting')
      }
      check(!due('28T17:59').length,'too early')
      check(due('28T18:00')[0].text.includes('Tomorrow'),'day before')
      check(!due('28T22:00').length&&!due('29T06:59').length,'overnight quiet')
      check(due('29T07:00')[0].id===due('28T18:00')[0].id,'duplicate at midnight')
      check(due('29T08:00')[0].id!==due('29T07:59')[0].id,'morning')
      check(due('29T10:30')[0].id!==due('29T10:29')[0].id,'custom lead')
      check(due('29T11:00')[0].text.includes('outcome'),'outcome')
      check(!due('29T11:00',hearing,{outcomes:false}).length,'disabled outcomes')
      check(!due('29T08:15',hearing,{enabled:false}).length,'paused')
      check(!due('29T08:00',{...hearing,archived:true}).length,'archive')
      check(!due('29T08:00',{...hearing,confidential:true})[0].text.includes('Test'),'private title')
      check(!due('29T08:00',{...hearing,date:'',register:{hearings:[hearing],tasks:[{...hearing,done:true}]}}).length,'history and completed tasks')
      check(due('29T08:00',{...hearing,date:'',register:{tasks:[{...hearing,title:'PRIVATE TASK'}]}})[0].text==='Task · Test · Today · 11:00','task details')
      check(eventTimes({...hearing,time:'06:30'},options).alarms.at(-1)===ms('28T21:59'),'early slot')
      check(eventTimes({...hearing,time:'08:30'},options).alarms.length===2,'coincident alerts')
      check(wallTime(eventTimes(hearing,{...options,zone:'local'}).start,'ist').endsWith('21:30'),'device clock')
      const legacy=calendarEvents({...hearing,calendarEnabled:true})
      check(legacy.hearing.alarms===undefined,'legacy calendar')
      for(const [quietStart,quietEnd] of [['22:00','07:00'],['12:15','13:30'],['','']]){
        const o={...options,quietStart,quietEnd}
        for(let m=0;m<1440;m++){
          const time=new Date(m*60000).toISOString().slice(11,16)
          const {alarms,start}=eventTimes({...hearing,time},o)
          check(alarms.length>0&&alarms.length<=3&&alarms.every((v,i)=>v<=start&&!quietAt(v,o)&&(!i||v>alarms[i-1])),'alarm boundary '+time)
        }
      }
      const messages=[]
      let listing=hearing
      const focus=()=>window.dispatchEvent(new Event('focus'))
      remind(()=>[listing],v=>messages.push(v))
      document.documentElement.hidden=true
      focus()
      check(!messages.length,'concealed')
      document.documentElement.hidden=false
      focus()
      focus()
      check(messages.length===1,'duplicate')
      listing={...hearing,time:'11:10'}
      focus()
      check(messages.length===2,'rescheduled')
      return n
    })
    assert(checks>=4320)
    console.log(checks+' timing, privacy, suppression and calendar checks passed')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
