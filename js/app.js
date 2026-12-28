import * as L from './logic.js'
import * as ST from './store.js'
import { S, save, dayRec, uid } from './store.js'
import { nowMs, todayKey, secNow, hhmmNow } from './clock.js'
import { prayerDay, refresh } from './prayer.js'
import { esc, clock, countdown, openSheet, closeSheet, sheetOpen } from './ui.js'
import { enablePush, disablePush, syncPush } from './push.js'
import { showLock, lockVisible } from './lock.js'
import { renderNow } from './views/now.js'
import { renderToday, nightKey, TRAIN_CATS, timerMs } from './views/today.js'
import { renderLog, KINDS, setSeg, setQuery, listHtml, formHtml, saveLog, delLog, getSeg } from './views/log.js'
import { renderWeek } from './views/week.js'
import { renderPlan } from './views/plan.js'
import { renderSettings } from './views/settings.js'

const $ = (s) => document.querySelector(s)
const localDT = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }
// Apple Health bridge: an iOS Shortcut opens the app with ?weight=&run=&runmin=&gym=1&date=. It is held until the PIN is entered, then logged.
try {
  const q = new URLSearchParams(location.search)
  if (['weight', 'run', 'gym'].some((x) => q.has(x))) { sessionStorage.setItem('lockin3.pending', JSON.stringify(Object.fromEntries(q))); history.replaceState(null, '', location.pathname) }
} catch {}
function applyPending() {
  let raw = null; try { raw = sessionStorage.getItem('lockin3.pending'); sessionStorage.removeItem('lockin3.pending') } catch {}
  if (!raw) return
  const p = JSON.parse(raw), k = /^\d{4}-\d\d-\d\d$/.test(p.date || '') ? p.date : todayKey(), done = []
  const kg = Number(p.weight), km = Number(p.run), min = Number(p.runmin) || 0
  if (kg > 30 && kg < 250) { S.weights = S.weights.filter((x) => x.date !== k); S.weights.push({ id: uid(), date: k, kg }); done.push(`${kg} kg`) }
  if (km > 0 && km < 100) { S.runs = S.runs.filter((x) => x.date !== k); S.runs.push({ id: uid(), date: k, km, min }); done.push(`${km} km run`) }
  if (p.gym === '1' && !S.gym.some((x) => x.date === k)) { const g = L.gymPlan(k) || { split: L.SPLITS[0], abs: false }; S.gym.push({ id: uid(), date: k, split: g.split, abs: g.abs ? 'yes' : 'no', note: 'From Health' }); done.push('gym') }
  if (done.length) { commit(); toast('Imported from Health', done.join(', '), 'ok') }
}
const main = $('#main')
const TABS = ['now', 'today', 'log', 'week', 'plan']
let route = { tab: 'now', sub: null }
try { const t = localStorage.getItem('lockin3.tab'); if (TABS.includes(t)) route.tab = t } catch {}
let weekSel = null, lastRender = 0, lastKey = todayKey(), toasts = [], hiddenAt = 0, syncT = null

const ctx = () => { const k = todayKey(); return { k, sec: secNow(), pd: prayerDay(k), w: L.weekOf(S.startDate, k) } }

// ---------------- render ----------------
function render() {
  if (!S) return
  const c = ctx(), y = window.scrollY
  main.innerHTML = route.sub === 'settings' ? renderSettings() : { now: renderNow, today: renderToday, log: renderLog, week: (x) => renderWeek(x, weekSel), plan: renderPlan }[route.tab](c)
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('sel', b.dataset.tab === route.tab))
  renderToasts()
  window.scrollTo(0, y)
  lastRender = Date.now()
}
const renderToasts = () => { $('#toasts').innerHTML = toasts.map((t, i) => `<div class="toast ${t.kind || ''}" data-act="dismissToast" data-i="${i}"><b>${esc(t.title)}</b>${t.body ? `<span>${esc(t.body)}</span>` : ''}</div>`).join('') }
function toast(title, body, kind) { toasts.push({ title, body, kind }); if (toasts.length > 3) toasts.shift(); renderToasts() }
const commit = () => { save(); render(); clearTimeout(syncT); syncT = setTimeout(syncPush, 1500) }

