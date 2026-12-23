const paths = {
  'layout':'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  'spark':'<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  'check-search':'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11l2 2 4-4"/>',
  'msg-doc':'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>',
  'book':'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  'lang':'<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
  'target':'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  'shield-check':'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  'scan':'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  'bell':'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  'palette':'<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2a5.6 5.6 0 0 0 5.6-5.6C22 6 17.5 2 12 2"/>',
  'chev-right':'<path d="m9 18 6-6-6-6"/>',
  'users':'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  'gavel':'<path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10M16 16l6-6M8 8l6-6M9 7l8 8M21 11l-8-8"/>',
  'user':'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  'folder':'<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  'folder-plus':'<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M12 10v6M9 13h6"/>',
  'search':'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  'doc':'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  'doc-text':'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  'doc-check':'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l2 2 4-4"/>',
  'pen':'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  'cal':'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  'shield':'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  'lock':'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  'scale':'<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  'files':'<path d="M15 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M15 2v5h5M4 7v13a2 2 0 0 0 2 2h10"/>',
  'upload':'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  'download':'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  'plus':'<path d="M12 5v14M5 12h14"/>',
  'arrow-left':'<path d="M19 12H5M12 19l-7-7 7-7"/>',
  'arrow-right':'<path d="M5 12h14M12 5l7 7-7 7"/>',
  'chev-down':'<path d="m6 9 6 6 6-6"/>',
  'x':'<path d="M18 6 6 18M6 6l12 12"/>',
  'check':'<path d="M20 6 9 17l-5-5"/>',
  'check-c':'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 5-5"/>',
  'alert':'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  'info':'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  'clock':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  'bookmark':'<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  'history':'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  'trash':'<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  'note':'<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z"/><path d="M15 3v6h6"/>',
  'eye':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  'device':'<rect x="2" y="4" width="14" height="11" rx="1.5"/><path d="M6 19h6M9 15v4"/><rect x="17" y="9" width="5" height="11" rx="1"/>',
  'mic':'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
  'sound':'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-8v6"/>',
  'grid':'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  'star':'<path d="m12 2 3.15 6.5 7.2 1.04-5.22 5.08 1.23 7.13L12 18.4l-6.36 3.35 1.23-7.13-5.22-5.08 7.2-1.04Z"/>',
  'clip':'<path d="m21 10-9 9a6 6 0 0 1-8.5-8.5l8-8a4 4 0 1 1 5.7 5.7l-8.1 8.1a2 2 0 0 1-2.85-2.85L14 5.7"/>',
  'send':'<path d="M12 20V4M5 11l7-7 7 7"/>',
  'expand':'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  'return':'<path d="M20 5v10H4m5-5-5 5 5 5"/>',
  'menu':'<path d="M3 6h18M3 12h18M3 18h18"/>',
}
const collection = [
  ['Silk','Everyday assistant','A quiet starting point with a single prompt, voice and recent work.'],
  ['Nocturne','Hands-free control','A luminous voice session with a live transcript and a clear stop control.'],
  ['Folio','Document Q&A','Read the original record alongside answers with page references.'],
  ['Chambers','Case conversations','Switch matters in a warm, familiar sidebar with a persistent voice dock.'],
  ['Docket','Daily practice','A morning briefing organised around upcoming hearings.'],
  ['Margin','Focused reading','A typeset case answer with numbered notes in the margin.'],
  ['Frequency','Voice commands','A wide, animated waveform with a command review before any change.'],
  ['Chronicle','Case timeline','Ask about a sequence of events without losing the dates.'],
  ['Vellum','File intake','Select a document from a visual stack and ask a question.'],
  ['Draft room','Revision studio','Dictate changes, compare wording and review the result on paper.'],
  ['Rehearsal','Oral arguments','Practise one point against a counterargument in a timed session.'],
  ['Portico','Research desk','A library search with sources, excerpts and voice follow-ups.'],
  ['Stillwater','Distraction-free chat','A single conversational entry point with an illustrated horizon.'],
  ['Keystroke','Power users','A compact action palette with the same commands for keyboard and voice.'],
  ['Constellation','Evidence map','Explore relationships between a disputed fact and its source files.']
]
const I = (name)=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`
const btn = (key,html,cls='',label='')=>`<button type="button" data-do="${key}" class="${cls}" ${label?'aria-label="'+label+'" title="'+label+'"':''}>${html}</button>`
const ico = (key,symbol,label,cls='')=>btn(key,I(symbol),'square '+cls,label)
const number = n=>String(n).padStart(2,'0')
const mark = `<img class="mark juriva-mark" src="../brand/juriva-mark.svg" alt="">`
const brand = `<div class="brand juriva-brand">${mark}JURIVA</div>`
const matter='Sharma Textiles v. Kapoor Traders'
const filename='Delivery register'
const avatar='<span class="avatar">AM</span>'
const voice=(text='Live voice')=>btn('voice',I('sound')+text,'voice')
const context=()=>btn('case',I('folder')+matter+I('chev-down'),'context')
const nav=(right=voice())=>`<header>${brand}<nav>${btn('ask','Assistant')+btn('case','Cases')+btn('diary','Diary')}</nav>${right}${avatar}</header>`
const dock=(placeholder='Ask Juriva anything…',compact=false)=>`<form class="dock ${compact?'compact':''}">
  ${ico('files','plus','Choose a sample document')}<input aria-label="Message Juriva" placeholder="${placeholder}" maxlength="350" autocomplete="off">
  ${compact?ico('voice','sound','Live voice','voice'):voice('Live')}<button type="submit" aria-label="Send prompt" class="send square">${I('send')}</button></form>`
const suggestions = ()=>`<div class="suggest">${btn('summary',I('doc-text')+'Summarise')+btn('draft',I('pen')+'Draft a note')+btn('research',I('book')+'Research')}</div>`
const rail=()=>`<aside class="rail">${mark}${ico('ask','spark','Assistant')+ico('case','folder','Case files')+ico('diary','cal','Court diary')+ico('research','book','Research')+ico('voice','sound','Live voice','voice')}${avatar}</aside>`
const cap=t=>`<span class="cap">${t}</span>`
const repeat=(n,f)=>Array.from({length:n},(_,j)=>f(j)).join('')
function wave(){
  return `<svg class="wave" viewBox="0 0 680 132" fill="none" aria-hidden="true">${repeat(36,j=>`<path stroke="currentColor" stroke-opacity="${.22+j*.012}" stroke-width=".9" d="M0 73 C125 ${45+j} 150 ${142-j*4} 253 ${67-j} S390 ${5+j*5} 466 ${55+j*.65} S590 ${30+j*2} 680 72"/>`)}</svg>`
}
function bars(count=47){
  return `<span class="bars" aria-hidden="true">${repeat(count,j=>{
    const t=j/count, height=8+Math.sin(t*Math.PI)**1.4*(.38+Math.abs(Math.cos(t*12))*.62)*(.45+.48*Math.cos(j*2.5)**2)*90
    return `<i style="height:${height}%;animation-delay:-${Math.round(j*128.3)}ms"></i>`
  })}</span>`
}
const orb=()=>`<div class="orb"><i></i><i></i><i></i></div>`
const sources=['Delivery register','Complaint email','Invoice 014']
const sourceRows=()=>sources.map((s,j)=>btn('file'+j,I('doc-text')+s+'<sub>'+['p. 1','p. 2','p. 4'][j]+'</sub>'+I('chev-right'),'source')).join('')
const thread=()=>`<div class="thread">
  <div class="bubble">When did the buyer first report damage?</div>
  <div class="reply">${mark}<div>The first recorded complaint was on <b>19 March</b>, five days after the second delivery. It mentions eight damaged rolls.</div></div>
  <div class="refs">${btn('file0',I('doc')+'Register · 1')+btn('file1',I('note')+'Email · 2')}</div>
