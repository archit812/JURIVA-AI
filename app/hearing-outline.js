const clock=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
const words=text=>String(text||'').trim().split(/\s+/u).filter(Boolean)

// Labels and source numbers are reading aids, outside the spoken word budget.
export function speakingPlan(objective,facts,issues,minutes=5,pace=110,refs=new Map(),relief=''){
  if(!Number.isInteger(minutes)||minutes<1||minutes>60||!Number.isInteger(pace)||pace<80||pace>180)
    throw Error('Choose 1–60 whole minutes and a pace of 80–180 words per minute.')
  const stages=[]
  const total=minutes*60
  let start=0
  const numbered=(get,reference=false)=>issues.flatMap((r,i)=>{
    const text=get(r)
    return text?.trim()?[{label:(i+1)+'.',text,ref:reference?refs.get(r.id)||'':''}]:[]
  })
  function stage(name,end,rows,fallback){
    const budget=Math.floor((end-start)*pace/60)
    if(!rows.length)rows=[{text:fallback}]
    if(rows.length>budget)throw Error('Select fewer issues or allow more speaking time.')
    // Short points release unused words to longer submissions.
    const parts=rows.map(r=>({...r,tokens:words(r.text),take:0}))
    let remaining=budget
    while(remaining){
      const open=parts.filter(r=>r.take<r.tokens.length)
      if(!open.length)break
      const share=Math.max(1,Math.floor(remaining/open.length))
      for(const r of open){
        const n=Math.min(remaining,share,r.tokens.length-r.take)
        r.take+=n
        remaining-=n
      }
    }
    const body=parts.map(r=>[r.label,r.tokens.slice(0,r.take).join(' ')+(r.take<r.tokens.length?'…':''),r.ref].filter(Boolean).join(' ')).join('\n')
    const title=clock(start)+' – '+clock(end)+'   '+name
    stages.push({name,start,end,budget,used:budget-remaining,shortened:parts.some(r=>r.take<r.tokens.length),title,body})
    start=end
  }
  stage('Opening',total/10,[],objective||'Identify the matter and the order sought.')
  stage('Record',total*3/10,[],facts||'Identify the material facts and their sources.')
  stage('Submissions',total*7/10,numbered(r=>r.oral||r.position||r.title,true),'State the issues and supporting authorities.')
  stage('Reply',total*9/10,numbered(r=>r.reply||(r.counter&&'Prepare a reply to · '+r.counter)||(r.opponent&&(r.pleading?'Opposing position · ':'Hypothetical objection · ')+r.opponent)),'Address the strongest objection.')
  const alternatives=numbered(r=>r.alternative)
  if(relief)alternatives.unshift({label:'Order sought ·',text:relief})
  stage('Relief and fallback',total,alternatives,objective||'Restate the precise relief sought.')
  return stages
}

export function timerControls(container,plan){
  if(!plan)return ()=>{}
  container.innerHTML='<output aria-label="Remaining time"></output><button type="button" data-play>Start rehearsal</button><button type="button" data-reset>Reset</button>'
  const display=container.querySelector('output'),button=container.querySelector('[data-play]')
  const total=plan.at(-1).end
  let elapsed=0,since=0,interval
  function stop(){
    clearInterval(interval)
    interval=null
  }
  function update(){
    if(!container.isConnected){stop();return}
    const seconds=Math.floor(elapsed+(interval?(performance.now()-since)/1000:0))
    const stage=plan.find(s=>s.end>seconds)
    display.textContent=stage?clock(total-seconds)+' left · '+stage.name:'Time reached'
    if(!stage){stop();button.disabled=true;button.textContent='Finished'}
  }
  button.onclick=()=>{
    if(interval){
      elapsed+=(performance.now()-since)/1000
      stop()
      button.textContent='Resume'
    }else{
      since=performance.now()
      interval=setInterval(update,200)
      button.textContent='Pause'
    }
    update()
  }
  container.querySelector('[data-reset]').onclick=()=>{
    stop()
    elapsed=0
    button.disabled=false
    button.textContent='Start rehearsal'
    update()
  }
  update()
  return stop
}
