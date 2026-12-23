/* JURIVA Phase 01 — Launch time UI prototype. One codebase; layout adapts to desktop / tablet / mobile via app.css.
   Routes: #/home  #/m/<matter>/<tool>  #/diary  #/library  #/research  #/assistant  #/scan  #/search
           #/settings/appearance  #/settings/security  #/signin  #/mfa  #/onboarding
   Query:  ?t=1..5 (palette)  &r=paper|dark|original (document reader)  &modal=new|export|hearing|delete|invite */
(() => {
const P = {
  'layout':'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  'folder':'<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  'folder-plus':'<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M12 10v6M9 13h6"/>',
  'search':'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  'spark':'<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  'check-search':'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11l2 2 4-4"/>',
  'doc':'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  'doc-text':'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  'doc-check':'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l2 2 4-4"/>',
  'msg-doc':'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>',
  'msg':'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  'pen':'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  'cal':'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  'book':'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  'lang':'<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
  'target':'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  'shield':'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  'shield-check':'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  'lock':'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  'key':'<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 5l3 3M14 8l2 2"/>',
  'scale':'<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  'files':'<path d="M15 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M15 2v5h5M4 7v13a2 2 0 0 0 2 2h10"/>',
  'upload':'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  'download':'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  'camera':'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
  'phone':'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  'scan':'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  'bell':'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  'settings':'<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  'palette':'<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2a5.6 5.6 0 0 0 5.6-5.6C22 6 17.5 2 12 2"/>',
  'plus':'<path d="M12 5v14M5 12h14"/>',
  'arrow-left':'<path d="M19 12H5M12 19l-7-7 7-7"/>',
  'arrow-right':'<path d="M5 12h14M12 5l7 7-7 7"/>',
  'arrow-up':'<path d="M12 19V5M5 12l7-7 7 7"/>',
  'chev-down':'<path d="m6 9 6 6 6-6"/>',
  'chev-right':'<path d="m9 18 6-6-6-6"/>',
  'x':'<path d="M18 6 6 18M6 6l12 12"/>',
  'check':'<path d="M20 6 9 17l-5-5"/>',
  'check-c':'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 5-5"/>',
  'alert':'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  'info':'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  'clock':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  'mic':'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/>',
  'bookmark':'<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  'copy':'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  'thumb':'<path d="M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 7A2 2 0 0 1 17.5 21H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z"/>',
  'link':'<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  'globe':'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  'users':'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  'history':'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  'trash':'<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  'whatsapp':'<path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
  'mail':'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  'calc':'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>',
  'note':'<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z"/><path d="M15 3v6h6"/>',
  'more':'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  'eye':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  'gavel':'<path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10M16 16l6-6M8 8l6-6M9 7l8 8M21 11l-8-8"/>',
  'grad':'<path d="M22 10 12 5 2 10l10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  'refresh':'<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  'home':'<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  'user':'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  'bold':'<path d="M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z"/>',
  'list':'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  'filter':'<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
  'device':'<rect x="2" y="4" width="14" height="11" rx="1.5"/><path d="M6 19h6M9 15v4"/><rect x="17" y="9" width="5" height="11" rx="1"/>',
  'map':'<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3z"/><path d="M9 3v15M15 6v15"/>',
};
const I = (n, cls='') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]||''}</svg>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------------- Sample data (fictional) ---------------- */
const USER = { name:'Adv. Arjun Mehta', init:'AM', org:'Mehta Law Chambers', role:'Advocate' };
const MATTERS = {
  sharma:{ t:'Sharma Textiles Pvt. Ltd. v. Kapoor Traders', s:'Sharma Textiles v. Kapoor Traders', no:'CS (COMM) 412/2025', court:'Delhi High Court', stage:'Final arguments', next:'Today · 10:30 · Court 14', nd:'Today', docs:14, chats:8, client:'Sharma Textiles Pvt. Ltd.', type:'Commercial suit · recovery', pend:2 },
  verma:{ t:'Anita Verma v. Union of India', s:'Anita Verma v. UoI', no:'W.P.(C) 9034/2026', court:'Delhi High Court', stage:'Counter affidavit', next:'12 Dec · Court 3', nd:'12 Dec', docs:9, chats:5, client:'Anita Verma', type:'Writ · service law' },
  malhotra:{ t:'State v. Rohit Malhotra', s:'State v. Rohit Malhotra', no:'SC 218/2024', court:'Saket Courts', stage:'Bail · prosecution evidence', next:'9 Dec · Court 41', nd:'9 Dec', docs:31, chats:12, client:'Rohit Malhotra', type:'Criminal · BNS s. 318' },
  northfield:{ t:'Mehra Constructions v. Northfield Developers', s:'Mehra v. Northfield', no:'Pre-litigation', court:'Advisory', stage:'Contract review', next:'Client call 8 Dec', nd:'8 Dec', docs:6, chats:3, client:'Mehra Constructions LLP', type:'Contract · construction' },
  oriental:{ t:'Oriental Finserv Ltd. v. Naveen Bansal', s:'Oriental Finserv v. Bansal', no:'CC NI ACT 4410/2025', court:'Patiala House Courts', stage:'Cross-examination', next:'15 Dec · Court 6', nd:'15 Dec', docs:11, chats:4, client:'Oriental Finserv Ltd.', type:'Cheque dishonour · s. 138 NI Act', pend:1 },
  gupta:{ t:'Gupta v. Gupta', s:'Gupta v. Gupta', no:'HMA 771/2025', court:'Tis Hazari Courts', stage:'Mediation', next:'18 Dec · Mediation Centre', nd:'18 Dec', docs:7, chats:3, client:'Meera Gupta', type:'Family · HMA s. 13' },
  moot:{ t:'NLU Moot 2026 — Republic of Indica v. Arvan', s:'NLU Moot 2026', no:'Moot proposition', court:'Moot court', stage:'Memorial due 20 Dec', next:'Memorial · 20 Dec', nd:'20 Dec', docs:4, chats:6, client:'Team 14 (Appellant)', type:'Moot · constitutional' },
};
const TOOLS = [
  ['overview','Workspace','layout','Overview'],
  ['documents','Documents','files','Docs'],
  ['assistant','AI Legal Assistant','spark','Assistant'],
  ['research','Verified Research','check-search','Research'],
  ['summary','Summariser','doc-text','Summary'],
  ['docqa','Ask Your Documents','msg-doc','Ask Docs'],
  ['drafting','Drafting Studio','pen','Drafting'],
  ['contract','Contract Review','doc-check','Contract'],
  ['diary','Court Diary','cal','Diary'],
  ['acts','Bare Acts & Library','book','Bare Acts'],
  ['translate','Legal Translation','lang','Translate'],
  ['arguments','Arguments & Moot','target','Arguments'],
  ['access','Access & Audit','shield','Access'],
];
const GLOBAL = [
  ['home','Case folders','folder','Matters',7],
  ['assistant','Ask Juriva','spark','Ask'],
  ['research','Legal research','check-search','Research'],
  ['diary','Court diary','cal','Diary',3],
  ['library','Bare Acts & Library','book','Acts'],
  ['templates','Drafting templates','pen','Drafts'],
  ['scan','Scan from phone','scan','Scan'],
];

/* ---------------- State / routing ---------------- */
// The embedded demo uses temporary preferences when browser storage is unavailable.
const session = new Map()
const store = {
  get(k, fallback) {
    if (session.has(k)) return session.get(k)
    try { return localStorage.getItem('juriva.'+k) ?? fallback } catch { return fallback }
  },
  set(k, value) {
    session.set(k, value)
    try { localStorage.setItem('juriva.'+k, value) } catch {}
  }
}
let S = {};
function parse() {
  const h = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs=''] = h.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs));
  const seg = path.split('/').filter(Boolean);
  return { seg, q };
}
const go = (h) => { location.hash = h; };
const href = (p) => '#/' + p;
const mob = () => innerWidth < 768, tab = () => innerWidth < 1200 && innerWidth >= 768;

function render() {
  const { seg, q } = parse();
  const root = document.documentElement;
  root.dataset.theme = q.t || store.get('theme','1');
  root.dataset.reader = q.r || store.get('reader','paper');
  root.dataset.size = store.get('size','m');
  root.dataset.motion = store.get('motion','full');
  if (q.freeze !== undefined) { root.dataset.freeze = ''; root.style.setProperty('--freeze', `-${q.freeze}ms`); }
  const path = seg.join('/'); if (S.path === path) root.dataset.same = ''; else delete root.dataset.same; /* no page-enter when only a modal / theme changes */
  S = { seg, q, path };
  const r = seg[0];
  let html;
  if (r === 'signin' || r === 'mfa' || r === 'onboarding') html = AUTH[r](q);
  else if (r === 'm') html = matterShell(seg[1] in MATTERS ? seg[1] : 'sharma', seg[2] || 'overview', q);
  else html = globalShell(r, seg[1], q);
  document.getElementById('root').innerHTML = html + modal(q.modal);
  document.querySelector('.main')?.scrollTo(0,0);
  bind();
  if (q.toast) toast(q.toast, true);
}
addEventListener('hashchange', render);
addEventListener('resize', () => { clearTimeout(window.__rz); window.__rz = setTimeout(render, 120); });

/* ---------------- Shell pieces ---------------- */
function sideFoot() {
  return `<div class="foot col" style="gap:4px">
    <a class="nav ${S.seg[0]==='settings'&&S.seg[1]==='security'?'on':''}" href="${href('settings/security')}">${I('shield-check')}<span class="lbl">Security</span></a>
    <a class="nav ${S.seg[0]==='settings'&&S.seg[1]!=='security'?'on':''}" href="${href('settings/appearance')}">${I('palette')}<span class="lbl">Themes</span></a>
    <div class="row" style="padding:8px 6px 0"><div class="avatar">${USER.init}</div><div class="grow"><div class="small" style="font-weight:600">${USER.name}</div><div class="tiny muted">${USER.org}</div></div><button class="iconbtn" title="Switch workspace">${I('chev-down')}</button></div>
  </div>`;
}
function bottomNav(active) {
  const a = (k,ic,l) => `<a href="${href(k)}" class="${active===k?'on':''}">${I(ic)}<span>${l}</span></a>`;
  return `<nav class="bnav" aria-label="Main">${a('home','folder','Matters')}${a('diary','cal','Diary')}
    <a href="${href('scan')}" aria-label="Scan document"><span class="fab">${I('camera')}</span><span>Scan</span></a>
    ${a('library','book','Acts')}${a('assistant','spark','Ask')}</nav>`;
}
function globalShell(r, sub, q) {
  r = r || 'home';
  const nav = GLOBAL.map(([k,l,ic,sh,c]) => `<a class="nav ${r===k?'on':''}" href="${href(k)}" title="${l}">${I(ic)}<span class="lbl">${tab()?sh:l}</span>${c?`<span class="count">${c}</span>`:''}</a>`).join('');
  const pinned = ['sharma','malhotra','northfield','moot'].map(k => `<a class="nav" href="${href('m/'+k+'/overview')}">${I('folder')}<span class="lbl">${MATTERS[k].s}</span></a>`).join('');
  const V = { home, assistant:()=>assistantView(null), research:()=>researchView(null), diary:diaryGlobal, library:()=>actsView(null), templates:()=>draftingView(null), scan:scanView, search:searchView, settings:()=> sub==='security'?securitySettings():appearance(), notifications, states:statesView };
  const view = (V[r] || home)();
  const titles = { home:'JURIVA', assistant:'Ask Juriva', research:'Legal research', diary:'Court diary', library:'Bare Acts & Library', templates:'Drafting templates', scan:'Scan document', search:'Search', settings: sub==='security'?'Security & privacy':'Themes & reading', notifications:'Notifications', states:'Interaction states' };
  return `<div class="app">
    <aside class="side" aria-label="Sidebar">
      <div class="brand"><div class="logo">J</div><b>JURIVA</b><span class="pill" style="margin-left:auto">${USER.role}</span></div>
      <a class="searchbox" href="${href('search')}">${I('search')}<span class="grow">Search everything</span><span class="kbd">Ctrl K</span></a>
      ${nav}
      <div class="sec eyebrow">Pinned matters</div><div class="pinned">${pinned}</div>
      ${sideFoot()}
    </aside>
    <main class="main">
      <div class="mtop">${r==='home'?`<div class="logo" style="width:30px;height:30px;font-size:15px">J</div>`:`<a class="iconbtn" href="${href('home')}" aria-label="Back">${I('arrow-left')}</a>`}
        <div class="t"><b>${titles[r]||'JURIVA'}</b>${r==='home'?`<span>${USER.org}</span>`:''}</div>
        <a class="iconbtn" href="${href('search')}" aria-label="Search">${I('search')}</a><a class="iconbtn" href="${href('notifications')}" aria-label="Notifications">${I('bell')}</a><a class="avatar" href="${href('settings/appearance')}" style="text-decoration:none;width:30px;height:30px">${USER.init}</a></div>
      ${view}
    </main>
    ${bottomNav(r)}
  </div>`;
}
function matterShell(id, tool, q) {
  const m = MATTERS[id];
  const nav = TOOLS.map(([k,l,ic,sh]) => `<a class="nav ${tool===k?'on':''}" href="${href(`m/${id}/${k}`)}" title="${l}">${I(ic)}<span class="lbl">${tab()?sh:l}</span></a>`).join('');
  const chips = TOOLS.map(([k,l,ic,sh]) => `<a class="chip ${tool===k?'on':''}" href="${href(`m/${id}/${k}`)}">${I(ic)}${sh}</a>`).join('');
  const V = { overview:matterOverview, documents:documentsView, assistant:assistantView, research:researchView, summary:summaryView, docqa:docqaView, drafting:draftingView, editor:editorView, contract:contractView, diary:diaryMatter, acts:actsView, translate:translateView, arguments:argumentsView, access:accessView, search:matterSearch };
  const view = (V[tool] || matterOverview)(id);
  return `<div class="app inmatter">
    <aside class="side" aria-label="Matter tools">
      <a class="nav back" href="${href('home')}">${I('arrow-left')}<span class="lbl">All case folders</span><span class="kbd hide-t" style="margin-left:auto">Alt ←</span></a>
      <div class="mhead"><div class="ico">${I('folder')}</div><div class="grow"><b style="display:block;line-height:1.3">${m.s}</b><span class="small muted">${m.no}</span></div></div>
      <a class="searchbox" href="${href(`m/${id}/search?q=limitation`)}">${I('search')}<span class="grow">Search in this matter</span><span class="kbd">Ctrl F</span></a>
      ${nav}
      ${sideFoot()}
    </aside>
    <main class="main">
      <div class="mtop"><a class="iconbtn" href="${href('home')}" aria-label="All case folders">${I('arrow-left')}</a>
        <div class="t"><b>${m.s}</b><span>${m.no} · ${m.nd}</span></div>
        <a class="iconbtn" href="${href(`m/${id}/search?q=limitation`)}" aria-label="Search in matter">${I('search')}</a><button class="iconbtn" aria-label="More">${I('more')}</button></div>
      <nav class="tabs-m" aria-label="Matter tools">${chips}</nav>
      ${view}
    </main>
  </div>`;
}
const head = (title, sub, acts='') => `<div class="topbar"><div class="grow"><h1>${title}</h1>${sub?`<div class="muted">${sub}</div>`:''}</div>${acts?`<div class="row acts wrap">${acts}</div>`:''}</div>`;
const mhead = (id, title, sub, acts='') => { const m = MATTERS[id]; return `<div class="topbar"><div class="grow"><div class="small muted hide-m">${m.t} · ${m.no}</div><h1>${title}</h1>${sub?`<div class="muted">${sub}</div>`:''}</div>${acts?`<div class="row acts wrap">${acts}</div>`:''}</div>`; };
const qr = () => { let s='', seed=7; for (let i=0;i<121;i++){ seed=(seed*73+11)%101; const x=i%11,y=(i/11)|0; const f=(x<3&&y<3)||(x>7&&y<3)||(x<3&&y>7); s+=`<i class="${f||seed%2?'':'o'}"></i>`; } return `<div class="qr" role="img" aria-label="QR code to pair the JURIVA mobile app">${s}</div>`; };
const tag = (cls, ic, t) => `<span class="tag ${cls}">${ic?I(ic):''}${t}</span>`;

