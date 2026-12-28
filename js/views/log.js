import * as L from '../logic.js'
import { S, uid } from '../store.js'
import { esc } from '../ui.js'
import { TRAIN_CATS } from './today.js'

const F = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra })
// one schema drives the list, the add/edit sheet and the save
export const KINDS = {
  gym: { label: 'Gym', coll: 'gym', add: true, fields: [F('date', 'Date', 'date'), F('split', 'Split', 'select', { opts: L.SPLITS }), F('abs', 'Abs', 'select', { opts: ['yes', 'no'] }), F('note', 'Note')],
    line: (x) => [`${x.split}${x.abs === 'yes' ? ' + abs' : ''}`, x.note || ''] },
  run: { label: 'Runs', coll: 'runs', add: true, fields: [F('date', 'Date', 'date'), F('km', 'Distance (km)', 'number', { step: '0.01', min: 0 }), F('min', 'Time (minutes)', 'number', { step: '1', min: 0 })],
    line: (x) => [`${x.km} km`, `${x.min} min`] },
  weight: { label: 'Weight', coll: 'weights', add: true, fields: [F('date', 'Date', 'date'), F('kg', 'Weight (kg)', 'number', { step: '0.1', min: 30 })],
    line: (x) => [`${x.kg} kg`, ''] },
  session: { label: 'Training', coll: 'sessions', add: true, fields: [F('date', 'Date', 'date'), F('min', 'Minutes', 'number', { step: '1', min: 1 }), F('cat', 'Type', 'select', { opts: TRAIN_CATS })],
    line: (x) => [L.fmtMin(x.min), x.cat] },
  income: { label: 'Income', coll: 'income', add: true, fields: [F('date', 'Date', 'date'), F('amount', 'Amount (£)', 'number', { step: '0.01', min: 0 }), F('source', 'Source', 'source'), F('note', 'Note')],
    line: (x) => [`£${Number(x.amount).toFixed(2)}`, `${x.source}${x.note ? '. ' + x.note : ''}`] },
  trade: { label: 'Trades', fields: [F('note', 'Note'), F('usd', '$', 'text'), F('r', 'R', 'text'), F('link', 'Screenshot link', 'text')] },
  darija: { label: 'Darija', coll: 'words', add: true, fields: [F('date', 'Date', 'date'), F('text', 'Word or phrase'), F('meaning', 'Meaning')], line: (x) => [x.text, x.meaning || ''] },
  diary: { label: 'Diary', fields: [F('diary', 'Entry', 'area')] },
}
const ORDER = ['gym', 'run', 'weight', 'trade', 'session', 'income', 'darija', 'diary']
let seg = 'gym', q = ''
export const setSeg = (s) => { seg = s; q = '' }
export const setQuery = (v) => { q = v }
export const getSeg = () => seg

const byDate = (a, b) => (b.date || '').localeCompare(a.date || '') || 0
function tradesFlat() { return Object.entries(S.days).flatMap(([date, d]) => (d.trades || []).map((t) => ({ ...t, date }))).sort(byDate) }
const lineRow = (kind, id, date, a, b) => `<div class="li" data-act="logEdit" data-kind="${kind}" data-id="${id}"><b>${L.prettyDate(date)}</b><span>${esc(a)}${b ? ` <i class="mut">${esc(b)}</i>` : ''}</span><em>Edit</em></div>`

export function listHtml() {
  const K = KINDS[seg]
  if (seg === 'trade') return tradesFlat().map((t) => lineRow('trade', t.id, t.date, `${t.time} ${t.dir} ${t.outcome}${t.usd !== '' && t.usd != null ? ` $${t.usd}` : ''}${t.r ? ` ${t.r}R` : ''}${t.sim ? ' (sim)' : ''}`, t.followed === false ? 'RULE BROKEN' : t.note || '')).join('') || '<p class="mut pad">No trades yet.</p>'
  if (seg === 'diary') {
    const ds = Object.entries(S.days).filter(([, d]) => String(d.diary || '').trim()).sort((a, b) => b[0].localeCompare(a[0]))
    return ds.map(([k, d]) => lineRow('diary', k, k, d.diary.trim().slice(0, 70) + (d.diary.length > 70 ? '...' : ''), '')).join('') || '<p class="mut pad">Nothing written yet.</p>'
  }
  let items = [...S[K.coll]].sort(byDate)
  if (seg === 'darija' && q) { const n = q.toLowerCase(); items = items.filter((x) => `${x.text} ${x.meaning}`.toLowerCase().includes(n)) }
  return items.map((x) => lineRow(seg, x.id, x.date, ...K.line(x))).join('') || '<p class="mut pad">Nothing logged yet.</p>'
}

