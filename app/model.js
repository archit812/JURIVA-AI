export const today = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

export const dateLabel = value => value
  ? new Date(value + 'T12:00:00').toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' })
  : 'Date pending'

export function newCase(fields) {
  return { ...fields, id: crypto.randomUUID(), notes: [], docs: [], chat: [], research: [], drafts: [], archived: false, pinned: false }
}

export const sections = ['Case summary', 'Last hearing', 'Key facts', 'Arguments', 'Likely objections', 'Documents to carry', 'Private notes']
export function sample() {
  const item = newCase({
    title: 'Sharma Textiles v. Kapoor Traders', client: 'Sharma Textiles',
    court: 'Delhi High Court', number: 'CS (COMM) 412/2025', stage: 'Final arguments',
    date: today(1), time: '10:30', sample: true
  })
  const file = new File(['FICTIONAL EXAMPLE · Delivery register\n\n12 March — 60 rolls received.\n14 March — 40 rolls received.\n19 March — Buyer reported damage to 8 rolls.'], 'Delivery register.txt', {type: 'text/plain'})
  const doc = describe(file)
  item.docs.push(doc)
  item.notes = [
    ['Case summary', 'The supplier seeks payment for two deliveries. The buyer disputes the condition of eight rolls.'],
    ['Key facts', 'Two deliveries total 100 rolls. The first recorded complaint is dated 19 March.', doc.id, '1'],
    ['Arguments', 'Compare the signed delivery slips with the quantity disputed by the buyer.'],
    ['Documents to carry', 'Signed delivery slips and the original complaint email.'],
    ['Private notes', 'Call the client before leaving chambers.']
  ].map(([section, text, source='', page='']) => ({id: crypto.randomUUID(), section, text, source, page}))
  return [item, [[doc.id, file]]]
}

export const describe = file => ({ id: crypto.randomUUID(), name: file.name, size: file.size })
export const matches = (query, ...fields) => fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
export const sortByDate = (a,b) =>
  (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31') ||
  (a.time || '24:00').localeCompare(b.time || '24:00') || a.title.localeCompare(b.title)
export const sourceLabel = (item, note) => {
  const doc = item.docs.find(d => d.id === note.source)
  return doc ? doc.name + (note.page ? ' · p. ' + note.page : '') : ''
}
export const briefSections = item => sections.filter(section => section !== 'Private notes')
  .map(section => [section, item.notes.filter(n => n.section === section)])
  .filter(([,notes]) => notes.length)