/* ---------------- HOME ---------------- */
function home() {
  const cards = ['sharma','verma','malhotra','northfield','oriental','gupta','moot'].map(k => { const m = MATTERS[k]; return `
    <a class="card click matter" href="${href('m/'+k+'/overview')}" style="text-decoration:none;color:inherit">
      <div class="top"><div class="fico">${I('folder')}</div><span class="pill">${m.stage}</span></div>
      <h3>${m.t}</h3><div class="small muted">${m.no} · ${m.court}</div>
      <div class="meta"><span>${I('cal')}${m.nd}</span><span>${I('doc')}${m.docs}</span><span>${I('msg')}${m.chats}</span>${m.pend?`<span class="tag t-warn" style="margin-left:auto">${I('alert')}${m.pend} from client pending</span>`:''}</div>
    </a>`; }).join('');
  return `<div class="page">
    ${head('Good morning, Arjun','Sunday, 6 December 2026', `<a class="btn hide-m" href="${href('scan')}">${I('scan')}Scan from phone</a><a class="btn pri" href="${href('home?modal=new')}">${I('folder-plus')}New case folder<span class="kbd hide-m" style="border-color:rgba(0,0,0,.25);color:inherit">Ctrl N</span></a>`)}
    <div class="scanban" style="margin-bottom:18px">
      <div class="phone-ico">${I('camera')}</div>
      <div><div class="eyebrow" style="color:var(--accent)">New · JURIVA mobile scanner</div><h2 style="margin:2px 0 4px">Scan court papers straight into a case folder</h2>
        <div class="muted small">No separate scanner app needed. Edge detection, auto-crop, OCR in English and Hindi, and the file lands in the matter you choose — ready for summary and Q&amp;A.</div></div>
      <div class="row acts">${mob()?`<a class="btn pri" href="${href('scan')}" style="width:100%;justify-content:center">${I('camera')}Scan document</a>`:`<div class="row qrwrap">${qr()}<div class="small muted" style="max-width:150px">Scan this QR with your phone to pair the JURIVA app</div></div>`}</div>
    </div>
    <div class="grid g3 stats" style="margin-bottom:26px">
      <a class="card stat click" href="${href('diary')}" style="text-decoration:none;color:inherit"><div class="ico t-info">${I('cal')}</div><div class="grow"><div class="small muted">Hearings this week</div><div class="big">5 hearings · 3 courts</div><div class="small muted">Next: Today 10:30 · Court 14, Delhi HC</div></div></a>
      <a class="card stat click" href="${href('diary')}" style="text-decoration:none;color:inherit"><div class="ico t-warn">${I('clock')}</div><div class="grow"><div class="small muted">Deadlines &amp; limitation</div><div class="big">2 due in 7 days</div><div class="small muted">Counter affidavit · Verma, 10 Dec</div></div></a>
      <a class="card stat click" href="${href('m/sharma/documents')}" style="text-decoration:none;color:inherit"><div class="ico t-ok">${I('phone')}</div><div class="grow"><div class="small muted">From your phone</div><div class="big">3 scans processed</div><div class="small muted">OCR done · filed to 2 matters</div></div></a>
    </div>
    <div class="row wrap" style="margin-bottom:14px;gap:14px"><h2>Case folders</h2><span class="muted">7 open</span><div class="grow"></div>
      <div class="seg hide-m"><button class="on">All</button><button>Hearing this week</button><button>Waiting on client</button></div>
      <button class="btn sm">${I('filter')}Sort: next date</button></div>
    <div class="grid g3">${cards}
      <a class="card newcard click" href="${href('home?modal=new')}" style="text-decoration:none"><div>${I('folder-plus')}<div style="font-weight:600;color:var(--text);margin-top:6px">New case folder</div><div class="small">or drop a case file here</div></div></a>
    </div>
    <h2 style="margin:28px 0 12px">Quick tools</h2>
    <div class="grid g4 keep2">
      ${[['assistant','spark','Ask a legal question','Plain English or Hindi'],['research','check-search','Verified research','Judgments with good-law check'],['templates','pen','Draft from template','Notice, bail, plaint, NDA…'],['library','book','Bare Acts','BNS ↔ IPC mapping']].map(([k,ic,t,s])=>`<a class="card click tpl" href="${href(k)}" style="text-decoration:none;color:inherit"><div class="ico">${I(ic)}</div><div><b>${t}</b><div class="small muted">${s}</div></div></a>`).join('')}
    </div>
  </div>`;
}

/* ---------------- MATTER: Workspace overview ---------------- */
function matterOverview(id) {
  const m = MATTERS[id];
  const tiles = TOOLS.slice(2,12).map(([k,l,ic]) => `<a class="card click tpl" href="${href(`m/${id}/${k}`)}" style="text-decoration:none;color:inherit;padding:14px"><div class="ico">${I(ic)}</div><div class="grow"><b class="ell" style="display:block">${l}</b><div class="tiny muted">${TOOLDESC[k]}</div></div></a>`).join('');
  return `<div class="page">
    ${head(m.t, `${m.no} · ${m.court} · ${m.type}`, `<span class="tag t-info">${I('cal')}${m.next}</span><button class="btn sm" data-toast="Share settings opened">${I('users')}Share</button>`)}
    <a class="searchbox" href="${href(`m/${id}/search?q=limitation`)}" style="padding:12px 14px;margin-bottom:18px">${I('search')}<span class="grow">Search documents, chats, notes, drafts and research in this matter…</span><span class="kbd hide-m">Ctrl F</span></a>
    <div class="split">
      <div class="col" style="gap:18px">
        <div class="grid g4 keep2">
          ${[['Documents',m.docs,'files','documents'],['AI chats',m.chats,'msg','assistant'],['Drafts',3,'pen','drafting'],['Research notes',5,'bookmark','research']].map(([l,n,ic,k])=>`<a class="card click" href="${href(`m/${id}/${k}`)}" style="text-decoration:none;color:inherit;padding:14px"><div class="row muted small">${I(ic)}${l}</div><div style="font-size:1.6em;font-weight:600">${n}</div></a>`).join('')}
        </div>
        <div><div class="row wrap" style="margin-bottom:10px"><h2>Tools for this matter</h2><span class="muted small">Everything you create here is saved to this folder</span></div>
          <div class="grid g2">${tiles}</div></div>
        <div class="card"><div class="row" style="margin-bottom:6px"><h3 class="grow">Recent in this matter</h3><a class="small" href="${href(`m/${id}/access`)}">Activity log</a></div>
          <div class="list">
            ${[['msg','AI chat · “Final hearing arguments”','Today 09:12','assistant'],['doc','Scanned on phone · Order dated 12.10.2026 (OCR ✓)','Yesterday 18:40','documents'],['pen','Draft · Written submissions v2','Yesterday 16:05','editor'],['bookmark','Research · Limitation Act s. 18 — acknowledgment','4 Dec','research'],['note','Note · Client call — ledger original with accountant','4 Dec','overview']].map(([ic,t,d,k])=>`<a class="li" href="${href(`m/${id}/${k}`)}" style="text-decoration:none;color:inherit"><div class="ico">${I(ic)}</div><div class="grow ell">${t}</div><span class="small muted">${d}</span></a>`).join('')}
          </div></div>
      </div>
      <div class="col" style="gap:16px">
        <div class="card"><div class="row"><span class="eyebrow grow">Next hearing</span>${tag('t-ok','check-c','Reminder set')}</div>
          <h2 style="margin:8px 0 2px">${m.next}</h2><div class="small muted">${m.stage} · Previous date 12 Oct 2026</div>
          <div class="row wrap" style="margin-top:12px"><span class="chip">${I('bell')}Push</span><span class="chip">${I('whatsapp')}WhatsApp</span><span class="chip">${I('mail')}Email</span></div></div>
        <div class="drop">${I('upload')}<div class="grow small">Drop files here or <a href="${href(`m/${id}/documents`)}">browse</a></div><a class="btn sm" href="${href('scan')}">${I('camera')}Scan</a></div>
        <div class="card"><div class="row" style="margin-bottom:8px"><h3 class="grow">Notes</h3><button class="btn sm ghost">${I('plus')}Add</button></div>
          <div class="col small" style="gap:10px"><div><b>Client call, 4 Dec</b><div class="muted">Ledger original is with the accountant; collect before 8 Dec. Client confirms no quality complaint was ever emailed.</div></div><div class="hr"></div><div><b>Strategy</b><div class="muted">Lead with s. 18 acknowledgment; keep interest at 18% as fallback to 12%.</div></div></div></div>
        <div class="card"><h3 style="margin-bottom:8px">Parties</h3><div class="small col" style="gap:6px"><div class="row"><span class="tag t-info">Plaintiff</span>${m.client} <span class="muted">(our client)</span></div><div class="row"><span class="tag t-n">Defendant</span>Kapoor Traders</div><div class="row"><span class="tag t-n">Bench</span>Hon'ble Ms. Justice R. Sethi</div></div></div>
      </div>
    </div>
  </div>`;
}
const TOOLDESC = { assistant:'Ask anything · cited answers', research:'Judgments · good-law checked', summary:'Facts · issues · held · ratio', docqa:'Chat with your files', drafting:'Guided first drafts', contract:'Clauses · risks · redlines', diary:'Hearings · limitation', acts:'Sections · BNS mapping', translate:'English ↔ Indian languages', arguments:'Issues · counters · hearing note' };

function matterSearch(id) {
  const q = S.q.q || 'limitation';
  const grp = (t, ic, rows) => `<div class="card"><div class="row" style="margin-bottom:6px">${I(ic)}<h3 class="grow">${t}</h3><span class="small muted">${rows.length}</span></div><div class="list">${rows.map(([a,b,k])=>`<a class="li" href="${href(`m/${id}/${k}`)}" style="text-decoration:none;color:inherit"><div class="grow"><div>${a}</div><div class="small muted">${b}</div></div>${I('chev-right')}</a>`).join('')}</div></div>`;
  return `<div class="page">${mhead(id,'Search in this matter','Results only from this case folder')}
    <div class="searchbox" style="padding:12px 14px">${I('search')}<input class="grow" value="${esc(q)}" style="border:0;background:none;outline:none" aria-label="Search in this matter"><span class="kbd">Esc</span></div>
    <div class="row wrap" style="margin:6px 0 16px"><span class="chip on">All 11</span><span class="chip">Documents 5</span><span class="chip">Chats 3</span><span class="chip">Notes 1</span><span class="chip">Drafts 1</span><span class="chip">Research 1</span></div>
    <div class="grid g2">
      ${grp('Documents','files',[['Written statement · p. 104, para 9','“…the suit is barred by <mark style="background:var(--warn-bg);color:var(--warn)">limitation</mark> as the last invoice…”','docqa'],['Ex. PW1/7 · Email of 14.03.2024 · p. 61','Acknowledgment of balance — relied on for s. 18','docqa'],['Issues framed, 04.03.2026 · p. 190','Issue 2: Whether the suit is within <mark style="background:var(--warn-bg);color:var(--warn)">limitation</mark>?','summary']])}
      ${grp('AI chats','msg',[['Final hearing arguments','Today · “The suit is within limitation…”','assistant'],['Limitation research','2 Dec · s. 18 vs s. 19 Limitation Act','assistant']])}
      ${grp('Research & notes','bookmark',[['Limitation Act, 1963 — s. 18','Saved section · amendment history','acts'],['Note · Strategy','“Lead with s. 18 acknowledgment…”','overview']])}
      ${grp('Drafts','pen',[['Written submissions v2','Para 4 — limitation','editor']])}
    </div></div>`;
}