export function renderLog() {
  const K = KINDS[seg]
  return `<div class="eyebrow">LOG</div><h1 class="blk">Everything, newest first</h1>
  <div class="chips left">${ORDER.map((s) => `<button class="chip ${seg === s ? 'sel' : ''}" data-act="seg" data-v="${s}">${KINDS[s].label}</button>`).join('')}</div>
  ${seg === 'darija' ? `<input type="search" data-darija-q placeholder="Search My Darija" value="${esc(q)}" autocomplete="off">` : ''}
  ${K.add ? `<button class="btn wide" data-act="logAdd" data-kind="${seg}">Add entry</button>` : ''}
  <div class="list tight" id="loglist">${listHtml()}</div>`
}

// ---- add / edit sheet
export function findItem(kind, id) {
  if (kind === 'trade') { for (const [date, d] of Object.entries(S.days)) { const t = (d.trades || []).find((x) => x.id === id); if (t) return { ...t, date } } return null }
  if (kind === 'diary') return { diary: S.days[id]?.diary || '', date: id }
  return S[KINDS[kind].coll].find((x) => x.id === id) || null
}
export function defaults(kind, k) {
  const g = L.gymPlan(k)
  return { date: k, split: g?.split || L.SPLITS[0], abs: g?.abs ? 'yes' : 'no', cat: TRAIN_CATS[0], source: S.settings.sources[0], note: '' }
}
export function formHtml(kind, id, k) {
  const K = KINDS[kind], cur = id ? findItem(kind, id) : defaults(kind, k)
  const field = (f) => {
    const v = cur?.[f.name] ?? '', a = f.type === 'number' ? ` inputmode="decimal" step="${f.step || 'any'}" min="${f.min ?? ''}"` : ''
    let inner
    if (f.type === 'select' || f.type === 'source') { const opts = f.type === 'source' ? S.settings.sources : f.opts; inner = `<select name="${f.name}">${opts.map((o) => `<option ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` }
    else if (f.type === 'area') inner = `<textarea name="${f.name}" rows="8">${esc(v)}</textarea>`
    else inner = `<input name="${f.name}" type="${f.type === 'number' ? 'number' : f.type}"${a} value="${esc(v)}" ${f.name === 'note' || f.name === 'meaning' || f.name === 'link' || f.name === 'usd' || f.name === 'r' ? '' : 'required'} autocomplete="off">`
    return `<label class="fld"><span>${f.label}</span>${inner}</label>`
  }
  const del = id && kind !== 'trade' && kind !== 'diary' ? `<button type="button" class="btn danger wide" data-act="logDel" data-kind="${kind}" data-id="${id}">Delete</button>` : ''
  const note = kind === 'trade' ? '<p class="mut sm">Trades keep their result and rule record. You can only add detail.</p>' : ''
  return { title: id ? `Edit ${K.label.toLowerCase()}` : `Add ${K.label.toLowerCase()}`, html: `<form data-form="log" data-kind="${kind}" data-id="${id || ''}">${note}${K.fields.map(field).join('')}<button class="btn big-btn amberbg wide">Save</button>${del}</form>` }
}
// writes the form values into state. Trades: detail only. Returns false if invalid.
export function saveLog(kind, id, v) {
  const K = KINDS[kind], num = (x) => Number(String(x).replace(',', '.'))
  if (kind === 'trade') { const t = findTradeRef(id); if (!t) return false; for (const f of ['note', 'usd', 'r', 'link']) t[f] = String(v[f] ?? '').trim(); return true }
  if (kind === 'diary') { if (!S.days[id]) return false; S.days[id].diary = v.diary; return true }
  const o = { ...v }
  for (const f of K.fields) if (f.type === 'number') { o[f.name] = num(v[f.name]); if (!(o[f.name] >= (f.min ?? 0))) return false }
  if (kind === 'weight' && !(o.kg > 30)) return false
  if (kind === 'session') o.manual = true
  const arr = S[K.coll], cur = id && arr.find((x) => x.id === id)
  if (cur) Object.assign(cur, o); else arr.push({ id: uid(), ...o })
  return true
}
function findTradeRef(id) { for (const d of Object.values(S.days)) { const t = (d.trades || []).find((x) => x.id === id); if (t) return t } return null }
export const delLog = (kind, id) => { const c = KINDS[kind].coll; S[c] = S[c].filter((x) => x.id !== id) }
