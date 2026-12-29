"""Validate the desktop audit and render it as a self-contained HTML file."""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with (root / 'audit/phase13.csv').open(encoding='utf-8', newline='') as file:
    rows = list(csv.DictReader(file))
expected = {'Working locally': 33, 'Partial': 224, 'Missing or preview': 66, 'Live check needed': 6}
assert [x['ID'] for x in rows] == [f'JV-{n:03}' for n in range(1, 330)]
assert len({x['Area'] for x in rows}) == 24
assert Counter(x['Status'] for x in rows) == expected
for row in rows:
    assert all(value and value.strip() and value[0] not in '=+-@' for value in row.values()), row
    for key in ['Code', 'Related tests']:
        for path in row[key].split():
            assert (root / path).is_file(), (row['ID'], path)

page = r"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Juriva · Desktop capability audit</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f8f5;color:#202b2b;font:15px/1.5 system-ui,sans-serif}
main{width:min(1160px,93%);margin:36px auto 100px}header,footer{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header{border-bottom:1px solid #c8cfca;padding-bottom:12px}header b{font-size:20px;letter-spacing:-.8px}
small,footer{color:#586867;font-size:13px}h1{font:normal clamp(32px,5vw,52px)/1.15 Georgia,serif;letter-spacing:-1.3px;margin:32px 0 12px}
p{margin:6px 0 16px;max-width:85ch}a{color:#135b52;overflow-wrap:anywhere}nav,section{display:flex;gap:10px;margin:22px 0}
button,input,select{font:inherit;color:inherit;background:white;border:1px solid #d6dcd8;border-radius:8px;padding:10px;min-width:0}
input{flex:2}select{flex:1}button{cursor:pointer}button:hover,summary:hover{background:#eff4ef}
nav button{text-align:left;flex:1;font-size:14px;padding:12px 18px}nav strong{display:block;font-size:26px;font-weight:550}
button[aria-pressed=true]{background:#18483f;color:white}footer{margin:18px 0 8px}
article{background:white;border:1px solid #d8ddda;border-radius:10px;overflow:hidden}
details+details{border-top:1px solid #e0e4e1}summary{padding:15px;display:grid;grid-template-columns:76px 1fr 1.4fr 150px 14px;gap:16px;align-items:start;cursor:pointer;font-size:14px}
summary b{font-weight:600}summary small{display:block}summary:after{content:'+'}details[open] summary:after{content:'−'}
summary span{color:#424d4b}em{font:500 13px system-ui;text-align:center;background:#eee;padding:5px;border-radius:6px}
.s0{color:#195739;background:#def1e5}.s1{color:#775310;background:#fcf2db}.s2{color:#843937;background:#f9e9e6}.s3{color:#234f85;background:#e6effb}
aside{padding:15px 24px 20px;background:#f4f6f3;font-size:14px}aside a{display:inline-block;margin-right:15px}
@media(max-width:850px){nav,section{flex-wrap:wrap}nav button{flex-basis:30%;padding:10px}input{flex-basis:100%}
summary{grid-template-columns:1fr auto 10px;gap:6px}summary b,summary span{grid-column:1/-1}em{grid-area:1/2}summary:after{grid-area:1/3}}
</style>
<main>
<header><b>Juriva</b><small>Phase 13 · Desktop audit · v0.8.0 development · 0c25f2e</small></header>
<h1>Capability review</h1>
<p>329 original requirements across 24 areas. A partial result means part of the workflow exists and at least one requested step is missing or unconfirmed. Local results combine source review and selected tests. Live checks need a provider or device.</p>
<p><b>Before a firm pilot</b> &nbsp; Review clerk access <a href="#JV-215">JV-215</a>, sensitive cases <a href="#JV-233">JV-233</a>, answer sources <a href="#JV-061">JV-061</a> and scan warnings <a href="#JV-108">JV-108</a>.</p>
<nav aria-label="Filter by result"></nav>
<section><input type="search" aria-label="Search" placeholder="Search by ID, feature or finding">
<select aria-label="Area"><option value="">All areas</option></select>
<select aria-label="Original scope"><option value="">All original scopes</option></select><button id="reset">Reset</button></section>
<footer><b aria-live="polite"></b><span>Open a row for the requirement, source and related tests. Test links indicate area coverage only.</span></footer>
<article></article>
</main>
<script>
const data=__DATA__, states=__STATES__
const get=s=>document.querySelector(s), nav=get('nav'), list=get('article'), field=get('input')
const [area,scope]=document.querySelectorAll('select')
let status=''
function add(parent,type,text){
  const node=document.createElement(type)
  node.textContent=text
  parent.append(node)
  return node
}
for (const [el,key] of [[area,'Area'],[scope,'Original scope']]){
  for(const name of [...new Set(data.map(row=>row[key]))].sort())add(el,'option',name)
  el.onchange=render
}
for (const state of ['',...states]){
  const button=add(nav,'button','')
  add(button,'strong',state?data.filter(row=>row.Status===state).length:data.length)
  button.append(state||'All capabilities')
  button.dataset.filter=state
  button.onclick=()=>{status=state;render()}
}
function render(){
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.filter===status))
  const q=field.value.toLowerCase().trim()
  list.replaceChildren()
  for (const r of data){
    if(status && r.Status!==status || area.value && area.value!==r.Area ||
       scope.value && scope.value!==r['Original scope'] || !Object.values(r).join(' ').toLowerCase().includes(q))continue
    const d=add(list,'details',''), s=add(d,'summary','')
    d.id=r.ID
    add(s,'small',r.ID)
    add(add(s,'b',r.Capability),'small',r.Area)
    add(s,'span',r.Finding)
    add(s,'em',r.Status).className='s'+states.indexOf(r.Status)
    d.ontoggle=()=>{
      if(!d.open||d.children.length>1)return
      const note=add(d,'aside','')
      add(note,'small',r['Original scope']+' · Original references · '+r['Original references'])
      add(note,'p',r.Requirement)
      for(const name of ['Code','Related tests']){
        add(note,'b',name+'  ')
        for(const path of r[name].split(' ')){
          const link=add(note,'a',path)
          const revision=path.startsWith('tests/phase13-')?'main':'0c25f2e53c282193137180373e63e266fb983e26'
          link.href='https://github.com/archit812/JURIVA-AI/blob/'+revision+'/'+path
          link.target='_blank'
          link.rel='noopener noreferrer'
        }
        add(note,'br','')
      }
    }
  }
  get('footer b').textContent=list.childElementCount+' of '+data.length+' shown'
  if(!list.childElementCount)add(list,'aside','No matches. Clear the search or reset your filters.')
}
function reset(){field.value=scope.value=area.value=status='';render()}
field.oninput=render
get('#reset').onclick=reset
for(const a of document.querySelectorAll('main p a'))a.onclick=e=>{
  e.preventDefault()
  reset()
  const d=get(a.hash)
  d.open=true
  d.scrollIntoView({block:'center'})
}
render()
</script></html>"""
output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('Juriva-Phase-13.html')
output.write_text(page.replace('__STATES__', json.dumps(list(expected))).replace(
    '__DATA__', json.dumps(rows).replace('<', r'\u003c')), encoding='utf-8')
print(f'Validated {len(rows)} rows and wrote {output}')