/* ---------------- Documents (Matter workspace + scan) ---------------- */
function documentsView(id) {
  const rows = [['Plaint with documents','Pleading','58 pp','Uploaded','ok'],['Written statement','Pleading','22 pp','Uploaded','ok'],['Ex. PW1/7 · Email of 14.03.2024','Evidence','2 pp','Scanned on phone · OCR 98%','ok'],['Ledger confirmation (copy)','Evidence','1 p','Scanned · OCR needs review','warn'],['Order dated 12.10.2026','Order','3 pp','Scanned on phone · OCR 99%','ok'],['Tax invoices, 14 nos.','Evidence','14 pp','Processing OCR…','info']];
  return `<div class="page">${mhead(id,'Documents',`${MATTERS[id].docs} files · searchable · used as AI context`,`<a class="btn" href="${href('scan')}">${I('camera')}Scan with phone</a><button class="btn pri" data-toast="File picker opened">${I('upload')}Upload</button>`)}
    <div class="drop" style="margin-bottom:16px">${I('upload')}<div class="grow"><b style="color:var(--text)">Drop PDF, Word or images</b><div class="small">Scanned pages are OCR'd automatically (English, Hindi). Max 200 MB per file.</div></div></div>
    <div class="row wrap" style="margin-bottom:12px"><div class="seg"><button class="on">All</button><button>Pleadings</button><button>Evidence</button><button>Orders</button><button>Drafts</button></div></div>
    <div class="card scrollx" style="padding:6px 10px"><table class="table resp"><thead><tr><th>Name</th><th>Folder</th><th>Pages</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(([n,f,p,s,c])=>`<tr><td><div class="row">${I('doc')}<b>${n}</b></div></td><td class="muted">${f}</td><td class="muted">${p}</td><td>${c==='info'?`<span class="tag t-info spin">${I('refresh')}${s}</span>`:tag('t-'+c, c==='ok'?'check-c':'alert', s)}</td><td><div class="row"><a class="btn sm" href="${href(`m/${id}/summary`)}">Summarise</a><a class="btn sm" href="${href(`m/${id}/docqa`)}">Ask</a></div></td></tr>`).join('')}
    </tbody></table></div></div>`;
}
function scanView() {
  if (innerWidth < 1000) return `<div class="page col" style="gap:14px">
    <div class="row wrap"><span class="chip on">${I('folder')}Sharma Textiles v. Kapoor…</span>${I('chev-down')}<div class="grow"></div><span class="tag t-info">Auto OCR · EN + HI</span></div>
    <div class="camera"><div class="sheet"><i class="t"></i><i></i><i></i><i class="s"></i><i></i><i></i><i></i><i class="s"></i><i></i><i></i></div><div class="edge"></div><div class="lbl">Edges found · hold steady</div></div>
    <div class="row" style="justify-content:space-between"><div class="thumbs"><i></i><i></i></div><button class="shutter" aria-label="Capture page" data-toast="Page 3 captured"></button><button class="btn" data-toast="Saved 3 pages to Sharma Textiles · OCR started">${I('check')}Done (2)</button></div>
    <div class="seg" style="align-self:center"><button>Auto</button><button class="on">Document</button><button>Book (2 pages)</button><button>ID / card</button></div>
    <div class="card small"><div class="row">${I('lock')}<div class="grow">Scans are encrypted on the device and uploaded only to your workspace (India region). Nothing is saved to your phone gallery.</div></div></div>
  </div>`;
  return `<div class="page">${head('Scan from your phone','Use the JURIVA mobile app as your scanner — no third-party scanning apps')}
    <div class="split"><div class="card" style="padding:28px"><div class="row" style="gap:28px;align-items:flex-start;flex-wrap:wrap">
      <div style="transform:scale(1.5);transform-origin:top left;width:144px;height:144px">${qr()}</div>
      <div class="grow col"><h2>Pair your phone in 3 steps</h2>
        <div class="steps" style="flex-direction:column;align-items:flex-start;gap:10px"><div class="step done"><i>1</i>Install JURIVA from Play Store / App Store</div><div class="step on"><i>2</i>Open the app → Scan → “Pair with desktop” and scan this code</div><div class="step"><i>3</i>Pick a case folder and capture pages — they appear here instantly</div></div>
        <div class="note info small">${I('info')}<div class="grow">Pairing code expires in 4:52. Paired devices can be removed any time in Security &amp; privacy.</div></div></div></div></div>
      <div class="card"><h3 style="margin-bottom:8px">Arriving from phone</h3><div class="list">
        <div class="li"><div class="ico">${I('doc')}</div><div class="grow"><b>Tax invoices, 14 nos.</b><div class="small muted">Sharma Textiles · 14 pages</div><div class="bar" style="margin-top:6px"><i style="width:64%"></i></div></div><span class="tag t-info">OCR 64%</span></div>
        <div class="li"><div class="ico">${I('doc')}</div><div class="grow"><b>Order dated 12.10.2026</b><div class="small muted">Sharma Textiles · 3 pages</div></div><span class="tag t-ok">Ready</span></div>
        <div class="li"><div class="ico">${I('doc')}</div><div class="grow"><b>Charge-sheet (Hindi)</b><div class="small muted">State v. Malhotra · 22 pages</div></div><span class="tag t-warn">Review OCR</span></div>
      </div></div></div></div>`;
}

/* ---------------- AI Legal Assistant ---------------- */
function assistantView(id) {
  const ctx = id ? `${MATTERS[id].docs} documents in context` : 'General question · no matter attached';
  const right = id ? `<aside class="rpanel card col" style="gap:12px;overflow:auto"><div class="row"><h3 class="grow">Sources used</h3><span class="small muted">4</span></div>
      ${[['scale','Limitation Act, 1963 — s. 18','Statute · in force','t-ok'],['gavel','Sampuran Singh v. Niranjan Kaur (1999) 2 SCC 679','Judgment · good law','t-ok'],['doc','Ex. PW1/7 · Email of 14.03.2024 · p. 61','Your document','t-info'],['gavel','Khan Bahadur Shapoor Fredoom Mazda v. Durga Prosad, AIR 1961 SC 1236','Judgment · good law','t-ok']].map(([ic,t,s,c])=>`<div class="li" style="align-items:flex-start"><div class="ico">${I(ic)}</div><div class="grow"><div class="small" style="font-weight:600">${t}</div>${tag(c,'',s)}</div></div>`).join('')}
      <div class="note warn small">${I('alert')}<div class="grow"><b>Human review required.</b> AI answers can be wrong; verify citations before filing.</div></div></aside>` : `<aside class="rpanel card col" style="gap:10px"><h3>Try asking</h3>${['What is the limitation for a recovery suit on unpaid invoices?','Explain anticipatory bail under BNSS s. 482 in simple Hindi','Is a WhatsApp message valid as acknowledgment of debt?','Difference between IPC 420 and BNS 318'].map(t=>`<button class="chip" style="white-space:normal;text-align:left;padding:8px 10px" data-ask="${t}">${t}</button>`).join('')}</aside>`;
  return `<div class="page">${id?mhead(id,'AI Legal Assistant','Answers grounded in Indian statutes, case law and this matter\'s files'):head('Ask Juriva','Answers grounded in Indian statutes and case law, with citations')}
    <div class="row wrap selrow" style="margin:-8px 0 14px"><span class="sel">${I('map')}Jurisdiction: India · Delhi HC ${I('chev-down')}</span><span class="sel">${I('lang')}Answer in: English ${I('chev-down')}</span><span class="sel">${I('book')}Sources: Statutes + Judgments${id?' + Matter files':''} ${I('chev-down')}</span></div>
    <div class="chatwrap"><div class="chat">
      <div class="msgs" id="msgs">
        <div class="q">${id?'Is our suit within limitation? Last invoice is 18 Jan 2022 and the suit was filed on 2 Feb 2025.':'What is the limitation period for filing a money recovery suit on unpaid invoices?'}</div>
        <div class="a"><div class="who">${I('spark')}<b>Juriva</b><span>${id?'Read 14 documents + 6 authorities · 21 s':'Checked 3 statutes + 4 judgments · 9 s'}</span>${tag('t-ok','shield-check','Citations verified')}</div>
          ${id?`<div>Yes — likely within limitation, because of a written acknowledgment.</div><ol>
            <li><div><b>Base period is three years.</b> Under Article 113/14 of the Schedule to the Limitation Act, time runs from the date of each invoice; for 18 Jan 2022 it would end on 18 Jan 2025.<div class="srcs"><span class="chip src">${I('scale')}Limitation Act, Sch. Art. 14</span></div></div></li>
            <li><div><b>A fresh period starts from the acknowledgment.</b> The defendant's email of 14 Mar 2024 admits the balance in writing and is signed — s. 18 restarts limitation to 14 Mar 2027.<div class="srcs"><span class="chip src">${I('doc')}Ex. PW1/7 · p. 61 ¶ 2</span><span class="chip src">${I('scale')}Limitation Act, s. 18</span><span class="chip src">${I('gavel')}Sampuran Singh (1999) 2 SCC 679</span></div></div></li>
            <li><div><b>Risk:</b> the defendant pleads the email was “without prejudice” (WS para 9). Courts look at substance, not the label.<div class="srcs"><span class="chip src">${I('doc')}Written statement · p. 104 ¶ 9</span></div></div></li></ol>`
          :`<div>For a suit to recover money due on unpaid invoices, the period is generally <b>three years</b>.</div><ol>
            <li><div><b>Article 14 / Article 113</b> of the Schedule to the Limitation Act, 1963 — three years from the date of delivery / when the right to sue accrues.<div class="srcs"><span class="chip src">${I('scale')}Limitation Act, Sch. Art. 14</span></div></div></li>
            <li><div><b>A written, signed acknowledgment</b> made before expiry restarts the period (s. 18). A part-payment does the same (s. 19).<div class="srcs"><span class="chip src">${I('scale')}s. 18</span><span class="chip src">${I('scale')}s. 19</span></div></div></li>
            <li><div><b>Commercial suits</b> above ₹3 lakh go to the Commercial Court and need pre-institution mediation unless urgent relief is sought.<div class="srcs"><span class="chip src">${I('scale')}Commercial Courts Act, s. 12A</span><span class="chip src">${I('gavel')}Patil Automation (2022) 10 SCC 1</span></div></div></li></ol>`}
          <div class="row wrap" style="margin-top:10px"><button class="btn sm">${I('bookmark')}Save to matter</button><button class="btn sm">${I('pen')}Use in draft</button><button class="btn sm">${I('lang')}Translate to Hindi</button><div class="grow"></div><button class="iconbtn" aria-label="Copy">${I('copy')}</button><button class="iconbtn" aria-label="Helpful">${I('thumb')}</button></div>
        </div>
      </div>
      <form class="composer" id="composer"><textarea id="ask" rows="1" placeholder="Ask any legal question — English, हिन्दी, தமிழ், मराठी…"></textarea>
        <div class="tools"><button type="button" class="iconbtn" aria-label="Attach">${I('plus')}</button><button type="button" class="btn sm ghost">${I('upload')}Upload</button><button type="button" class="btn sm ghost hide-m">${I('check-search')}Deep research</button><button type="button" class="iconbtn" aria-label="Voice">${I('mic')}</button><button class="send" aria-label="Send">${I('arrow-up')}</button></div></form>
      <div class="hint hide-m"><span><span class="kbd">Enter</span> send</span><span><span class="kbd">/</span> tools</span><span>${I('files')} ${ctx}</span><span>${I('lock')} Not used to train AI</span></div>
    </div>${right}</div></div>`;
}

/* ---------------- Verified Research ---------------- */
function researchView(id) {
  const res = [
    ['Sampuran Singh v. Niranjan Kaur','(1999) 2 SCC 679 · Supreme Court · 3 judges','Acknowledgment under s. 18 must be made before expiry of the prescribed period and must relate to a subsisting liability.','ok','Good law','Followed 214 · Distinguished 12'],
    ['Khan Bahadur Shapoor Fredoom Mazda v. Durga Prosad Chamaria','AIR 1961 SC 1236 · Supreme Court','A statement need not amount to a promise to pay; admission of jural relationship suffices for acknowledgment.','ok','Good law','Followed 530'],
    ['Tilak Ram v. Nathu','AIR 1967 SC 935 · Supreme Court','Acknowledgment must be signed by the party against whom the right is claimed.','warn','Doubted in part','Doubted by 2 later benches · read para 9'],
    ['M/s. Rama Builders v. Hari Om Traders','2009 SCC OnLine Del 1180 · Delhi HC','Email without signature held insufficient as acknowledgment.','err','Overruled','Overruled by Div. Bench, 2019 (IT Act s. 3A e-signature)'],
  ];
  return `<div class="page">${id?mhead(id,'Verified Legal Research','Semantic search across judgments, bare acts, rules and notifications'):head('Legal research','Semantic search across judgments, bare acts, rules and notifications')}
    <div class="searchbox" style="padding:12px 14px">${I('search')}<input class="grow" value="Is an email a valid acknowledgment of debt under section 18 Limitation Act?" style="border:0;background:none;outline:none" aria-label="Research query"><button class="btn sm pri">Search</button></div>
    <div class="row wrap" style="margin:6px 0 16px"><span class="chip on">Judgments 128</span><span class="chip">Bare acts 6</span><span class="chip">Rules 4</span><span class="chip">Notifications 2</span><span class="chip">${I('filter')}Court: SC, Delhi HC</span><span class="chip">Year: any</span><span class="chip">${I('shield-check')}Hide overruled</span></div>
    <div class="split"><div class="col">
      <div class="note info small">${I('spark')}<div class="grow"><b>Research brief.</b> Email can be an acknowledgment if it is authenticated/signed (incl. electronic signature) and admits a subsisting liability. Leading authority: <a href="#">Sampuran Singh</a>. One older Delhi HC view is overruled — avoid citing it.</div></div>
      ${res.map(([t,c,h,s,st,tr])=>`<div class="card"><div class="row" style="align-items:flex-start"><div class="grow"><h3><a href="#" style="color:var(--text)">${t}</a></h3><div class="small muted">${c}</div></div>${tag('t-'+s, s==='ok'?'check-c':'alert', st)}</div>
        <p style="margin:10px 0">${h}</p><div class="row wrap small muted"><span>${I('history')} ${tr}</span><div class="grow"></div><button class="btn sm">${I('eye')}Open source text</button><button class="btn sm">${I('bookmark')}Save${id?' to matter':''}</button><button class="btn sm ghost">${I('copy')}Cite</button></div></div>`).join('')}
    </div>
    <aside class="card col" style="gap:12px"><div class="row"><h3 class="grow">Citation check</h3>${tag('t-ok','shield-check','Live')}</div>
      <div class="small muted">Every citation is linked to the source paragraph and checked against later treatment.</div>
      ${[['Good law','Followed or not adversely treated','t-ok'],['Doubted / distinguished','Read before relying','t-warn'],['Overruled / reversed','Do not cite','t-err'],['Source located','Paragraph link verified','t-info']].map(([a,b,c])=>`<div class="row">${tag(c,'',a)}<span class="small muted">${b}</span></div>`).join('')}
      <div class="hr"></div><h3>Source viewer</h3>
      <div class="paper small" style="padding:16px 18px"><div class="pno">(1999) 2 SCC 679 · para 10</div><p>…the acknowledgment must be made <mark>before the expiration of the prescribed period</mark> and must be in writing signed by the party against whom such right is claimed…</p></div>
      <button class="btn sm">${I('link')}Copy deep link to para 10</button></aside></div></div>`;
}