</div>`
const entries=[
  ['12','Mar','First delivery','60 rolls received','file0'],
  ['14','Mar','Second delivery','40 rolls received','file0'],
  ['19','Mar','Complaint received','8 rolls disputed','file1'],
  ['22','Mar','Invoice issued','100 rolls listed','file2']
]
const record=()=>`<article class="sheet">
  <div class="between">${cap('Exhibit A  /  01')}${I('doc-check')}</div>
  <h2>Delivery register</h2><em>Sharma Textiles · March 2026</em>
  <hr><p>Goods delivered to Kapoor Traders under order ST–214.</p>
  <div class="register"><b>Date</b><b>Quantity</b><b>Status</b>
    <span>12 Mar</span><span>60 rolls</span><span>Received</span>
    <span>14 Mar</span><span>40 rolls</span><span>Received</span></div>
  <p><mark>The buyer reported damage to eight rolls on 19 March.</mark> The warehouse has been asked to retain the packaging.</p>
  <div class="sign">A. Mehta</div><small>Dispatch office</small>
</article>`

function hills(){
  return `<svg viewBox="0 0 1200 510" preserveAspectRatio="none" aria-hidden="true" class="hills">
  <circle cx="900" cy="105" r="54" fill="#eab598"/>
  ${['#e8ddd0','#dfd3c1','#cbc8b7','#adb4a2','#889d93','#5b7974','#324f51'].map((tone,j)=>{
    let y=0
    const ridge=repeat(401,k=>{
      const x=k*3
      y=151+j*45+Math.sin(x*.005+j*.81)*52+Math.cos(x*.013-j*.53)*13+Math.sin(x*.046)*3+Math.cos(x*.11+j)*1.7
      return ` L${x} ${y.toFixed(1)}`
    })
    return `<path d="M0 520${ridge} V520Z" fill="${tone}"/>`
  }).join('')}
  <g stroke="#344747" stroke-width="1.8" fill="none"><path d="M185 170q9-3 14 4q7-8 16-7M225 148q6-2 10 3q4-7 11-6M256 171q4-1 7 2q5-4 9-3"/></g></svg>`
}
const building = `<svg class="building" viewBox="0 0 400 178" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
  <path d="M15 61 200 6l185 55ZM44 56 200 13l156 43ZM12 65H388M16 70H384M8 156H392M4 162H396M0 169H400"/>
  ${repeat(10,j=>`<path transform="translate(${22+j*37.5},0)" d="M0 73h19v5H0zM3 78h13v69H3zM7 78v69m5-69v69M0 147h19v5H0z"/>`)}
  <circle cx="200" cy="38" r="12"/><circle cx="200" cy="38" r="9"/></svg>`
const actions=[['diary','cal','Open court diary'],['summary','doc-text','Summarise the case'],['draft','pen','Prepare a hearing note'],['files','folder','Browse case files']]
const commandRows=()=>actions.map(([key,glyph,name],j)=>btn(key,I(glyph)+name+'<kbd>'+(j+1)+'</kbd>','command')).join('')

const layouts = [
  ()=>`${nav(ico('files','folder','Case files'))}
    <main class="center silk">${wave()}<h1>Good morning, <em>Arjun.</em></h1>
    <p>What would you like to work on?</p>${dock('Ask or give a command…')}${suggestions()}</main>
    <footer>${cap('Continue working')}${btn('case',I('folder')+matter+I('arrow-right'))}</footer>`,

  ()=>`<header>${brand}<span class="spacer"></span>${context()}${avatar}</header>
    <main class="center night">${cap('Voice studio')}${orb()}
    <h1>Talk to Juriva</h1><p>“Walk me through tomorrow’s hearing.”</p>
    <div class="controls">${ico('ask','pen','Type a question')+ico('voice','mic','Start voice demo','voice big')+ico('files','files','Case files')}</div></main>
    <footer>${btn('diary',I('cal')+'Tomorrow’s diary')+btn('summary',I('doc')+'Case summary')}</footer>`,

  ()=>`<header>${brand}${context()}<span class="spacer"></span>${btn('files',I('files')+'3 files')}${avatar}</header>
    <main class="two folio"><section class="paperfloor">${record()}</section>
    <section class="chat"><div class="between"><h2>Ask this file</h2>${ico('files','layout','Select source')}</div>
    ${thread()}${dock('Ask a follow-up…',true)}</section></main>`,

  ()=>`<aside class="library">${brand}${btn('ask',I('plus')+'New conversation','fill')}
    ${cap('Workspace')}${btn('case',I('folder')+'Case folders')+btn('diary',I('cal')+'Court diary')+btn('research',I('book')+'Research')}
    ${cap('Recent chats')}${btn('summary','Delivery dispute','selected')+btn('draft','Hearing note')+btn('file2','Invoice comparison')}
    <div class="profile">${avatar}Arjun Mehta</div></aside>
    <main class="chambers"><div class="between">${context()}${ico('files','files','Case files')}</div>
    <div class="conversation"><div class="sun">${building}</div><h1>Delivery dispute</h1>${thread()}</div>${dock('Message Juriva…')}</main>`,

  ()=>`${nav()}<main class="day"><section>${cap('Monday    /    14 December')}<h1>Today’s hearings</h1>
    <div class="schedule">${[['10:30','Sharma v. Kapoor','Court 14 · Final arguments'],['12:15','Verma v. Union of India','Court 3 · Reply'],['14:30','Mehra v. Northfield','Court 8 · Directions']].map(([t,n,l],j)=>btn('event'+j,`<time>${t}</time><span><b>${n}</b><small>${l}</small></span>${I('chev-right')}`)).join('')}</div></section>
    <section class="green">${mark}${cap('Your morning brief')}<h2>Three hearings.<br>One thing to check.</h2><p>Find the signed delivery slips before the first hearing at 10:30.</p>
    ${btn('files','Review documents '+I('arrow-right'))}${dock('Ask about today…',true)}</section></main>`,

  ()=>`${rail()}<main class="margin"><div class="between">${brand}${cap('Case notes   /   01')}</div>
    <section>${cap('Juriva  —  Case analysis')}<h1>What does the record establish?</h1>
    <div class="columns"><article>Two deliveries account for all <b>100 rolls</b> listed on the invoice. ${btn('file0','1')} The buyer’s email disputes the condition of eight rolls. ${btn('file1','2')}
    <p>What remains unclear is whether the damage was present at delivery.</p></article>
    <div>${cap('Sources')}${btn('file0','01  Delivery register')+btn('file1','02  Complaint email')}</div></div></section>
    ${dock('Ask a follow-up…')}</main>`,

  ()=>`<header>${brand}<span class="spacer"></span>${btn('case',I('folder')+'Sharma v. Kapoor')}${avatar}</header>
    <main class="center freq">${cap('Command preview')}<h1>“Prepare a hearing note.”</h1>
    ${bars(108)}<div class="controls">${btn('voice',I('mic')+'Try voice control','voice')+btn('draft',I('pen')+'Review note')}</div>
    </main><footer>${btn('files',I('clip')+'3 source files')}${btn('ask','Type instead '+I('arrow-right'))}</footer>`,

  ()=>`${nav()}<main class="timeline">${context()}<h1>Case chronology</h1>
    <section class="track">${entries.map(([date,month,name,sub,key])=>btn(key,`<time>${date} <em>${month}</em></time><i></i><b>${name}</b><p>${sub}</p>`)).join('')}</section>
    <div class="between">${cap('4 events   /   March 2026')}${btn('summary','View summary '+I('arrow-right'))}</div>
    ${dock('Ask about these dates…')}</main>`,

  ()=>`${nav(ico('case','folder','Open case'))}<main class="center vellum">${cap('Document intelligence')}
    <h1>Ask your documents</h1><section class="stack">${sources.map((s,j)=>btn('file'+j,`<div class="between">${I(['doc','note','files'][j])}<small>0${j+1}</small></div><b>${s}</b><div class="lines"></div>`)).join('')}</section>
    ${dock('Compare these files…')}${btn('files',I('clip')+'3 documents selected')}</main>`,

  ()=>`<header>${brand}${cap('Draft room')}<span class="spacer"></span>${voice()}${avatar}</header>
    <main class="two studio"><section class="edit"><div>${cap('Juriva   /   Review')}<h2>One suggested change</h2><p>Separate the delivery count from the disputed condition of the goods.</p></div>
    <div class="edit-card"><del>The delivery was accepted.</del><ins>Receipt of 100 rolls was recorded.</ins>${btn('revise',I('pen')+'Review change','fill')}</div>
    ${dock('Dictate a revision…',true)}</section>
    <section class="paperfloor"><article class="sheet">${cap('Working draft  /  01')}<h2>Hearing note</h2><em>Sharma Textiles v. Kapoor Traders</em><hr>
    <h3>01 &nbsp; Background</h3><p>The supplier dispatched two consignments in March. <mark id="revision">The delivery was accepted.</mark></p>
    <h3>02 &nbsp; Issue for discussion</h3><p>The buyer reported damage to eight rolls. Compare the complaint with the signed delivery slips.</p></article></section></main>`,

  ()=>`<header>${brand}<span class="spacer"></span>${context()}${ico("voice","sound","Live voice","voice")}${avatar}</header>
    <main class="center moot">${cap('Oral practice   /   Round 01')}<h1>How would you respond?</h1>
    <div class="debate"><article>${cap('Your argument')}<h2>All 100 rolls were delivered.</h2>${btn('file0',I('doc')+'Delivery register')}</article>
    ${I('scale')}<article>${cap('Opposing counsel')}<h2>Receipt says nothing about condition.</h2>${btn('file1',I('note')+'Complaint email')}</article></div>
    ${btn('practice',I('mic')+'Start a 60-second round','voice')}${btn('ask','Type your response')}</main>`,

  ()=>`${nav()}<main class="portico"><section><div>${cap('Juriva   /   Research library')}<h1>Find a source</h1></div>${building}</section>
    ${dock('Search the case record…')}<div class="between"><h3>From this case</h3>${cap('3 documents')}</div>${sourceRows()}</main>`,

  ()=>`${hills()}<header>${brand}<span class="spacer"></span>${ico('case','folder','Case files')}${avatar}</header>
    <main class="center still">${cap('A moment to prepare')}<h1>Where shall we begin?</h1>${dock('Ask Juriva…')}${suggestions()}</main>`,

  ()=>`${rail()}<main class="keys center"><div class="palette"><div class="between">${brand}${voice('Voice')}</div>
    <form>${I('search')}<input aria-label="Find an action" placeholder="Find an action…" autocomplete="off"><button aria-label="Run action">${I('return')}</button></form>
    ${cap('Quick actions')}${commandRows()}</div><p>Choose an action or say it with Live voice.</p></main>`,

  ()=>`<header>${brand}${cap('Evidence map')}<span class="spacer"></span>${voice()}${avatar}</header>
    <main class="two atlas"><div class="chart">
    <svg viewBox="0 0 600 500" preserveAspectRatio="none" aria-hidden="true"><path d="M300 250 Q180 262 163 92 M300 250 Q360 125 460 135 M300 250 Q230 235 126 375 M300 250 Q445 291 445 398"/></svg>
    ${[['summary','Disputed goods','scale'],['file0','Register','doc'],['file1','Email','note'],['file2','Invoice','files'],['draft','Hearing note','pen']].map(([key,t,g])=>btn(key,I(g)+t)).join('')}</div>
    <section class="chat">${cap('Explore a connection')}<h2>Eight disputed rolls</h2><p>The delivery register and the complaint both refer to eight rolls. Check the original entries together.</p>
    ${sourceRows()}${dock('Ask about a link…',true)}</section></main>`
]
const root=document.getElementById('root')
const dialog=document.querySelector('dialog')
let active=0, filter=false, timer, lastFocus
let saved=[]
try{saved=JSON.parse(localStorage.getItem('juriva.designs')||'[]')}catch{}
const style=n=>'d'+n
const scene=n=>`<div class="screen"><div class="scene ${style(n)}">${layouts[n-1]()}</div></div>`
function star(n) {
  return ico('save-'+n,'star',saved.includes(n)?'Remove from shortlist':'Shortlist design',saved.includes(n)?'saved':'')
}
function comparison(a,b){
  const pane=(n,side)=>`<section>
    <div class="between">
      <select aria-label="Choose ${side} design" data-side="${side}">
      ${collection.map(([name],i)=>`<option value="${i+1}" ${i+1===n?'selected':''}>${number(i+1)}   ${name}</option>`).join('')}
      </select>${star(n)}
    </div>
    <div class="thumb"><div class="mini" inert aria-hidden="true">${scene(n)}</div>
      <a href="#${n}" aria-label="Open ${collection[n-1][0]}">${I('expand')}</a>
    </div>
    <h2>${collection[n-1][1]}</h2><p>${collection[n-1][2]}</p>
    <a class="open-design" href="#${n}">Try design ${number(n)} ${I('arrow-right')}</a>
  </section>`
  return `<div class="comparison">
    <div class="mast">${brand}${btn('all',I('grid')+'All designs')}</div>
    <h1>Compare <em>desktop designs</em></h1>
    <div class="pair">${pane(a,'left')}${pane(b,'right')}</div>
  </div>`
}
const resize = new ResizeObserver(entries=>{
  for(const {target,contentRect:r} of entries) {
    if (target.matches('.stage')) {
      const scale=Math.min(1,r.width/1152,r.height/745)
      const screen=target.firstElementChild
      screen.style.width=Math.floor(r.width/scale)+'px'
      screen.style.height=Math.min(Math.floor(r.height/scale),Math.max(840,r.width))+'px'
      screen.style.transform='scale('+scale+')'
    } else target.style.setProperty('--scale',r.width/1200)
  }
})
function render(){
  resize.disconnect()
  if(dialog.open)dialog.close()
  const pair=location.hash.match(/^#compare-(\d+)-(\d+)$/)
  if(pair && pair.slice(1).every(t=>Number(t)>0&&Number(t)<=15)){
    active=0
    document.title='Compare · Juriva'
    root.innerHTML=comparison(Number(pair[1]),Number(pair[2]))
    document.querySelectorAll('.thumb').forEach(t=>resize.observe(t))
    window.scrollTo(0,0)
    return
  }
  const n=Number(location.hash.slice(1))
  active=Number.isInteger(n)&&n>=1&&n<=15?n:0
  if(active){
    const [name,tag]=collection[n-1]
    root.innerHTML=`<div class="viewer">
      <div class="switcher">${btn('all',I('grid')+'<span>All designs</span>','go-all','All designs')}
      <div class="switch-name"><small>${number(n)} / 15</small><b>${name}</b><span>${tag}</span></div>
      <div class="demo-tag">V &nbsp; Voice demo</div>${btn('compare',I('layout')+'<span>Compare</span>','compare','Compare designs')}${star(n)}${ico('prev','arrow-left','Previous design')}${ico('next','arrow-right','Next design')}</div>
      <div class="stage">${scene(n)}</div></div>`
    resize.observe(document.querySelector('.stage'))
  } else {
    root.innerHTML=`<div class="gallery">
      <div class="mast">${brand}${cap('Desktop collection    /    01–15')}</div>
      <div class="intro"><div><h1>Fifteen ways to <em>ask Juriva.</em></h1><p>Open a design and try its voice controls. Each demo runs locally with sample data and the microphone off.</p></div>
      <div class="tabs">${btn('all','All 15',!filter?'on':'')+btn('saved',I('star')+'Shortlist · '+saved.length,filter?'on':'')+btn('compare',I('layout')+'Compare')}</div></div>
      <main class="cards">${collection.map(([name,tag,desc],k)=>{
        const n=k+1
        return filter&&!saved.includes(n)?'':`<article class="sample">
          <div class="thumb"><div class="mini" inert aria-hidden="true">${scene(n)}</div>
          <a href="#${n}" aria-label="Open ${name}">${I('expand')}</a></div>
          <div class="meta"><a href="#${n}"><small>${number(n)}</small>${name}</a>${star(n)}</div>
          <p>${desc}</p></article>`
      }).join('')}</main>
      ${filter&&!saved.length?'<p>Star a design to keep it here.</p>':''}</div>`
    document.querySelectorAll('.thumb').forEach(t=>resize.observe(t))
  }
  document.title=active ? collection[n-1][0]+' · Juriva' : 'Juriva · 15 designs'
}
function go(n){
  if(active===n && !location.hash.startsWith('#compare-')) render()
  else location.hash=n||'all'
}
function popup(title,body){
  clearInterval(timer)
  if(!dialog.open) lastFocus=document.activeElement
  dialog.className=style(active)
  dialog.innerHTML=`<div class="between">${cap('Juriva  /  Interactive demo')}${ico('close','x','Close')}</div><h2 id="modal-title">${title}</h2>${body}`
  dialog.setAttribute('aria-labelledby','modal-title')
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('input, [data-do="close"]')?.focus()
}
const agenda=['Signing and delivery slips','Reply to the affidavit','Directions for the next hearing']
const speech = [
  ['Prepare a note for tomorrow’s hearing.', 'Use the register, email and invoice to create a sample note.', 'Create sample note', 'draft'],
  ['Open my court diary.', 'Show the three scheduled hearings for 14 December.', 'Open diary', 'diary'],
  ['Summarise this case.', 'Read the two delivery entries and the complaint email.', 'Show summary', 'summary']
]
let spoken = 0
function show(action){
  if(action==='voice') spoken = 0
  if(action.startsWith('say-')){
    spoken=Number(action.slice(-1))
    action='voice'
  }
  const [quote,detail,confirmLabel,destination]=speech[spoken]
  const alternatives='<div class="examples">'+cap('Try another command')+speech.map((_,n)=>n===spoken?'':btn('say-'+n,['Hearing note','Court diary','Case summary'][n])).join('')+'</div>'

  if (action.startsWith('file') && action!=='files') {
    const index=Number(action.slice(-1))
    popup(sources[index],`<p>${['12 March · 60 rolls received.<br>14 March · 40 rolls received.<br>19 March · Damage reported to eight rolls.','19 March · From the buyer<br>“Eight rolls from the consignment appear to be damaged. Please arrange an inspection.”','22 March · Invoice 014<br>Two deliveries, 60 and 40 rolls, billed together.'][index]}</p>${btn('files','All documents','fill')}`)
  } else if (action.startsWith('event')) {
    popup(agenda[+action.slice(-1)],'<p>Sample hearing · 14 December</p>'+btn('diary','Back to diary','fill'))
  } else switch(action) {
    case 'voice':
      popup('Listening…',`<div class="listen">${bars()}</div><p>Simulated voice · Microphone off</p>
      <div class="heard">“${quote}”</div>
      ${btn('review',I('arrow-right')+'Preview command','fill')+btn('close','Cancel')+alternatives}`)
      timer=setTimeout(()=>show('review'),3900)
      break
    case 'review':
      popup('Review voice command',`<p>“${quote}”</p><div class="heard">${matter}<br>${detail}</div>
      ${btn(destination,I('check')+confirmLabel,'fill')+btn('close','Cancel')+btn('say-'+spoken,'Replay')+alternatives}`)
      break
    case 'practice': {
      popup('01:00',`<p>How would you respond to the objection about the condition of the goods?</p>${bars()}<p>Practice timer only · Microphone off</p>${btn('close','End round','fill')}`)
      const end=Date.now()+60000
      timer=setInterval(()=>{
        const s=Math.ceil((end-Date.now())/1000)
        if(s<=0) popup('Time’s up','<p>Compare your response with the delivery record.</p>'+btn('file0','View register','fill'))
        else dialog.querySelector('h2').textContent=s===60?'01:00':'00:'+number(s)
      },250)
      break
    }
    case 'ask': popup('Ask Juriva',dock('Try “Open court diary”',true)+'<p>Sample commands only. Try “draft a note” or “show files”.</p>'+commandRows()); break
    case 'research':
    case 'files': popup(action==='files'?'Sample documents':'Search the sample record','<input class="filter" placeholder="Filter documents" aria-label="Filter documents">'+sourceRows()+'<p>No personal files are accessed.</p>');break
    case 'case': popup(matter,'<p>CS (COMM) 412/2025 · Fictional case<br>Next hearing · 14 December, 10:30</p>'+commandRows());break
    case 'diary': popup('Monday, 14 December',agenda.map((v,j)=>btn('event'+j,['10:30','12:15','14:30'][j]+' · '+v,'source')).join(''));break
    case 'revise': popup('Review this change','<p>Replace “The delivery was accepted” with “Receipt of 100 rolls was recorded”.</p>'+btn('apply','Apply to preview','fill')+btn('close','Cancel'));break
    case 'apply':
      document.querySelector('#revision').textContent='Receipt of 100 rolls was recorded.'
      document.querySelector('.edit-card').innerHTML=I('check')+' Change applied '+btn('undo','Undo')
      dialog.close();break
    case 'undo': render();break
    case 'summary': popup('Case summary','<p>Two deliveries totalled 100 rolls. Five days after the second delivery, the buyer reported damage to eight rolls.</p>'+sourceRows()+btn('draft','Prepare a note','fill'));break
    case 'draft': popup('Hearing note','<p>'+matter+' · Sample draft</p><div class="heard">1. Confirm receipt of 60 and 40 rolls.<br>2. Compare the email with the signed slips.<br>3. Check when the damage was first observed.</div>'+btn('files','Check sources','fill')+btn('close','Done'));break
    case 'close':dialog.close();break
  }
}
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-do]')
  if(!target)return
  const key=target.dataset.do
  if(key==='compare'){
    const a=active||saved[0]||1
    const b=saved.find(x=>x!==a)||(a===3?1:3)
    location.hash='compare-'+a+'-'+b
  } else if(key.startsWith('save-')){
    const n=Number(key.slice(5))
    saved=saved.includes(n)?saved.filter(x=>x!==n):[...saved,n]
    try{localStorage.setItem('juriva.designs',JSON.stringify(saved))}catch{}
    if(document.querySelector('.comparison')){
      document.querySelectorAll('[data-do="save-'+n+'"]').forEach(b=>b.outerHTML=star(n))
    } else if(filter&&!active)render()
    else {
      const wrap=target.parentElement
      target.outerHTML=star(n)
      wrap.querySelector('.saved,[data-do^="save-"]').focus({preventScroll:true})
      if(!active)document.querySelector('.tabs [data-do="saved"]').innerHTML=I('star')+'Shortlist · '+saved.length
    }
  } else if(key==='all'||key==='saved'){
    const was=active
    if(!active)filter=key==='saved'
    go(0)
    if(was)requestAnimationFrame(()=>document.querySelector('a[href="#'+was+'"]')?.scrollIntoView({block:'center'}))
  } else if(key==='next'||key==='prev'){
    go((active+(key==='next'?0:13))%15+1)
  } else show(key)
})
document.addEventListener('change',e=>{
  if(e.target.matches('[data-side]')){
    const values=Array.from(document.querySelectorAll('[data-side]'),el=>el.value)
    location.hash='compare-'+values.join('-')
  }
})
document.addEventListener('input',e=>{
  if(!e.target.matches('.filter,.palette input'))return
  const area=e.target.closest('dialog,.palette')
  const q=e.target.value.toLowerCase().trim()
  for(const el of area.querySelectorAll('.command,.source')) el.hidden=!el.textContent.toLowerCase().includes(q)
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const field=e.target.querySelector('input')
  const q=field.value.toLowerCase().trim()
  const key=e.target.closest('.palette')?.querySelector('.command:not([hidden])')?.dataset.do
  if(key) return show(key)
  if(!q)return show('ask')
  const match=[['diary',/hearing date|calendar|diary|today/],['draft',/note|draft|prepare/],['case',/case folder/],['files',/files|document/],['voice',/voice|talk/],['summary',/deliver|dispute|complaint|damage|summary|summar|roll/],['research',/research|search/]].find(([,rx])=>rx.test(q))
  if(match)show(match[0])
  else popup('Try a sample action','<p>This design demo understands these sample commands. No prompt is sent to an AI service.</p>'+commandRows())
})
document.addEventListener('keydown',e=>{
  if(!active||dialog.open||e.target.matches('input')||e.metaKey||e.altKey||e.ctrlKey)return
  if(e.key.toLowerCase()==='v')show('voice')
  if(e.key==='Escape')go(0)
  if(e.key==='ArrowRight')go(active%15+1)
  if(e.key==='ArrowLeft')go((active+13)%15+1)
  if(active===14 && /^[1-4]$/.test(e.key))show(actions[+e.key-1][0])
})
dialog.addEventListener('close',()=>{clearInterval(timer);lastFocus?.focus({preventScroll:true})})
window.addEventListener('hashchange',render)
render()