// ---------------- sheets ----------------
const radio = (name, opts, sel) => `<div class="seg">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === sel ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`
const field = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`
const fd = (form) => Object.fromEntries(new FormData(form))

function nightSheet() {
  const c = ctx(), nk = nightKey(c), n = L.getDay(S, nk).night || {}
  openSheet('Night check', `<form data-form="night" data-k="${nk}">
    ${field('Lights-out time', `<input type="time" name="lights" value="${n.lights || hhmmNow()}" required>`)}
    ${field('TikTok minutes today (iOS Screen Time)', `<input type="number" name="tiktok" inputmode="numeric" min="0" value="${n.tiktok ?? ''}" required>`)}
    ${field('Rate the day, 1 to 10', `<input type="number" name="rate" inputmode="numeric" min="1" max="10" value="${n.rate ?? ''}" required>`)}
    ${field('One win', `<input name="win" value="${esc(n.win || '')}" autocomplete="off">`)}
    ${field("Tomorrow's one focus", `<input name="focus" value="${esc(n.focus || '')}" autocomplete="off">`)}
    <button class="btn big-btn amberbg wide">Save night check</button></form>`)
}
function tradeSheet() {
  openSheet('Log trade', `<form data-form="trade">
    ${field('Time', `<input type="time" name="time" value="${hhmmNow()}" required>`)}
    ${field('Direction', radio('dir', [['long', 'Long'], ['short', 'Short']], 'long'))}
    ${field('Result', radio('outcome', [['win', 'Win'], ['loss', 'Loss'], ['be', 'Break even']], 'win'))}
    <div class="two">${field('$', `<input name="usd" inputmode="decimal" placeholder="0">`)}${field('R', `<input name="r" inputmode="decimal" placeholder="0">`)}</div>
    ${field('Screenshot link', `<input name="link" type="url" placeholder="https://" autocomplete="off">`)}
    ${field('Followed every rule?', radio('followed', [['yes', 'Yes'], ['no', 'No']], 'yes'))}
    ${field('One-line note', `<input name="note" autocomplete="off">`)}
    <button class="btn big-btn amberbg wide">Save trade</button></form>`)
}
const logSheet = (kind, id) => { const f = formHtml(kind, id, todayKey()); openSheet(f.title, f.html) }
const quickSheet = (title, inner) => openSheet(title, `<form data-form="quick" data-t="${title}">${inner}<button class="btn big-btn amberbg wide">Save</button></form>`)

// ---------------- actions ----------------
const exists = (coll, k) => S[coll].find((x) => x.date === k)
const actions = {
  tab: (d) => { route = { tab: d.tab, sub: null }; try { localStorage.setItem('lockin3.tab', d.tab) } catch {} ; render(); window.scrollTo(0, 0) },
  tick: (d) => { const r = dayRec(todayKey()); r.ticks[d.id] = !r.ticks[d.id]; commit() },
  fullDay: () => { dayRec(todayKey()).fullDay = true; commit() },
  uber: () => { const k = todayKey(), r = dayRec(k); r.uber = !L.dayCfg(S, k).uber; commit() },
  prayer: (d) => { const r = dayRec(todayKey()); r.prayers[d.p] = r.prayers[d.p] === d.v ? null : d.v; commit() },
  night: nightSheet,
  prep: (d) => { const r = dayRec(todayKey()); r.prep[d.id] = !r.prep[d.id]; commit() },
  redFolder: () => { const r = dayRec(todayKey()); r.redFolder = { on: !r.redFolder?.on, time: r.redFolder?.time || '' }; commit() },
  logTrade: () => { const c = ctx(), g = L.canLog(S, c.k, c.sec / 60); if (g.ok) tradeSheet(); else toast(g.msg, '', 'bad') },
  gym: () => { const k = todayKey(), x = exists('gym', k); if (x) return logSheet('gym', x.id); const g = L.gymPlan(k) || { split: L.SPLITS[0], abs: false }; S.gym.push({ id: uid(), date: k, split: g.split, abs: g.abs ? 'yes' : 'no', note: '' }); commit(); toast('Gym logged', g.split) },
  run: () => { const k = todayKey(), x = exists('runs', k); if (x) return logSheet('run', x.id); quickSheet('Run', `${field('Distance (km)', `<input name="km" type="number" inputmode="decimal" step="0.01" min="0.1" placeholder="${L.WEEKS[L.weekOf(S.startDate, k)].run}" required>`)}${field('Time (minutes)', `<input name="min" type="number" inputmode="numeric" min="1" placeholder="28" required>`)}`) },
  weight: () => { const k = todayKey(), x = exists('weights', k); if (x) return logSheet('weight', x.id); const last = [...S.weights].sort((a, b) => b.date.localeCompare(a.date))[0]; quickSheet('Weight', field('Weight (kg)', `<input name="kg" type="number" inputmode="decimal" step="0.1" min="30" value="${last?.kg ?? ''}" required>`)) },
  moneyNone: () => { dayRec(todayKey()).moneyNone = true; commit() },
  cat: (d) => { if (!S.timer.running) { S.timer.cat = d.v; commit() } },
  timerStart: () => { const t = S.timer; if (!t.acc) t.date = todayKey(); t.running = true; t.startedAt = nowMs(); commit() },
  timerPause: () => { const t = S.timer; t.acc = timerMs(t); t.running = false; commit() },
  timerStop: () => {
    const t = S.timer, min = Math.round(timerMs(t) / 60000)
    if (min >= 1) { S.sessions.push({ id: uid(), date: t.date || todayKey(), min, cat: t.cat }); toast('Session saved', `${min} min. ${t.cat}`) } else toast('Under a minute', 'Not saved.')
    S.timer = { ...S.timer, running: false, startedAt: 0, acc: 0, date: '' }; commit()
  },
  dtStart: () => { const t = S.dtimer; if (!t.acc) t.date = todayKey(); t.running = true; t.startedAt = nowMs(); commit() },
  dtPause: () => { const t = S.dtimer; t.acc = timerMs(t); t.running = false; commit() },
  dtStop: () => {
    const t = S.dtimer, min = Math.round(timerMs(t) / 60000)
    if (min >= 1) { dayRec(t.date || todayKey()).darijaMin += min; toast('Darija saved', `${min} min`) } else toast('Under a minute', 'Not saved.')
    S.dtimer = { ...S.dtimer, running: false, startedAt: 0, acc: 0, date: '' }; commit()
  },
  dtAdd: () => { dayRec(todayKey()).darijaMin += 5; commit() },
  seg: (d) => { setSeg(d.v); render() },
  logAdd: (d) => logSheet(d.kind, ''),
  logEdit: (d) => logSheet(d.kind, d.id),
  logDel: (d) => { delLog(d.kind, d.id); closeSheet(); commit() },
  weekNav: (d) => { const cur = weekSel ?? L.weekOf(S.startDate, todayKey()); weekSel = Math.min(3, Math.max(0, cur + Number(d.d))); render() },
  copySummary: async (d) => {
    const text = L.summaryText(S, Number(d.w)); let ok = false
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
    if (!ok) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy') } catch {} ta.remove() }
    const el = $('#copied'); if (el) el.textContent = ok ? 'Copied. Paste it to Claude.' : 'Copy blocked. Long-press the text below to copy.'
    if (!ok && el) el.insertAdjacentHTML('afterend', `<textarea class="copybox" rows="8" readonly>${esc(text)}</textarea>`)
  },
  openSettings: () => { route.sub = 'settings'; render(); window.scrollTo(0, 0) },
  closeSettings: () => { route.sub = null; render() },
  nightShift: () => { S.settings.nightShift = !S.settings.nightShift; commit() },
  plToggle: (d) => { const [wd, f] = d.pl.split('.'); const p = (S.settings.planner[wd] ||= { ...L.defaultPlanner()[wd] }); p[f] = !p[f]; commit() },
  delExam: (d) => { S.settings.exams = S.settings.exams.filter((e) => e !== d.d); commit() },
  delSource: (d) => { if (S.settings.sources.length > 1) S.settings.sources.splice(Number(d.i), 1); commit() },
  notif: (d) => { S.settings.notif[d.id] = !S.settings.notif[d.id]; commit() },
  pushOn: async (d, el) => {
    el.disabled = true; el.textContent = 'Turning on...'
    try { await enablePush(); toast('Notifications on', 'Reminders now arrive with the app closed.', 'ok') } catch (e) { toast('Could not turn on', e.message, 'bad') }
    render()
  },
  pushOff: async () => { await disablePush(); toast('Notifications off'); render() },
  delCheck: (d) => { if (S.settings.checklist.length <= 1) return toast('Keep at least one item', 'An empty checklist would unlock trading.'); S.settings.checklist = S.settings.checklist.filter((i) => i.id !== d.id); commit() },
  lockNow: () => lockApp(),
  pinChange: () => openSheet('Change PIN', `<form data-form="pinChange">${field('Current PIN', `<input name="old" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off">`)}${field('New PIN (6 digits)', `<input name="new" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off">`)}<p class="mut sm">Forgetting the PIN means the data cannot be recovered.</p><button class="btn big-btn amberbg wide">Change PIN</button></form>`),
  exportFile: async () => {
    const text = await ST.exportVaultText(), a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = `lock-in-backup-${todayKey()}.json`
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    const m = $('#dataMsg'); if (m) m.textContent = 'Saved. If nothing downloaded, use Copy.'
  },
  exportCopy: async () => { let ok = false; try { await navigator.clipboard.writeText(await ST.exportVaultText()); ok = true } catch {} const m = $('#dataMsg'); if (m) m.textContent = ok ? 'Encrypted backup copied.' : 'Copy blocked. Use Export.' },
  importAsk: () => openSheet('Import a backup', `<form data-form="importVault"><label class="fld"><span>Backup file</span><input type="file" name="file" accept=".json,application/json"></label><label class="fld"><span>or paste the backup text</span><textarea name="t" rows="3"></textarea></label>${field('PIN the backup was made with', `<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off">`)}<p class="mut sm">This replaces everything on this phone.</p><button class="btn big-btn amberbg wide">Import</button></form>`),
  oldExport: () => oldExport(),
  oldDelete: () => openSheet('Delete old data', `<p>This removes the unencrypted v2 data from this phone. Export it first if you want it.</p><button class="btn danger big-btn wide" data-act="doOldDelete">Delete old data</button><button class="btn ghost wide" data-act="closeSheet">Cancel</button>`),
  doOldDelete: () => { ST.deleteLegacyV2(); closeSheet(); render(); toast('Old data deleted') },
  resetAsk: () => openSheet('Delete all data', `<p>This deletes the PIN and every day, log and diary entry on this phone. It cannot be undone. Export first if unsure.</p><button class="btn danger big-btn wide" data-act="doReset">Delete everything</button><button class="btn ghost wide" data-act="closeSheet">Cancel</button>`),
  doReset: () => { closeSheet(); ST.wipe(); toasts = []; route = { tab: 'now', sub: null }; weekSel = null; main.innerHTML = ''; start() },
  ctrAdd: () => openSheet('Add counter', `<form data-form="ctrAdd">${field('What are you counting days without?', '<input name="name" placeholder="e.g. Days clean" required autocomplete="off">')}${field('Clean since', `<input type="datetime-local" name="since" value="${localDT(nowMs())}" required>`)}<button class="btn big-btn amberbg wide">Start counting</button></form>`),
  ctrRelapse: (d) => { const c = S.counters.find((x) => x.id === d.id); if (c) openSheet('Relapsed?', `<form data-form="ctrRelapse" data-id="${c.id}"><p>This resets <b>${esc(c.name)}</b> from ${L.counterDays(c, nowMs())} days to 0. It is kept in the history. Be honest, then keep going: never miss twice.</p>${field('What happened? (optional)', '<input name="note" autocomplete="off">')}<button class="btn danger big-btn wide">Reset to 0</button><button type="button" class="btn ghost wide" data-act="closeSheet">Cancel</button></form>`) },
  ctrEdit: (d) => { const c = S.counters.find((x) => x.id === d.id); if (c) openSheet('Edit counter', `<form data-form="ctrEdit" data-id="${c.id}">${field('Name', `<input name="name" value="${esc(c.name)}" required autocomplete="off">`)}${field('Clean since', `<input type="datetime-local" name="since" value="${localDT(c.since)}" required>`)}<p class="mut sm">History: ${(c.history || []).map((h) => `${L.prettyDate(L.keyOf(new Date(h.end)))} (${Math.floor((h.end - h.start) / 864e5)}d)`).join(', ') || 'no relapses'}</p><button class="btn big-btn amberbg wide">Save</button><button type="button" class="btn danger wide" data-act="ctrDel" data-id="${c.id}">Delete counter</button></form>`) },
  ctrDel: (d) => { S.counters = S.counters.filter((x) => x.id !== d.id); closeSheet(); commit() },
  closeSheet,
  dismissToast: (d) => { toasts.splice(Number(d.i), 1); renderToasts() },
}
function oldExport() {
  const t = ST.legacyV2Text(); if (!t) return
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = 'lock-in-v2-old-data.json'
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
window.addEventListener('lockin-old-export', oldExport)

const forms = {
  startDate: (f) => { S.startDate = fd(f).d; weekSel = null; commit(); toast('Start date saved') },
  addExam: (f) => { const d = fd(f).d; if (d && !S.settings.exams.includes(d)) S.settings.exams.push(d); S.settings.exams.sort(); commit() },
  addSource: (f) => { const t = fd(f).t.trim(); if (t && !S.settings.sources.includes(t)) S.settings.sources.push(t); commit() },
  checkItem: (f) => { const i = S.settings.checklist.find((x) => x.id === f.dataset.id), t = fd(f).t.trim(); if (i && t) i.text = t; commit() },
  addCheck: (f) => { const t = fd(f).t.trim(); if (t) S.settings.checklist.push({ id: uid(), text: t }); commit() },
  income: (f) => { const v = fd(f), a = Number(String(v.amount).replace(',', '.')); if (!(a >= 0)) return; S.income.push({ id: uid(), date: todayKey(), amount: a, source: v.source, note: '' }); commit() },
  word: (f) => { const v = fd(f); S.words.push({ id: uid(), date: todayKey(), text: v.text.trim(), meaning: v.meaning.trim() }); commit(); toast('Saved to My Darija', v.text.trim()) },
  log: (f) => { const kind = f.dataset.kind, id = f.dataset.id; if (!saveLog(kind, id, fd(f))) return toast('Check the numbers', '', 'bad'); closeSheet(); commit() },
  quick: (f) => {
    const v = fd(f), k = todayKey(), t = f.dataset.t
    if (t === 'Run') S.runs.push({ id: uid(), date: k, km: Number(v.km), min: Number(v.min) })
    else if (t === 'Weight') S.weights.push({ id: uid(), date: k, kg: Number(v.kg) })
    closeSheet(); commit()
  },
  night: (f) => {
    const v = fd(f), r = dayRec(f.dataset.k)
    r.night = { saved: true, lights: v.lights, tiktok: Number(v.tiktok), rate: Number(v.rate), win: v.win.trim(), focus: v.focus.trim() }
    closeSheet(); commit(); toast('Night check saved', v.focus ? `Tomorrow: ${v.focus}` : '')
  },
  trade: (f) => {
    const k = todayKey(), v = fd(f), [h, m] = v.time.split(':').map(Number), g = L.canLog(S, k, h * 60 + m)
    if (!g.ok) return toast(g.msg, 'Change the time or wait.', 'bad') // red-folder window is checked against the time you enter
    const r = dayRec(k)
    r.trades.push({ id: uid(), time: v.time, dir: v.dir, outcome: v.outcome, usd: v.usd.trim(), r: v.r.trim(), link: v.link.trim(), followed: v.followed === 'yes', note: v.note.trim(), checklist: true, sim: L.simInfo(S, k).sim })
    closeSheet(); commit()
    if (v.outcome === 'loss') toast('Done. Close the platform.', '', 'bad')
    else if (r.trades.length >= L.MAX_TRADES) toast('Done for today', '', 'bad')
    if (v.followed === 'no') { const nd = L.firstTradingDayFrom(L.addDays(k, 1)); toast('Rule broken', nd === L.addDays(k, 1) ? 'Tomorrow is SIM ONLY.' : `Next trading day (${L.DAY[L.dow(nd)]}) is SIM ONLY.`, 'bad') }
  },
  ctrAdd: (f) => { const v = fd(f), t = new Date(v.since).getTime(); if (!v.name.trim() || !(t <= nowMs())) return toast('Check the name and start time', 'It cannot start in the future.', 'bad'); S.counters.push({ id: uid(), name: v.name.trim(), since: t, history: [] }); closeSheet(); commit() },
  ctrRelapse: (f) => { const c = S.counters.find((x) => x.id === f.dataset.id); if (c) L.counterRelapse(c, nowMs(), fd(f).note.trim()); closeSheet(); commit(); toast('Counter reset', 'Day 0. Start again now.') },
  ctrEdit: (f) => { const c = S.counters.find((x) => x.id === f.dataset.id), v = fd(f), t = new Date(v.since).getTime(); if (c && v.name.trim() && t <= nowMs()) { c.name = v.name.trim(); c.since = t } closeSheet(); commit() },
  pinChange: async (f) => {
    const v = fd(f)
    if (!(await ST.verifyPin(v.old))) return toast('Wrong current PIN', '', 'bad')
    if (!/^\d{6}$/.test(v.new)) return toast('PIN must be 6 digits', '', 'bad')
    await ST.changePin(v.new); closeSheet(); toast('PIN changed', 'Remember it. It cannot be recovered.', 'ok')
  },
  importVault: async (f) => {
    const v = fd(f), file = f.querySelector('input[type=file]').files[0], text = file ? await file.text() : v.t
    try { await ST.importVaultText(text, v.pin); closeSheet(); render(); toast('Backup imported', '', 'ok') } catch { toast('Import failed', 'Wrong PIN or not a LOCK IN backup.', 'bad') }
  },
}

// ---------------- events ----------------
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t || t.disabled || !S) return
  actions[t.dataset.act]?.(t.dataset, t)
})
document.addEventListener('submit', (e) => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); if (S) forms[f.dataset.form]?.(f) })
document.addEventListener('change', (e) => {
  const t = e.target
  if (!S) return
  if (t.dataset.pl) { const [wd, f] = t.dataset.pl.split('.'); const p = (S.settings.planner[wd] ||= { ...L.defaultPlanner()[wd] }); p[f] = t.value; return commit() }
  if (t.dataset.red === 'time') { const r = dayRec(todayKey()); r.redFolder = { on: true, time: t.value }; commit() }
  if (t.dataset.spend !== undefined) { dayRec(todayKey()).spend = Math.max(0, Number(t.value) || 0); commit() }
})
// the diary saves as you type (no re-render, so the keyboard stays up); the row ticks on focus-out
document.addEventListener('input', (e) => {
  if (!S) return
  if (e.target.dataset.diary !== undefined) { dayRec(todayKey()).diary = e.target.value; save() }
  if (e.target.dataset.darijaQ !== undefined) { setQuery(e.target.value); $('#loglist').innerHTML = listHtml() }
})
document.addEventListener('focusout', (e) => { if (S && e.target.dataset?.diary !== undefined) render() })

// ---------------- reminders ----------------
async function fire(r) {
  toast(r.title, '', 'amber')
  try { if (!S.pushOn && 'Notification' in window && Notification.permission === 'granted') { const reg = await navigator.serviceWorker.ready; reg.showNotification('LOCK IN', { body: r.title, tag: r.id, icon: 'icons/icon-192.png' }) } } catch {}
}
function checkReminders(c) {
  for (const r of L.remindersFor(S, c.k, c.pd)) {
    const key = `${c.k}.${r.id}`
    if (S.fired[key] || c.sec < r.at * 60 || c.sec >= r.at * 60 + 300) continue
    S.fired[key] = 1; save(); fire(r)
  }
}

// ---------------- 1 second tick: timers survive lock because everything derives from timestamps ----------------
function tick() {
  if (!S) return
  const c = ctx(), n = nowMs()
  let stale = false
  document.querySelectorAll('[data-cd]').forEach((el) => { const s = (Number(el.dataset.cd) - n) / 1000; el.textContent = countdown(s); if (s <= 0) stale = true })
  document.querySelectorAll('[data-elapsed]').forEach((el) => { el.textContent = clock(timerMs(el.dataset.elapsed === 'darija' ? S.dtimer : S.timer) / 1000) })
  checkReminders(c)
  const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)
  if (c.k !== lastKey) { lastKey = c.k; render(); return }
  if (!sheetOpen() && !typing && ((stale && Date.now() - lastRender > 3000) || Date.now() - lastRender > 15000)) render()
}
setInterval(tick, 1000)

// ---------------- lock: on open, and after 2 minutes in the background ----------------
async function lockApp() {
  if (!S) return
  await ST.lock(); main.innerHTML = ''; closeSheet(); $('#toasts').innerHTML = ''; toasts = []
  start()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { document.body.classList.add('cover'); hiddenAt = Date.now(); if (S) ST.flush(); return }
  document.body.classList.remove('cover')
  if (S && Date.now() - hiddenAt > 120000) return lockApp()
  if (S) { tick(); render(); boot() }
})
window.addEventListener('pagehide', () => { if (S) ST.flush() })

// ---------------- boot ----------------
async function boot() { if (S && (await refresh(todayKey()))) render() }
function start() {
  showLock(() => { lastKey = todayKey(); render(); boot(); syncPush(); applyPending() })
}
start()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