/* ---------------- Summariser ---------------- */
function summaryView(id) {
  return `<div class="page">${mhead(id,'Judgment & Document Summariser','Structured summary of any judgment, charge-sheet, contract or record', `<span class="sel">${I('doc')}Order dated 12.10.2026 ${I('chev-down')}</span><button class="btn">${I('download')}Export</button>`)}
    <div class="row wrap" style="margin:-6px 0 14px"><div class="seg"><button class="on">Judgment</button><button>Charge-sheet</button><button>Contract</button><button>Record</button></div><div class="seg"><button class="on">Detailed</button><button>Short brief</button></div>${tag('t-ok','check-c','OCR 99% · 3 pages')}</div>
    <div class="split wide"><div class="card col" style="gap:16px">
      ${[['Facts','The plaintiff supplied fabric worth ₹48.6 lakh under 14 invoices (Jan 2021 – Jan 2022). The defendant paid ₹6 lakh and stopped. On 14.03.2024 the defendant emailed admitting the balance.',['¶ 2','¶ 3']],['Issues','(1) Whether the suit is within limitation. (2) Whether the defendant is liable for ₹42.6 lakh with interest. (3) Whether the quality objection is maintainable.',['¶ 5']],['Held','Leave to defend refused on issue 1; the email dated 14.03.2024 prima facie constitutes acknowledgment under s. 18. Matter listed for final arguments.',['¶ 11','¶ 12']],['Ratio decidendi','A signed electronic communication admitting a subsisting liability, made before expiry, extends limitation under s. 18 read with s. 3A IT Act.',['¶ 11']],['Relevant paragraphs','¶ 9 (defence of “without prejudice”), ¶ 11 (acknowledgment analysis), ¶ 12 (directions).',[]]].map(([h,t,p])=>`<div class="sumsec"><div class="eyebrow" style="color:var(--accent)">${h}</div><div style="margin-top:4px">${t} ${p.map(x=>`<span class="para-ref">${x}</span>`).join(' ')}</div></div>`).join('')}
      <div class="row wrap"><button class="btn sm">${I('bookmark')}Save to matter notes</button><a class="btn sm" href="${href(`m/${id}/docqa`)}">${I('msg-doc')}Ask questions about this</a><a class="btn sm" href="${href(`m/${id}/translate`)}">${I('lang')}Translate summary</a></div>
      <div class="note warn small">${I('alert')}<div class="grow">Summary is AI-generated. Paragraph links open the exact text — check before relying.</div></div>
    </div>
    <div class="col"><div class="row"><span class="eyebrow grow">Source · page 2 of 3</span><div class="seg"><button class="${S.q.r!=='dark'&&S.q.r!=='original'?'on':''}" data-reader="paper">Paper</button><button data-reader="dark">Dark</button><button data-reader="original">Original</button></div></div>
      <div class="paper"><h4>IN THE HIGH COURT OF DELHI AT NEW DELHI</h4><div class="pno" style="text-align:center;margin-bottom:12px">CS (COMM) 412/2025 · Order dated 12.10.2026</div>
      <p><span class="para">9.</span>The defendant contends that the email was sent “without prejudice” during settlement talks and cannot be read against it.</p>
      <p><span class="para">11.</span><mark>The email dated 14.03.2024, bearing the authorised signatory's electronic signature, unequivocally admits the outstanding balance.</mark> It was sent before the expiry of the period of limitation and therefore satisfies the requirements of Section 18 of the Limitation Act, 1963.</p>
      <p><span class="para">12.</span>Leave to defend on the plea of limitation is declined. List for final arguments on 06.12.2026.</p></div></div></div></div>`;
}

/* ---------------- Ask Your Documents ---------------- */
function docqaView(id) {
  return `<div class="page">${mhead(id,'Ask Your Documents','Chat with PDFs, Word files and phone scans — answers point to the exact page and paragraph', `<span class="sel">${I('files')}3 documents selected ${I('chev-down')}</span>`)}
    <div class="split wide"><div class="chat card" style="min-height:560px">
      <div class="msgs" id="msgs">
        <div class="q">Where does the defendant first raise the quality objection?</div>
        <div class="a"><div class="who">${I('spark')}<b>Juriva</b><span>Searched 3 documents · 83 pages</span></div>
          <div>The quality objection is raised for the first time in the <b>written statement</b>, para 9. No earlier email or letter mentions quality.</div>
          <div class="srcs" style="margin-top:8px"><span class="chip src on">${I('doc')}Written statement · p. 104 ¶ 9</span><span class="chip src">${I('doc')}Ex. PW1/7 · p. 61 ¶ 2</span></div>
          <div class="small muted" style="margin-top:8px">Checked: plaint (58 pp), email chain Ex. PW1/7 (2 pp), written statement (22 pp).</div></div>
        <div class="q">Did they ever dispute the amount?</div>
        <div class="a"><div class="who">${I('spark')}<b>Juriva</b></div><div>No. The written statement disputes liability on quality, but does not dispute the figure of ₹42,60,000.</div><div class="srcs" style="margin-top:8px"><span class="chip src">${I('doc')}Written statement · p. 103 ¶ 6</span></div>
          <div class="note info small" style="margin-top:10px">${I('info')}<div class="grow">Not found: no document mentions a credit note. Answer limited to the 3 selected files.</div></div></div>
      </div>
      <form class="composer" id="composer"><textarea id="ask" rows="1" placeholder="Ask about the selected documents…"></textarea><div class="tools"><span class="chip">${I('doc')}WS</span><span class="chip">${I('doc')}Plaint</span><span class="chip">${I('doc')}Ex. PW1/7</span><button class="send" aria-label="Send">${I('arrow-up')}</button></div></form>
    </div>
    <div class="col"><div class="row"><span class="eyebrow grow">Written statement · page 104</span><span class="tag t-info">Scanned · OCR 97%</span></div>
      <div class="paper"><div class="pno">Page 104</div><p><span class="para">8.</span>That the contents of para 8 of the plaint are denied save as matter of record.</p>
      <p><span class="para">9.</span><mark>That the goods supplied under invoices dated 02.11.2021 to 18.01.2022 were of inferior quality and not as per the agreed specifications, and the defendant is therefore not liable to pay the alleged balance.</mark> The email dated 14.03.2024 was sent without prejudice.</p>
      <p><span class="para">10.</span>That the suit is barred by limitation as the last invoice is dated 18.01.2022.</p></div>
      <div class="row small muted">${I('arrow-left')} p. 103 <div class="grow"></div> p. 105 ${I('arrow-right')}</div></div></div></div>`;
}

/* ---------------- Drafting ---------------- */
const TPLS = [['Legal notice','Recovery, cheque bounce, eviction','mail'],['Bail application','Regular / anticipatory · BNSS','gavel'],['Plaint','Recovery, injunction, commercial','doc-text'],['Written statement','Para-wise reply','doc-text'],['Affidavit','Evidence, verification, general','doc-check'],['NDA','Mutual / one-way','lock'],['Employment contract','With IP & non-solicit','users'],['Lease / rent agreement','Residential / commercial','home'],['Will','Simple / with trust','note'],['Power of attorney','General / special','key'],['Reply to tax notice','GST / Income-tax','calc']];
function draftingView(id) {
  return `<div class="page">${id?mhead(id,'AI Drafting Studio','Answer a few guided questions — get a first draft you can edit and export'):head('Drafting templates','Core template library · Indian courts and law')}
    <div class="split"><div class="col">
      <div class="row wrap"><div class="searchbox grow" style="margin:0">${I('search')}<span>Search 11 core templates</span></div><div class="seg hide-m"><button class="on">All</button><button>Litigation</button><button>Contracts</button><button>Personal</button><button>Tax</button></div></div>
      <div class="grid g3">${TPLS.map(([t,s,ic],i)=>`<div class="card click tpl ${i===0?'':''}" style="${i===0?'border-color:var(--accent);background:var(--selected)':''}"><div class="ico">${I(ic)}</div><div><b>${t}</b><div class="small muted">${s}</div></div></div>`).join('')}</div>
    </div>
    <div class="card col"><div class="row"><h3 class="grow">Legal notice · recovery</h3><span class="small muted">Step 2 of 4</span></div>
      <div class="steps"><div class="step done"><i>✓</i>Parties</div><div class="step on"><i>2</i>Claim</div><div class="step"><i>3</i>Demand</div><div class="step"><i>4</i>Review</div></div>
      <div class="field"><label>Amount due (₹)</label><input class="input" value="42,60,000"></div>
      <div class="field"><label>Basis of claim</label><select class="input"><option>Unpaid invoices for goods supplied</option></select></div>
      <div class="field"><label>Key dates</label><input class="input" value="Invoices 02.11.2021 – 18.01.2022; acknowledgment email 14.03.2024"></div>
      <div class="field"><label>Interest claimed</label><div class="seg"><button>None</button><button>12%</button><button class="on">18% p.a.</button><button>Custom</button></div></div>
      <div class="field"><label>Language</label><div class="seg"><button class="on">English</button><button>हिन्दी</button><button>Bilingual</button></div></div>
      ${id?`<div class="note info small">${I('files')}<div class="grow">Facts pre-filled from 3 documents in this matter. Check every field.</div></div>`:''}
      <div class="row"><button class="btn">Back</button><div class="grow"></div><a class="btn pri" href="${href(`m/${id||'sharma'}/editor`)}">${I('spark')}Generate draft</a></div></div></div></div>`;
}
function editorView(id) {
  return `<div class="page">${mhead(id,'Legal notice — recovery of ₹42,60,000','Draft v1 · autosaved 10:42 · saved to this matter', `<button class="btn">${I('history')}Versions</button><a class="btn pri" href="${href(`m/${id}/editor?modal=export`)}">${I('download')}Export</a>`)}
    <div class="split"><div class="col"><div class="toolbar"><button class="iconbtn">${I('bold')}</button><button class="iconbtn">${I('list')}</button><select class="input" style="width:auto;padding:5px 8px"><option>Body</option></select><div class="grow"></div><button class="btn sm ghost">${I('check-search')}Check citations</button><button class="btn sm ghost">${I('lang')}Translate</button></div>
      <div class="editor"><p style="text-align:right">Date: 06.12.2026</p><p><b>By Registered Post A.D. / Email</b></p><p>To,<br>M/s Kapoor Traders, through its Proprietor,<br>14, Chandni Chowk, Delhi – 110006</p>
      <p style="text-align:center"><b><u>LEGAL NOTICE FOR RECOVERY OF ₹42,60,000/-</u></b></p>
      <p>Under instructions from and on behalf of my client, M/s Sharma Textiles Pvt. Ltd., I hereby serve upon you the following notice:</p>
      <p>1. That my client supplied fabric to you under 14 tax invoices dated 02.11.2021 to 18.01.2022 aggregating ₹48,60,000/-, of which you paid only ₹6,00,000/-.</p>
      <p>2. <span class="ai">That by your email dated 14.03.2024 you unequivocally acknowledged the outstanding balance of ₹42,60,000/-, which constitutes an acknowledgment under Section 18 of the Limitation Act, 1963.</span></p>
      <p>3. That you are hereby called upon to pay ₹42,60,000/- with interest @ 18% p.a. within 15 days of receipt of this notice, failing which my client shall initiate proceedings at your risk as to costs.</p></div></div>
    <aside class="card col" style="gap:12px"><div class="row">${I('spark')}<h3 class="grow">AI revision</h3></div>
      <div class="note info small"><div class="grow"><b>Para 2 was added by AI</b> from Ex. PW1/7. Accept or edit.</div></div>
      <div class="row"><button class="btn sm pri">${I('check')}Accept</button><button class="btn sm">${I('x')}Reject</button></div><div class="hr"></div>
      <div class="field"><label>Ask for a change</label><textarea class="input" placeholder="e.g. Make tone firmer, add pre-institution mediation under s. 12A"></textarea></div>
      <div class="row wrap">${['Firmer tone','Shorter','Add s. 12A mediation','Hindi version'].map(x=>`<span class="chip">${x}</span>`).join('')}</div>
      <div class="hr"></div><h3>Checks</h3>
      <div class="col small" style="gap:8px"><div class="row">${tag('t-ok','check-c','Parties match matter')}</div><div class="row">${tag('t-ok','check-c','Citations verified (1)')}</div><div class="row">${tag('t-warn','alert','Defendant address not in file')}</div></div></aside></div></div>`;
}

