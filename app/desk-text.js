export const esc = (s='')=> String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
export const amount = (count,unit)=>count + ' ' + unit + (count===1?'':'s')