/* ---------------- Contract review ---------------- */
function contractView(id) {
  const risks = [['err','High','Unlimited indemnity by contractor','Cl. 14.2 makes Mehra liable for “all losses howsoever arising”, with no cap.','14.2','Contractor shall indemnify the Owner against <del>all losses howsoever arising</del> <ins>direct losses caused by its proven negligence, capped at 100% of the Contract Price</ins>.'],['err','High','Payment withheld at Owner\'s discretion','Cl. 9.4 lets the Owner withhold any running bill “at its sole discretion”.','9.4',''],['warn','Medium','Liquidated damages without a cap','0.5% per day with no ceiling (Cl. 11.1).','11.1',''],['warn','Medium','Termination for convenience — one-sided','Only the Owner may terminate on 7 days\' notice (Cl. 18.3).','18.3','']];
  return `<div class="page">${mhead(id,'Contract Review','Construction Agreement — Northfield Developers (Owner) & Mehra Constructions (Contractor) · 34 pages', `<span class="sel">${I('user')}Reviewing for: Contractor ${I('chev-down')}</span><button class="btn">${I('download')}Export redlines (.docx)</button>`)}
    <div class="grid g4 keep2" style="margin-bottom:16px">
      <div class="card"><div class="small muted">Overall risk</div><div style="font-size:1.4em;font-weight:600;color:var(--err)">High</div><div class="gauge" style="margin-top:8px"><i class="r"></i><i class="r"></i><i class="w"></i><i class="w"></i><i></i></div></div>
      <div class="card"><div class="small muted">Key clauses found</div><div style="font-size:1.4em;font-weight:600">18</div></div>
      <div class="card"><div class="small muted">Risky terms</div><div style="font-size:1.4em;font-weight:600">2 high · 2 medium</div></div>
      <div class="card"><div class="small muted">Missing clauses</div><div style="font-size:1.4em;font-weight:600;color:var(--warn)">3</div></div></div>
    <div class="split"><div class="col">
      <div class="note warn">${I('alert')}<div class="grow"><b>Plain-language summary.</b> This contract shifts most risk to Mehra: unlimited indemnity, payments the Owner can withhold at will, and uncapped delay penalties. There is no force-majeure clause and no price-escalation clause. Negotiate clauses 14.2 and 9.4 before signing.</div></div>
      ${risks.map(([c,l,t,d,cl,red],i)=>`<div class="risk"><span class="dot" style="background:var(--${c})"></span><div><div class="row wrap"><b>${t}</b>${tag('t-'+c,'',l+' risk')}<span class="small muted">Cl. ${cl}</span></div><div class="small muted" style="margin-top:4px">${d}</div>${red?`<div class="card flat small" style="margin-top:10px;padding:12px"><div class="eyebrow" style="margin-bottom:4px">Suggested redline</div>${red}</div><div class="row" style="margin-top:8px"><button class="btn sm pri">${I('check')}Accept redline</button><button class="btn sm">Edit</button><button class="btn sm ghost">Dismiss</button></div>`:''}</div><button class="iconbtn" aria-label="Open clause">${I('chev-right')}</button></div>`).join('')}
    </div>
    <aside class="col"><div class="card"><h3 style="margin-bottom:8px">Missing clauses</h3><div class="col small" style="gap:8px">${['Force majeure','Price escalation for materials','Dispute resolution — arbitration seat'].map(x=>`<div class="row">${tag('t-warn','alert','Missing')}${x}<div class="grow"></div><button class="btn sm ghost">${I('plus')}Add</button></div>`).join('')}</div></div>
      <div class="card"><h3 style="margin-bottom:8px">Key clauses <span class="muted small">· 8 of 18 shown</span></h3><div class="list small">${[['Parties & scope','Cl. 1–2'],['Contract price · ₹6.4 Cr','Cl. 8'],['Payment terms','Cl. 9'],['Completion · 18 months','Cl. 10'],['Liquidated damages','Cl. 11'],['Indemnity','Cl. 14'],['Termination','Cl. 18'],['Governing law · India','Cl. 22']].map(([a,b])=>`<div class="li" style="padding:7px 2px"><span class="grow">${a}</span><span class="muted">${b}</span></div>`).join('')}</div></div></aside></div></div>`;
}

/* ---------------- Court diary ---------------- */
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate()+n); return x; }
function addMonths(d, n) { const x = new Date(d); const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth()+n); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth()+1, 0).getDate())); return x; }
/* Limitation: period runs from the day AFTER the trigger (s. 12(1) Limitation Act); if it ends on a court holiday, file next working day (s. 4). */
function limitation(trigger, amount, unit, holidays=[]) {
  const start = new Date(trigger + 'T00:00:00');
  let end = unit === 'days' ? addDays(start, amount) : addMonths(start, unit === 'years' ? amount*12 : amount);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  while (end.getDay() === 0 || holidays.includes(iso(end))) end = addDays(end, 1);
  return end;
}
console.assert(limitation('2024-03-14', 3, 'years').getDate() === 15, 'limitation: 14 Mar 2027 is a Sunday → rolls to Monday 15 Mar 2027');
console.assert(limitation('2026-01-01', 30, 'days').getDate() === 31, 'limitation: 30 days from 1 Jan → 31 Jan');
const fmt = d => d.toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
function limCalc() {
  return `<div class="card col" id="limcalc"><div class="row">${I('calc')}<h3 class="grow">Limitation calculator</h3></div>
    <div class="field"><label>Proceeding</label><select class="input" id="lim-kind">
      <option value="3|years">Suit for money due (Art. 14/113) — 3 years</option><option value="90|days">Appeal to High Court from decree (Art. 116) — 90 days</option><option value="30|days">Appeal to District Court (Art. 116) — 30 days</option><option value="30|days">Cheque dishonour complaint (s. 142 NI Act) — 30 days</option><option value="90|days">Special leave petition (Art. 133 / SC Rules) — 90 days</option><option value="12|years">Possession of immovable property (Art. 65) — 12 years</option></select></div>
    <div class="field"><label>Time starts from (trigger date)</label><input class="input" type="date" id="lim-date" value="2024-03-14"></div>
    <label class="row small"><input type="checkbox" checked> Exclude court holidays (Delhi HC calendar 2027)</label>
    <div class="note ok" id="lim-out"></div>
    <div class="small muted">Excludes the trigger day (s. 12) and moves to the next working day if the court is closed (s. 4). Time spent obtaining certified copies is not added — enter it below if applicable.</div>
    <button class="btn sm" data-toast="Deadline added to Court Diary with reminders 7, 3 and 1 day before">${I('plus')}Add as deadline</button></div>`;
}
function diaryMatter(id) {
  return `<div class="page">${mhead(id,'Court Diary','Hearings and deadlines for this matter', `<a class="btn pri" href="${href(`m/${id}/diary?modal=hearing`)}">${I('plus')}Add hearing or deadline</a>`)}
    <div class="split"><div class="col">
      ${[['06','Dec','Final arguments','Court 14 · Item 23 · 10:30 · Hon\'ble Ms. Justice R. Sethi','t-info','Today'],['08','Dec','Collect original ledger from client','Task · before filing additional documents','t-warn','Deadline'],['14','Mar','Limitation backstop (s. 18)','From acknowledgment 14.03.2024 → 15.03.2027','t-err','Limitation']].map(([d,m,t,s,c,l])=>`<div class="card row" style="align-items:flex-start"><div class="datebox"><b>${d}</b><span>${m}</span></div><div class="grow"><div class="row wrap"><b>${t}</b>${tag(c,'',l)}</div><div class="small muted">${s}</div><div class="row wrap" style="margin-top:8px"><span class="chip">${I('bell')}1 day before</span><span class="chip">${I('whatsapp')}WhatsApp 8:00</span><span class="chip">${I('mail')}Email</span></div></div><button class="iconbtn">${I('more')}</button></div>`).join('')}
      <div class="card"><h3 style="margin-bottom:8px">Hearing history</h3><table class="table resp"><thead><tr><th>Date</th><th>Purpose</th><th>Outcome</th></tr></thead><tbody>
        <tr><td>12 Oct 2026</td><td>Leave to defend</td><td class="muted">Declined on limitation; listed for final arguments</td></tr><tr><td>04 Mar 2026</td><td>Framing of issues</td><td class="muted">3 issues framed</td></tr><tr><td>18 Nov 2025</td><td>First hearing</td><td class="muted">Summons issued</td></tr></tbody></table></div>
    </div>${limCalc()}</div></div>`;
}
function diaryGlobal() {
  const ev = {1:[['h','Gupta · mediation']],3:[['h','Verma · Court 3']],6:[['h','Sharma · Ct 14'],['h','Oriental · Ct 6']],8:[['dl','Ledger original']],9:[['h','Malhotra · bail']],10:[['dl','Verma counter aff.']],12:[['h','Verma · Ct 3']],15:[['h','Oriental · Ct 6']],18:[['h','Gupta · mediation']],20:[['dl','Moot memorial']],24:[['lm','Appeal limit · Rao']]};
  let cells = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="dh">${d}</div>`).join('');
  for (let i=0; i<35; i++) { const n = i; /* 1 Dec 2026 is a Tuesday → cell 1 */ const real = n>=1 && n<=31; cells += `<div class="d ${real?'':'x'} ${n===6?'today':''}"><b>${real?n:''}</b>${(ev[n]||[]).map(([c,t])=>`<span class="ev ${c}">${t}</span>`).join('')}</div>`; }
  return `<div class="page">${head('Court diary','December 2026 · all matters', `<button class="btn">${I('search')}Add by case number</button><a class="btn pri" href="${href('diary?modal=hearing')}">${I('plus')}Add hearing</a>`)}
    <div class="split"><div class="col"><div class="row"><button class="iconbtn">${I('arrow-left')}</button><h2 class="grow">December 2026</h2><div class="seg hide-m"><button class="on">Month</button><button>Week</button><button>Agenda</button></div><button class="iconbtn">${I('arrow-right')}</button></div>
      <div class="cal">${cells}</div>
      <div class="row wrap small"><span class="ev h" style="padding:2px 8px;border-radius:5px">Hearing</span><span class="ev dl" style="padding:2px 8px;border-radius:5px">Deadline</span><span class="ev lm" style="padding:2px 8px;border-radius:5px">Limitation</span></div></div>
    <div class="col"><div class="card"><div class="row" style="margin-bottom:6px"><h3 class="grow">Today · Sun 6 Dec</h3><span class="tag t-info">2</span></div><div class="list">
      <a class="li" href="${href('m/sharma/diary')}" style="text-decoration:none;color:inherit"><div class="datebox"><b>10:30</b><span>Ct 14</span></div><div class="grow"><b>Sharma Textiles v. Kapoor</b><div class="small muted">Final arguments · Delhi HC</div></div></a>
      <a class="li" href="${href('m/oriental/diary')}" style="text-decoration:none;color:inherit"><div class="datebox"><b>14:00</b><span>Ct 6</span></div><div class="grow"><b>Oriental Finserv v. Bansal</b><div class="small muted">Cross-examination · Patiala House</div></div></a></div></div>
      ${limCalc()}</div></div></div>`;
}

/* ---------------- Bare Acts & Library ---------------- */
function actsView(id) {
  return `<div class="page">${id?mhead(id,'Bare Acts & Legal Library','Central acts, rules and major state laws — with AI explanation and amendment history'):head('Bare Acts & Library','Central acts, rules and major state laws · updated weekly')}
    <div class="row wrap" style="margin:-6px 0 14px"><div class="searchbox grow" style="margin:0">${I('search')}<span>Search acts, sections or “cheating”</span></div><span class="chip on">BNS 2023</span><span class="chip">BNSS 2023</span><span class="chip">BSA 2023</span><span class="chip">IPC (repealed)</span><span class="chip">Limitation Act</span><span class="chip">State laws</span></div>
    <div class="lib">
      <div class="card lib-list" style="padding:10px"><div class="eyebrow" style="padding:6px 10px">Bharatiya Nyaya Sanhita, 2023</div><div class="small muted" style="padding:0 10px 8px">Chapter XVII — Offences against property</div>
        ${[['303','Theft'],['308','Extortion'],['314','Dishonest misappropriation'],['316','Criminal breach of trust'],['318','Cheating'],['319','Cheating by personation'],['336','Forgery']].map(([n,t])=>`<div class="sect ${n==='318'?'on':''}"><span class="n">s. ${n}</span>${t}</div>`).join('')}</div>
      <div class="col"><div class="card"><div class="row wrap"><h2 class="grow">Section 318 — Cheating</h2>${tag('t-ok','check-c','In force since 01.07.2024')}<button class="btn sm">${I('bookmark')}Save${id?' to matter':''}</button></div>
        <div class="paper" style="margin-top:12px"><p><b>(1)</b> Whoever, by deceiving any person, fraudulently or dishonestly induces the person so deceived to deliver any property to any person, or to consent that any person shall retain any property, or intentionally induces the person so deceived to do or omit to do anything which he would not do or omit if he were not so deceived… is said to “cheat”.</p><p><b>(4)</b> Whoever cheats and thereby dishonestly induces the person deceived to deliver any property… shall be punished with imprisonment of either description for a term which may extend to <mark>seven years</mark>, and shall also be liable to fine.</p></div></div>
        <div class="card"><h3 style="margin-bottom:10px">Old law ↔ new law mapping</h3><div class="map"><div class="box"><div class="small muted">IPC 1860</div><b>s. 415 + s. 420</b><div class="small muted">Cheating · dishonestly inducing delivery</div></div>${I('arrow-right')}<div class="box" style="border-color:var(--accent)"><div class="small muted">BNS 2023</div><b>s. 318(1)–(4)</b><div class="small muted">Merged into one section</div></div></div>
          <div class="small muted" style="margin-top:10px">Procedure: CrPC s. 438 → <b style="color:var(--text)">BNSS s. 482</b> (anticipatory bail) · Evidence: s. 65B → <b style="color:var(--text)">BSA s. 63</b> (electronic records)</div></div></div>
      <aside class="col lib-ai"><div class="card col"><div class="row">${I('spark')}<h3 class="grow">Explain in simple words</h3><div class="seg"><button class="on">EN</button><button>हिं</button></div></div>
        <div class="small">Cheating means tricking someone, on purpose, into handing over property or doing something they would not otherwise do. If the trick makes them give property, it is the serious form — up to 7 years and fine. Offence is cognizable and non-bailable under s. 318(4).</div>
        <div class="srcs row wrap"><span class="chip src">${I('scale')}BNSS Sch. I</span><span class="chip src">${I('gavel')}Leading cases (12)</span></div></div>
        <div class="card"><h3 style="margin-bottom:10px">Amendment history</h3><div class="timeline small"><div><b>01 Jul 2024</b><div class="muted">BNS in force; replaces IPC ss. 415–420</div></div><div><b>25 Dec 2023</b><div class="muted">BNS receives Presidential assent (Act 45 of 2023)</div></div><div><b>1860 – 2024</b><div class="muted">IPC s. 420 — punishment up to 7 years</div></div></div></div></aside>
    </div></div>`;
}

/* ---------------- Translation ---------------- */
function translateView(id) {
  return `<div class="page">${mhead(id||'malhotra','Legal Translation','Orders, pleadings and client documents — legal terms preserved', `<button class="btn">${I('download')}Export .docx</button>`)}
    <div class="row wrap" style="margin:-6px 0 14px"><span class="sel">${I('doc')}Bail order dated 02.12.2026 ${I('chev-down')}</span><span class="sel">English ${I('chev-down')}</span>${I('arrow-right')}<span class="sel">हिन्दी (Hindi) ${I('chev-down')}</span><span class="small muted">Also: Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Punjabi</span></div>
    <div class="tx"><div><div class="eyebrow" style="margin-bottom:8px">Source · English</div>
      <p>The applicant is admitted to <span class="term">regular bail</span> under <span class="term">Section 483 BNSS</span> on furnishing a <span class="term">personal bond</span> of ₹50,000 with one <span class="term">surety</span> of the like amount, subject to the conditions that he shall not leave the <span class="term">territorial jurisdiction</span> without permission and shall appear on every date of hearing.</p></div>
      <div class="hindi"><div class="eyebrow" style="margin-bottom:8px;font-family:inherit">Translation · हिन्दी</div>
      <p>आवेदक को ₹50,000 के <span class="term">निजी मुचलके</span> (personal bond) और समान राशि के एक <span class="term">ज़मानतदार</span> (surety) प्रस्तुत करने पर <span class="term">भारतीय नागरिक सुरक्षा संहिता की धारा 483</span> के अंतर्गत <span class="term">नियमित ज़मानत</span> (regular bail) दी जाती है, इस शर्त के अधीन कि वह अनुमति के बिना <span class="term">क्षेत्रीय अधिकारिता</span> नहीं छोड़ेगा और सुनवाई की प्रत्येक तिथि पर उपस्थित होगा।</p></div></div>
    <div class="grid g3" style="margin-top:16px">
      <div class="card col"><h3>Legal glossary used</h3><div class="small col" style="gap:6px">${[['Regular bail','नियमित ज़मानत'],['Surety','ज़मानतदार'],['Personal bond','निजी मुचलका'],['Territorial jurisdiction','क्षेत्रीय अधिकारिता']].map(([a,b])=>`<div class="row"><span class="grow">${a}</span><span class="hindi">${b}</span></div>`).join('')}</div></div>
      <div class="card col"><h3>Options</h3><label class="row small"><span class="switch on"></span>Keep English legal terms in brackets</label><label class="row small"><span class="switch on"></span>Keep section numbers &amp; citations unchanged</label><label class="row small"><span class="switch"></span>Plain-language version for client</label></div>
      <div class="card col"><h3>Review</h3><div class="note warn small">${I('alert')}<div class="grow">Machine translation. For filing in court, get a certified translation; use this for understanding and client communication.</div></div><button class="btn sm">${I('check')}Mark as reviewed</button></div></div></div>`;
}

/* ---------------- Arguments & moot ---------------- */
function argumentsView(id) {
  const moot = S.q.mode === 'moot' || id === 'moot';
  const items = moot ? [['Issue 1 · Whether the Internet Shutdown Order violates Art. 19(1)(a)','Proportionality fails: no least-restrictive measure considered; blanket shutdown across 4 districts.','Anuradha Bhasin v. UoI (2020) 3 SCC 637','State interest in public order; Art. 19(2) reasonable restriction; temporary 72-hr duration.','Distinguish: order lacked review committee scrutiny within 5 days.'],['Issue 2 · Whether Art. 32 petition is maintainable without exhausting remedies','Fundamental rights violation; Art. 32 is itself a fundamental right.','Romesh Thappar v. State of Madras (1950)','Alternative remedy before HC under Art. 226.','Alternative remedy is a rule of discretion, not a bar.']]
    : [['Issue 1 · Suit is within limitation','Email of 14.03.2024 is a signed acknowledgment before expiry → fresh period under s. 18.','Sampuran Singh (1999) 2 SCC 679 · Ex. PW1/7 p. 61','“Without prejudice” email cannot be used as admission (BSA s. 21 / old Evid. Act s. 23).','Privilege covers settlement offers, not an unconditional admission of a debt; label is not decisive.'],['Issue 2 · Debt stands admitted at ₹42.6 lakh','Ledger confirmation dated 02.04.2022 records the balance; amount never disputed in WS.','Ledger p. 62 · WS para 6 p. 103','Ledger is only a photocopy; original not produced.','Original being collected (Diary: 8 Dec); secondary evidence under BSA s. 60 if needed.'],['Issue 3 · Quality objection is an afterthought','First raised in WS para 9; no contemporaneous complaint.','WS p. 104 ¶ 9 · Plaint Annex. P-4','Goods inspected late; defect latent.','Acceptance without protest for 14 months (Sale of Goods Act s. 42).']];
  return `<div class="page">${mhead(id,moot?'Moot preparation':'Legal Argument Builder', moot?'Issues, arguments and counters for your memorial and oral rounds':'Issues, arguments and counter-arguments with authorities — anticipate the other side', `<div class="seg"><a href="${href(`m/${id}/arguments`)}"><button class="${moot?'':'on'}">${I('gavel')} Advocate</button></a><a href="${href(`m/${id}/arguments?mode=moot`)}"><button class="${moot?'on':''}">${I('grad')} Moot / student</button></a></div><button class="btn pri">${I('note')}Build hearing note</button>`)}
    <div class="split"><div class="col">
      ${items.map(([h,a,au,c,r])=>`<div class="arg"><div class="hd">${I('target')}<b class="grow">${h}</b><button class="iconbtn">${I('more')}</button></div><div class="bd">
        <div><div class="eyebrow pro">${moot?'Appellant':'Our argument'}</div><div style="margin:4px 0 8px">${a}</div><span class="chip src">${I('gavel')}${au}</span></div>
        <div><div class="eyebrow con">${moot?'Respondent will say':'Opponent will say'}</div><div style="margin:4px 0 8px">${c}</div><div class="small"><b>Rebuttal:</b> <span class="muted">${r}</span></div></div></div></div>`).join('')}
      <button class="btn" style="align-self:flex-start">${I('spark')}Generate another issue</button></div>
    <aside class="col">${moot?`<div class="card col"><h3>Oral round practice</h3><div class="small muted">Juriva plays the bench and asks questions on your weakest points.</div><div class="note info small">${I('gavel')}<div class="grow"><b>Bench:</b> “Counsel, wasn't the shutdown reviewed within the statutory period?”</div></div><button class="btn sm pri">${I('mic')}Answer by voice</button><div class="row small muted">${I('clock')}Timer 12:00 · Speaker 1</div></div>
      <div class="card col"><h3>Memorial checklist</h3>${['Statement of jurisdiction','Statement of facts','Issues raised','Summary of arguments','Arguments advanced','Prayer'].map((x,i)=>`<div class="row small">${tag(i<3?'t-ok':'t-n',i<3?'check':'',i<3?'Done':'To do')}${x}</div>`).join('')}</div>`
    :`<div class="card col"><div class="row">${I('note')}<h3 class="grow">Hearing note · 6 Dec</h3></div><ol class="small" style="padding-left:18px;display:flex;flex-direction:column;gap:6px"><li>Limitation — s. 18 email (PW1/7, p. 61). 2 min.</li><li>Amount admitted — WS ¶ 6 (p. 103). 1 min.</li><li>Quality = afterthought — WS ¶ 9. 1 min.</li><li>Interest 18% — invoice terms (p. 36). Fallback 12%.</li></ol><div class="row wrap"><button class="btn sm">${I('download')}PDF / print</button><button class="btn sm">${I('phone')}Open on phone in court</button></div></div>
      <div class="card col"><h3>Weak points to prepare</h3><div class="note warn small">${I('alert')}<div class="grow">Original ledger not in file. Expect objection on secondary evidence.</div></div></div>`}</aside></div></div>`;
}

/* ---------------- Access & audit (matter) ---------------- */
function accessView(id) {
  return `<div class="page">${mhead(id,'Access & Audit','Who can see this matter, and everything that happened in it', `<a class="btn pri" href="${href(`m/${id}/access?modal=invite`)}">${I('users')}Invite</a>`)}
    <div class="split"><div class="col"><div class="card"><h3 style="margin-bottom:8px">People with access</h3><div class="list">
      ${[['AM','Adv. Arjun Mehta (you)','Owner','t-info'],['PS','Adv. Priya Sharma','Editor · can draft and upload','t-n'],['RK','Rahul Kumar (clerk)','Diary only · cannot open documents','t-n'],['ST','Sharma Textiles (client)','Client portal · upload requested files only','t-n']].map(([a,n,r,c])=>`<div class="li"><div class="avatar">${a}</div><div class="grow"><b>${n}</b><div class="small muted">${r}</div></div>${tag(c,'',r.split(' ·')[0])}</div>`).join('')}</div></div>
      <div class="card scrollx"><div class="row" style="margin-bottom:8px"><h3 class="grow">Audit log</h3><button class="btn sm">${I('download')}Export CSV</button></div><table class="table resp"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Device / IP</th></tr></thead><tbody>
        ${[['Today 09:12','Arjun Mehta','Asked AI · 14 documents read','Chrome · Windows · 49.36.x.x'],['Yesterday 18:40','Arjun Mehta','Uploaded scan “Order 12.10.2026” from phone','JURIVA Android · Pixel 8'],['Yesterday 16:05','Priya Sharma','Edited draft “Written submissions v2”','Edge · Windows'],['4 Dec 11:20','Arjun Mehta','Exported draft to PDF','Chrome · Windows'],['3 Dec 10:02','Arjun Mehta','Gave Rahul Kumar diary-only access','Chrome · Windows']].map(r=>`<tr>${r.map((c,i)=>`<td class="${i===3?'muted small':''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
    <aside class="col"><div class="card col"><h3>Matter protection</h3>${[['lock','Encrypted at rest (AES-256) & in transit (TLS 1.3)'],['globe','Stored in India (Mumbai region)'],['spark','Not used to train AI models'],['eye','Confidential — hidden from firm-wide search']].map(([ic,t])=>`<div class="row small">${I(ic)}<span class="grow">${t}</span>${I('check','pro')}</div>`).join('')}</div>
      <div class="card col"><h3>Close matter</h3><div class="small muted">Archive keeps everything read-only. Delete removes all files, chats and drafts after a 30-day recovery window.</div><div class="row"><button class="btn sm">Archive</button><a class="btn sm danger" href="${href(`m/${id}/access?modal=delete`)}">${I('trash')}Delete matter</a></div></div></aside></div></div>`;
}

/* ---------------- Global: search, notifications, settings ---------------- */
function searchView() {
  return `<div class="page">${head('Search everything','Matters, documents, chats, drafts, acts and judgments')}
    <div class="searchbox" style="padding:12px 14px">${I('search')}<input class="grow" value="Kapoor" style="border:0;background:none;outline:none" aria-label="Search" autofocus><span class="kbd">Esc</span></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><div class="eyebrow" style="margin-bottom:6px">Matters</div><a class="li" href="${href('m/sharma/overview')}" style="text-decoration:none;color:inherit"><div class="ico">${I('folder')}</div><div class="grow"><b>Sharma Textiles v. <mark style="background:var(--warn-bg);color:var(--warn)">Kapoor</mark> Traders</b><div class="small muted">CS (COMM) 412/2025</div></div></a></div>
      <div class="card"><div class="eyebrow" style="margin-bottom:6px">Documents</div><div class="li"><div class="ico">${I('doc')}</div><div class="grow"><b>Written statement</b><div class="small muted">“…M/s <mark style="background:var(--warn-bg);color:var(--warn)">Kapoor</mark> Traders, through its proprietor…” · p. 97</div></div></div></div>
      <div class="card"><div class="eyebrow" style="margin-bottom:6px">Drafts</div><div class="li"><div class="ico">${I('pen')}</div><div class="grow"><b>Legal notice — recovery</b><div class="small muted">To M/s Kapoor Traders · v1</div></div></div></div>
      <div class="card"><div class="eyebrow" style="margin-bottom:6px">AI chats</div><div class="li"><div class="ico">${I('msg')}</div><div class="grow"><b>Final hearing arguments</b><div class="small muted">Today · Sharma Textiles</div></div></div></div></div></div>`;
}
function notifications() {
  return `<div class="page">${head('Notifications','Reminders and processing updates')}<div class="card"><div class="list">
    ${[['cal','t-info','Hearing today 10:30 — Sharma Textiles, Court 14','Sent by push + WhatsApp · 08:00'],['phone','t-ok','3 scans processed — OCR complete','From JURIVA Android · yesterday'],['clock','t-warn','Counter affidavit due in 4 days — Verma','Deadline · 10 Dec'],['shield','t-n','New sign-in from Edge on Windows','Delhi · yesterday 16:01 · not you? Review']].map(([ic,c,t,s])=>`<div class="li"><div class="ico ${c}">${I(ic)}</div><div class="grow"><b>${t}</b><div class="small muted">${s}</div></div></div>`).join('')}</div></div></div>`;
}
const PAL = [['1','Neutral Charcoal + Blue','Recommended default',['#181818','#1F1F1F','#2B2B2B','#85B6FF']],['2','Graphite + Soft Violet','Focused drafting',['#1E1F22','#2B2D30','#393B40','#C4A0F3']],['3','Nord Slate + Frost','Brighter dark workspace',['#2E3440','#3B4252','#434C5E','#88C0D0']],['4','Deep Teal + Parchment Gold','Distinctive legal brand',['#002B36','#073642','#10414B','#DFBF72']],['5','Midnight Blue + Soft Azure','Collaboration workspace',['#161D29','#1D2735','#273344','#86B7F2']]];
function appearance() {
  const cur = document.documentElement.dataset.theme, rd = document.documentElement.dataset.reader, sz = document.documentElement.dataset.size;
  return `<div class="page">${head('Themes & reading','Pick the colour theme you are comfortable with for long working days — saved to your account on every device')}
    <h2 style="margin-bottom:10px">Colour theme</h2>
    <div class="grid g3">${PAL.map(([k,n,d,sw])=>`<button class="themecard ${cur===k?'on':''}" data-theme-pick="${k}" style="text-align:left;color:inherit"><div class="row"><div class="swatches">${sw.map(c=>`<i style="background:${c}"></i>`).join('')}</div><div class="grow"></div>${cur===k?tag('t-ok','check','Active'):''}</div><b style="display:block;margin-top:10px">${k.padStart(2,'0')} · ${n}</b><div class="small muted">${d}</div></button>`).join('')}</div>
    <div class="grid g2" style="margin-top:22px"><div class="card col"><h3>Document reader</h3><div class="small muted">Independent of the app theme — read judgments on paper even in a dark app.</div><div class="seg">${[['paper','Paper'],['dark','Dark'],['original','Original']].map(([k,l])=>`<button class="${rd===k?'on':''}" data-reader="${k}">${l}</button>`).join('')}</div><div class="paper small" style="padding:14px 18px">“The acknowledgment must be in writing and signed…” — preview</div></div>
      <div class="card col"><h3>Text size &amp; language</h3><div class="seg">${[['s','Small'],['m','Default'],['l','Large']].map(([k,l])=>`<button class="${sz===k?'on':''}" data-fsize="${k}">${l}</button>`).join('')}</div><div class="field"><label>App language</label><select class="input"><option>English</option><option>हिन्दी</option><option>मराठी</option><option>தமிழ்</option></select></div><label class="row small"><span class="switch ${document.documentElement.dataset.motion==='reduce'?'on':''}" data-motion role="switch" aria-label="Reduce motion"></span>Reduce motion <span class="muted tiny">(also follows your device setting)</span></label></div></div></div>`;
}
function securitySettings() {
  return `<div class="page">${head('Security & privacy','Your data, your control')}
    <div class="grid g3" style="margin-bottom:18px">${[['lock','Encryption','AES-256 at rest · TLS 1.3 in transit'],['spark','No AI training','Your files and chats are never used to train models'],['globe','Data in India','Stored in Mumbai region · backups in Hyderabad']].map(([ic,t,s])=>`<div class="card stat"><div class="ico t-ok">${I(ic)}</div><div><b>${t}</b><div class="small muted">${s}</div></div></div>`).join('')}</div>
    <div class="split"><div class="col">
      <div class="card col"><div class="row"><h3 class="grow">Multi-factor sign-in</h3>${tag('t-ok','check-c','On')}</div><div class="list small"><div class="li"><div class="ico">${I('phone')}</div><div class="grow"><b>Authenticator app</b><div class="muted">Primary · added 30 Nov 2026</div></div><button class="btn sm">Change</button></div><div class="li"><div class="ico">${I('key')}</div><div class="grow"><b>Backup codes</b><div class="muted">8 of 10 left</div></div><button class="btn sm">View</button></div></div></div>
      <div class="card col"><h3>Signed-in devices</h3><div class="list small">${[['device','Chrome on Windows','This device · Delhi'],['phone','JURIVA Android · Pixel 8','Paired scanner · 2 h ago'],['device','Edge on Windows','Delhi · yesterday']].map(([ic,t,s],i)=>`<div class="li"><div class="ico">${I(ic)}</div><div class="grow"><b>${t}</b><div class="muted">${s}</div></div>${i?`<button class="btn sm">Sign out</button>`:tag('t-info','','Current')}</div>`).join('')}</div></div>
      <div class="card col"><h3>Roles in your workspace</h3><table class="table small"><thead><tr><th>Role</th><th>Documents</th><th>AI tools</th><th>Diary</th></tr></thead><tbody><tr><td>Owner</td><td>Full</td><td>Full</td><td>Full</td></tr><tr><td>Editor</td><td>Read / upload</td><td>Full</td><td>Full</td></tr><tr><td>Clerk</td><td>None</td><td>None</td><td>Edit</td></tr><tr><td>Client</td><td>Upload requested</td><td>None</td><td>None</td></tr></tbody></table></div></div>
    <aside class="col"><div class="card col"><h3>Privacy</h3><label class="row small"><span class="switch on lock" title="Always on"></span><span class="grow">Never use my data for AI training</span>${I('lock')}</label><label class="row small"><span class="switch on"></span><span class="grow">Keep audit log (365 days)</span></label><label class="row small"><span class="switch"></span><span class="grow">Allow product analytics</span></label></div>
      <div class="card col"><h3>Your data</h3><button class="btn sm">${I('download')}Download all my data</button><a class="btn sm danger" href="${href('settings/security?modal=delete')}">${I('trash')}Delete my account &amp; data</a><div class="tiny muted">Deletion is permanent after a 30-day recovery window. Backups purge within 90 days.</div></div></aside></div></div>`;
}

/* ---------------- Interaction states gallery (developer reference) ---------------- */
function statesView() {
  const H = `<div class="states-row states-head"><span></span><span>Rest</span><span>Hover</span><span>Pressed</span><span>Keyboard focus</span><span>Disabled / other</span></div>`;
  const row = (lab, f) => `<div class="states-row"><span class="lab">${lab}</span>${['','is-hover','is-active','is-focus','disabled'].map(f).join('')}</div>`;
  return `<div class="page">${head('Interaction states','Rest · hover · pressed · focus · disabled for every interactive component (static reference for developers)')}
    <div class="card" style="padding:8px 18px 14px">${H}
      ${row('Primary button', c => `<div><button class="btn pri ${c}">${I('folder-plus')}New folder</button></div>`)}
      ${row('Secondary button', c => `<div><button class="btn ${c}">${I('upload')}Upload</button></div>`)}
      ${row('Ghost button', c => `<div><button class="btn ghost ${c}">${I('plus')}Add note</button></div>`)}
      ${row('Destructive', c => `<div><button class="btn danger ${c}">${I('trash')}Delete</button></div>`)}
      ${row('Icon button + tooltip', c => `<div style="padding-top:34px"><button class="iconbtn ${c==='disabled'?'':c}" data-tip="Search in matter" ${c==='disabled'?'disabled style="opacity:.4"':''}>${I('search')}</button></div>`)}
      ${row('Sidebar item', c => `<div><a class="nav ${c==='disabled'?'on':c}" style="padding:8px 10px">${I('spark')}<span class="lbl">${c==='disabled'?'Selected':'Assistant'}</span></a></div>`)}
      ${row('Chip / filter', c => `<div><span class="chip ${c==='disabled'?'on':c}">${c==='disabled'?'Selected':'Judgments 128'}</span></div>`)}
      ${row('Text input', c => `<div><input class="input ${c==='disabled'?'is-error':c}" value="${c==='disabled'?'Invalid date':'42,60,000'}" aria-label="Example input"></div>`)}
      ${row('Segment', c => `<div class="seg"><button class="on">All</button><button class="${c}">Evidence</button></div>`)}
      ${row('Toggle', c => `<div><span class="switch ${c==='disabled'?'on lock':c}"></span></div>`)}
    </div>
    <div class="grid g3" style="margin-top:18px">
      <div class="col"><div class="eyebrow">Card · rest</div><div class="card click tpl"><div class="ico">${I('pen')}</div><div><b>Legal notice</b><div class="small muted">Recovery, cheque bounce</div></div></div></div>
      <div class="col"><div class="eyebrow">Card · hover (lift 2px + shadow)</div><div class="card click tpl is-hover"><div class="ico">${I('pen')}</div><div><b>Legal notice</b><div class="small muted">Recovery, cheque bounce</div></div></div></div>
      <div class="col"><div class="eyebrow">Source chip · hover preview</div><div style="padding-top:96px"><span class="chip src tip-wide is-hover" data-tip="${QUOTES['Ex. PW1/7']}">${I('doc')}Ex. PW1/7 · p. 61 ¶ 2</span></div></div>
      <div class="col"><div class="eyebrow">List row · hover</div><div class="card" style="padding:6px 10px"><a class="li">${I('doc')}<span class="grow">Written statement</span><span class="small muted">22 pp</span></a><a class="li is-hover">${I('doc')}<span class="grow">Ex. PW1/7 · Email</span><span class="small muted">2 pp</span></a></div></div>
      <div class="col"><div class="eyebrow">Drop zone · drag-over</div><div class="drop is-drag">${I('upload')}<div class="grow small">Release to upload to this matter</div></div></div>
      <div class="col"><div class="eyebrow">Loading · AI working</div><div class="card col"><div class="row small muted">${I('spark')}Searching<span class="dots"><i></i><i></i><i></i></span></div><div class="bar indet"><i></i></div><div class="skel" style="width:90%"></div><div class="skel" style="width:60%"></div></div></div>
    </div></div>`;
}

/* ---------------- Auth & onboarding ---------------- */
const brandSide = (title, sub) => `<div class="brandside"><div class="row"><div class="logo">J</div><b style="letter-spacing:.08em;font-size:1.2em">JURIVA</b></div>
  <div><h1 style="font-size:2.1em;max-width:520px">${title}</h1><div class="muted tagline" style="margin-top:8px;max-width:480px">${sub}</div></div>
  <div class="col trustlist" style="gap:16px;margin-top:auto">${[['shield-check','Encrypted end to end','AES-256 at rest, TLS 1.3 in transit, MFA on every account'],['spark','Your data never trains AI','Files, chats and drafts stay private to your workspace'],['globe','Stored in India','Data residency in Indian data centres']].map(([ic,t,s])=>`<div class="trust"><div class="ico">${I(ic)}</div><div><b>${t}</b><div class="small muted">${s}</div></div></div>`).join('')}</div></div>`;
const AUTH = {
  signin: () => `<div class="auth">${brandSide('Your AI legal workspace — one folder per case.','Research, drafting, document Q&A and your court diary, built for Indian courts.')}
    <div class="formside"><form class="form" onsubmit="location.hash='#/mfa';return false"><h2 style="font-size:1.5em">Sign in</h2>
      <div class="field"><label for="em">Email or mobile number</label><input class="input" id="em" value="arjun@mehtalaw.in" autocomplete="username"></div>
      <div class="field"><label for="pw">Password</label><input class="input" id="pw" type="password" value="••••••••••" autocomplete="current-password"></div>
      <div class="row small"><label class="row"><input type="checkbox" checked> Keep me signed in on this device</label><div class="grow"></div><a href="#">Forgot password?</a></div>
      <button class="btn pri" style="justify-content:center;padding:12px">Continue</button>
      <div class="row small muted"><div class="hr grow"></div>or<div class="hr grow"></div></div>
      <button type="button" class="btn" style="justify-content:center">${I('phone')}Sign in with OTP</button><button type="button" class="btn" style="justify-content:center">${I('key')}Use a passkey</button>
      <div class="small muted" style="text-align:center">New to JURIVA? <a href="${href('onboarding')}">Create an account</a></div></form></div></div>`,
  mfa: () => `<div class="auth">${brandSide('Two-step verification keeps client files safe.','Required for every JURIVA account.')}
    <div class="formside"><form class="form" onsubmit="location.hash='#/home';return false"><div class="ico" style="width:48px;height:48px;border-radius:12px;background:var(--raised);display:grid;place-items:center;color:var(--accent)">${I('shield-check')}</div>
      <h2 style="font-size:1.5em">Enter the 6-digit code</h2><div class="muted small">From your authenticator app, or sent by SMS to +91 ••••• ••417</div>
      <div class="otp">${'482913'.split('').map(d=>`<input value="${d}" maxlength="1" inputmode="numeric" aria-label="Digit">`).join('')}</div>
      <label class="row small"><input type="checkbox"> Trust this device for 30 days</label>
      <button class="btn pri" style="justify-content:center;padding:12px">Verify &amp; continue</button>
      <div class="row small"><a href="#">Resend SMS (0:42)</a><div class="grow"></div><a href="#">Use a backup code</a></div></form></div></div>`,
  onboarding: () => `<div class="auth">${brandSide('Set up JURIVA in under a minute.','We tailor research, templates and reminders to your role and courts.')}
    <div class="formside"><form class="form" onsubmit="location.hash='#/home';return false"><div class="steps"><div class="step done"><i>✓</i>Account</div><div class="step on"><i>2</i>Profile</div><div class="step"><i>3</i>Privacy</div></div>
      <h2 style="font-size:1.4em">I am a…</h2>
      <div class="grid g2">${[['gavel','Advocate','Litigation & advisory',1],['grad','Law student','Moots, study, research'],['users','Law firm','Team workspace'],['doc-check','In-house counsel','Contracts & compliance']].map(([ic,t,s,on])=>`<div class="choice ${on?'on':''}">${I(ic)}<div><b>${t}</b><div class="tiny muted">${s}</div></div></div>`).join('')}</div>
      <div class="field"><label>Jurisdiction</label><select class="input"><option>India · Delhi (High Court + District Courts)</option></select></div>
      <div class="field"><label>Preferred languages</label><div class="row wrap"><span class="chip on">English</span><span class="chip on">हिन्दी</span><span class="chip">मराठी</span><span class="chip">தமிழ்</span><span class="chip">${I('plus')}More</span></div></div>
      <div class="note ok small">${I('shield-check')}<div class="grow">Your documents are never used to train AI. You can delete all your data any time.</div></div>
      <button class="btn pri" style="justify-content:center;padding:12px">Continue</button></form></div></div>`,
};

/* ---------------- Modals ---------------- */
function modal(k) {
  if (!k) return '';
  const close = location.hash.replace(/[?&]modal=[^&]*/,'');
  const M = {
    new:['folder-plus','New case folder',`<div class="col"><div class="field"><label>Case title</label><input class="input" value="Sharma Textiles Pvt. Ltd. v. Kapoor Traders"></div>
      <div class="grid g2"><div class="field"><label>Case number</label><input class="input" value="CS (COMM) 412/2025"></div><div class="field"><label>Court</label><select class="input"><option>Delhi High Court</option></select></div></div>
      <div class="grid g2"><div class="field"><label>Client</label><input class="input" value="Sharma Textiles Pvt. Ltd."></div><div class="field"><label>Type</label><select class="input"><option>Commercial suit</option><option>Criminal</option><option>Writ</option><option>Family</option><option>Contract / advisory</option><option>Moot / study</option></select></div></div>
      <div class="field"><label>Next hearing (optional)</label><input class="input" type="date" value="2026-12-06"></div>
      <div class="drop small">${I('upload')}<div class="grow">Add documents now (optional) — or scan from phone later</div></div>
      <label class="row small"><span class="switch on"></span>Fetch details &amp; next date by case number (eCourts)</label></div>`,'Create folder'],
    export:['download','Export draft',`<div class="col"><div class="grid g2">${[['Word (.docx)','Editable · track changes off'],['PDF','Print-ready · A4 · page numbers']].map(([t,s],i)=>`<div class="choice ${i===0?'on':''}">${I('doc')}<div><b>${t}</b><div class="tiny muted">${s}</div></div></div>`).join('')}</div>
      <label class="row small"><input type="checkbox" checked> Remove AI highlights</label><label class="row small"><input type="checkbox" checked> Add advocate letterhead</label><label class="row small"><input type="checkbox"> Watermark “DRAFT”</label>
      <div class="note warn small">${I('alert')}<div class="grow">2 checks open: defendant address not verified. Export anyway?</div></div></div>`,'Export'],
    hearing:['cal','Add hearing or deadline',`<div class="col"><div class="seg"><button class="on">Hearing</button><button>Deadline</button><button>By case number</button></div>
      <div class="grid g2"><div class="field"><label>Date</label><input class="input" type="date" value="2026-12-09"></div><div class="field"><label>Time</label><input class="input" type="time" value="10:30"></div></div>
      <div class="grid g2"><div class="field"><label>Court / room</label><input class="input" value="Court 41, Saket"></div><div class="field"><label>Purpose</label><input class="input" value="Bail arguments"></div></div>
      <div class="field"><label>Remind me</label><div class="row wrap"><span class="chip on">${I('bell')}Push</span><span class="chip on">${I('whatsapp')}WhatsApp</span><span class="chip">${I('mail')}Email</span><span class="chip on">1 day before</span><span class="chip on">Morning of</span></div></div></div>`,'Save'],
    invite:['users','Invite to this matter',`<div class="col"><div class="field"><label>Email or mobile</label><input class="input" placeholder="name@example.com"></div><div class="field"><label>Role</label><select class="input"><option>Editor — can draft and upload</option><option>Viewer — read only</option><option>Clerk — diary only</option><option>Client — upload requested documents</option></select></div><label class="row small"><span class="switch on"></span>Require MFA for this person</label></div>`,'Send invite'],
    delete:['trash','Delete permanently?',`<div class="col"><div class="note warn">${I('alert')}<div class="grow">This deletes all documents, AI chats, notes, drafts and research. You can restore for 30 days; after that it cannot be undone.</div></div><div class="field"><label>Type <b>DELETE</b> to confirm</label><input class="input"></div><div class="field"><label>Confirm with MFA code</label><input class="input" placeholder="6-digit code"></div></div>`,'Delete'],
  }[k];
  if (!M) return '';
  return `<div class="scrim" data-close="${close}"><div class="modal" role="dialog" aria-modal="true" aria-label="${M[1]}"><div class="hd">${I(M[0])}<h2 class="grow">${M[1]}</h2><a class="iconbtn" href="${close}" aria-label="Close">${I('x')}</a></div>${M[2]}
    <div class="row" style="justify-content:flex-end;margin-top:20px"><a class="btn" href="${close}">Cancel</a>${k==='new' ? `<a class="btn pri" href="#/m/sharma/overview" data-toast="Case folder created">${M[3]}</a>` : `<a class="btn ${k==='delete'?'danger':'pri'}" href="${close}">${M[3]}</a>`}</div></div></div>`;
}

/* ---------------- Interactions ---------------- */
function toast(t, stay) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role','status'); d.textContent = t; document.body.appendChild(d);
  if (!stay) setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 200); }, 2600); }
const QUOTES = { 'Ex. PW1/7':'“…we confirm the balance of Rs 42,60,000 is payable and will be cleared in instalments.” — Email, 14.03.2024, p. 61 ¶ 2',
  'Written statement':'“…goods supplied under invoices dated 02.11.2021 to 18.01.2022 were of inferior quality…” — WS p. 104 ¶ 9',
  'Limitation Act':'s. 18: a fresh period of limitation is computed from the time the acknowledgment was signed.',
  'Sampuran':'(1999) 2 SCC 679 ¶ 10 — acknowledgment must be made before expiry and be signed. Good law.',
  'Ledger':'Ledger confirmation 02.04.2022 — balance Rs 48,60,000 payable, stamped by defendant. p. 62' };
const pendingHTML = () => `<div class="a new" id="pending"><div class="who">${I('spark')}<b>Juriva</b><span>Searching statutes, judgments and your files</span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div><div class="bar indet" role="progressbar" aria-label="Working"><i></i></div><div class="col" style="gap:8px;margin-top:12px"><div class="skel" style="width:92%"></div><div class="skel" style="width:78%"></div><div class="skel" style="width:55%"></div></div></div>`;
function bind() {
  document.querySelectorAll('[data-toast]').forEach(b => b.onclick = () => toast(b.dataset.toast));
  document.querySelectorAll('[data-theme-pick]').forEach(b => b.onclick = () => { document.documentElement.classList.add('theme-fade'); setTimeout(() => document.documentElement.classList.remove('theme-fade'), 400); store.set('theme', b.dataset.themePick); location.hash = location.hash.replace(/[?&]t=\d/,''); render(); toast('Theme saved'); });
  document.querySelectorAll('[data-reader]').forEach(b => b.onclick = () => { store.set('reader', b.dataset.reader); location.hash = location.hash.replace(/[?&]r=\w+/,''); render(); });
  document.querySelectorAll('[data-fsize]').forEach(b => b.onclick = () => { store.set('size', b.dataset.fsize); render(); });
  document.querySelectorAll('.seg button:not([data-reader]):not([data-fsize])').forEach(b => b.addEventListener('click', () => { [...b.parentNode.children].forEach(x => x.classList.remove('on')); b.classList.add('on'); }));
  document.querySelectorAll('.switch').forEach(s => { const lock = s.classList.contains('lock'); s.setAttribute('role','switch'); s.tabIndex = lock ? -1 : 0; s.setAttribute('aria-checked', s.classList.contains('on')); if (lock) s.setAttribute('aria-disabled','true');
    const l = s.closest('label, .row')?.textContent.trim(); if (l && !s.getAttribute('aria-label')) s.setAttribute('aria-label', l); });
  document.querySelectorAll('.switch:not(.lock)').forEach(s => s.onclick = () => { s.setAttribute('aria-checked', s.classList.toggle('on')); if (s.dataset.motion !== undefined) { store.set('motion', s.classList.contains('on') ? 'reduce' : 'full'); document.documentElement.dataset.motion = store.get('motion','full'); } });
  document.querySelectorAll('.iconbtn[aria-label]:not([data-tip])').forEach(b => b.dataset.tip = b.getAttribute('aria-label'));
  if (tab()) document.querySelectorAll('.side .nav[title]').forEach(n => n.dataset.tip = n.title);
  document.querySelectorAll('.chip.src:not([data-tip])').forEach(c => { const k = Object.keys(QUOTES).find(k => c.textContent.includes(k)); c.dataset.tip = k ? QUOTES[k] : 'Open source: ' + c.textContent.trim(); c.classList.add('tip-wide');
    c.addEventListener('click', () => { const mk = document.querySelector('.paper mark'); if (!mk) return; mk.scrollIntoView({ block:'center', behavior: document.documentElement.dataset.motion === 'reduce' ? 'auto' : 'smooth' }); mk.classList.remove('flash'); void mk.offsetWidth; mk.classList.add('flash'); }); });
  document.querySelectorAll('.drop').forEach(d => { d.ondragover = e => { e.preventDefault(); d.classList.add('is-drag'); }; d.ondragleave = d.ondrop = e => { e.preventDefault(); d.classList.remove('is-drag'); if (e.type === 'drop') toast('Upload started'); }; });
  // Source chips and switches are spans: make them keyboard-operable like buttons.
  document.querySelectorAll('.chip.src').forEach(c => { c.tabIndex = 0; c.setAttribute('role','button'); });
  document.querySelectorAll('.switch:not(.lock), .chip.src').forEach(el => el.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); el.click(); } });
  // Controls this mock doesn't wire say so, instead of silently doing nothing (or jumping Home for href="#").
  document.querySelectorAll('button, a[href="#"]').forEach(b => { if (b.onclick || b.closest('form, .seg') || b.parentElement.closest('a')) return;
    b.onclick = e => { e.preventDefault(); toast((b.getAttribute('aria-label') || b.textContent).trim() + ' · not wired in this prototype'); }; });
  if (S.q.flash) document.querySelector('.paper mark')?.classList.add('flash');
  const sc = document.querySelector('.scrim'); if (sc) sc.onclick = e => { if (e.target === sc) location.hash = sc.dataset.close; };
  document.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => { const a = document.getElementById('ask'); a.value = b.dataset.ask; document.getElementById('composer').requestSubmit(); });
  const f = document.getElementById('composer');
  if (f) f.onsubmit = e => { e.preventDefault(); const a = document.getElementById('ask'), v = a.value.trim(); if (!v) return; const m = document.getElementById('msgs');
    m.insertAdjacentHTML('beforeend', `<div class="q new">${esc(v)}</div>` + pendingHTML());
    a.value = ''; a.oninput?.(); m.scrollTop = m.scrollHeight;
    setTimeout(() => { const p = document.getElementById('pending'); if (!p) return; p.removeAttribute('id'); p.classList.remove('new'); void p.offsetWidth; p.classList.add('new'); p.innerHTML = `<div class="who">${I('spark')}<b>Juriva</b>${tag('t-ok','shield-check','Citations verified')}</div><div>Here is a sourced answer (prototype response). Every point links to the statute, judgment or document page it relies on.</div><div class="srcs"><span class="chip src">${I('scale')}Statute section</span><span class="chip src">${I('gavel')}Judgment · para</span><span class="chip src">${I('doc')}Your document · page</span></div>`; m.scrollTop = m.scrollHeight; }, 1200); };
  const ask = document.getElementById('ask'), send = f?.querySelector('.send');
  if (ask && send) { ask.oninput = () => { send.disabled = !ask.value.trim(); }; ask.oninput();
    ask.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } }; }
  if (f && S.q.pending) { const m = document.getElementById('msgs'); m.insertAdjacentHTML('beforeend', `<div class="q new">Is a WhatsApp message a valid acknowledgment of debt?</div>` + pendingHTML()); m.scrollTop = m.scrollHeight; }
  const lk = document.getElementById('lim-kind'), ld = document.getElementById('lim-date'), lo = document.getElementById('lim-out');
  if (lk) { const upd = () => { const [n,u] = lk.value.split('|'); lo.innerHTML = `${I('check-c')}<div class="grow"><b>Last date to file: ${fmt(limitation(ld.value, +n, u))}</b><div class="small muted">${n} ${u} from ${fmt(new Date(ld.value+'T00:00:00'))}</div></div>`; }; lk.onchange = ld.onchange = upd; upd(); }
  document.onkeydown = e => { if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); go('/search'); }
    // shortcut: Chrome reserves Ctrl+N in a normal tab, so it only works in the desktop app or an app window.
    if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); go('/home?modal=new'); }
    if (e.ctrlKey && e.key.toLowerCase() === 'f' && S.seg[0] === 'm') { e.preventDefault(); go(`/m/${S.seg[1]}/search`); }
    if (e.key === 'Escape' && document.querySelector('.scrim')) location.hash = document.querySelector('.scrim').dataset.close; };
}
render();
})();
