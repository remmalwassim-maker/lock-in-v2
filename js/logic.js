// LOCK IN v3 (Reset 2): all rules and maths. Pure functions: no DOM, no storage. Unit-tested in tests/.
// "state" shape: { startDate, settings{planner,nightShift,exams,checklist,sources,notif}, days{}, gym[], runs[], weights[], sessions[], income[], words[] }

export const PLAN_DAYS = 30
export const DEFAULT_START = '2026-12-28' // Monday; day 30 = Tue 26 Jan 2027
export const GOAL_DATE = '2027-03-31'
export const TRAIN_DAY_MIN = 180
export const DARIJA_MIN = 15
export const MAX_TRADES = 2
export const URGE_NONE = 0
export const AREAS = [['iman', 'Iman'], ['body', 'Body'], ['trading', 'Trading'], ['money', 'Money'], ['mind', 'Mind']]
export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
export const PNAME = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }
export const SPLITS = ['Chest', 'Back', 'Arms & shoulders']
export const DEFAULT_EXAMS = ['2027-01-13', '2027-01-20', '2027-01-25', '2027-01-28']
export const DEFAULT_SOURCES = ['Uber Eats', 'Stewarding', 'Babysitting', 'Editing', 'Other']
export const WEEKS = [
  { tiktok: 180, lights: '01:30', run: 3 },
  { tiktok: 120, lights: '01:00', run: 3.5 },
  { tiktok: 90, lights: '00:30', run: 4 },
  { tiktok: 60, lights: '00:00', run: 5 },
]

// ---------- dates (keys are local YYYY-MM-DD) ----------
const pad = (n) => String(n).padStart(2, '0')
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d) }
export const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5)
export const dow = (k) => parseKey(k).getDay() // 0 = Sunday
export const toMin = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m }
export const hm = (m) => { m = Math.round(m); return `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad((((m % 60) + 60) % 60))}` }
export const fmtMin = (m) => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h}h ${pad(m % 60)}m` : `${m}m` }
export const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const prettyDate = (k) => { const d = parseKey(k); return `${DAY[d.getDay()].slice(0, 3)} ${d.getDate()} ${MON[d.getMonth()]}` }
export const dayIndex = (start, k) => diffDays(start, k)
export const inPlan = (start, k) => { const i = dayIndex(start, k); return i >= 0 && i < PLAN_DAYS }
export const weekOf = (start, k) => Math.min(3, Math.max(0, Math.floor(dayIndex(start, k) / 7)))
export function weekDates(start, w) {
  const s = addDays(start, w * 7), e = w === 3 ? addDays(start, PLAN_DAYS - 1) : addDays(s, 6), out = []
  for (let k = s; k <= e; k = addDays(k, 1)) out.push(k)
  return out
}

// ---------- state helpers ----------
export const emptyDay = () => ({ prayers: {}, ticks: {}, diary: '', darijaMin: 0, fullDay: false, prep: {}, redFolder: null, trades: [], night: null, spend: 0, spendNote: '', moneyNone: false, uber: undefined })
export const getDay = (state, k) => ({ ...emptyDay(), ...(state.days[k] || {}) })
export const defaultPlanner = () => {
  const p = {}
  for (let d = 0; d < 7; d++) p[d] = { type: d >= 1 && d <= 5 ? 'uni' : 'free', football: false, run: d === 2 || d === 4 || d === 6, uber: false }
  return p
}
const arr = (state, k) => state[k] || []

// ---------- day types ----------
export const isTradingDay = (k) => { const d = dow(k); return d >= 1 && d <= 4 } // live session Mon-Thu
export function revisionDates(exams) { const s = new Set(); for (const e of exams || []) { s.add(addDays(e, -1)); s.add(addDays(e, -2)) } return s }
export const isRevision = (state, k) => revisionDates(state.settings.exams).has(k)
export const isExamDay = (state, k) => (state.settings.exams || []).includes(k)
export function dayCfg(state, k) {
  const p = { ...defaultPlanner()[dow(k)], ...((state.settings.planner || {})[dow(k)] || {}) }
  let type = p.type
  if (type === 'night' && !state.settings.nightShift) type = 'uni'
  const uber = getDay(state, k).uber ?? p.uber
  return { type, football: !!p.football, run: !!p.run && !p.football, uber: type !== 'night' && !!uber, revision: isRevision(state, k), exam: isExamDay(state, k), friday: dow(k) === 5 }
}
export const isShiftDay = (state, k) => dayCfg(state, k).type === 'night'
export const dayTypeLabel = (state, k) => { const c = dayCfg(state, k); return (c.exam ? 'Exam day' : c.revision ? 'Revision day' : { uni: 'Uni day', free: 'Free day', night: 'Night shift day' }[c.type]) + (c.uber ? ' + Uber Eats' : '') }

export function gymPlan(k) {
  const d = dow(k); if (d === 0) return null // Sunday = rest
  return { split: SPLITS[(d - 1) % 3], abs: d % 2 === 1 } // abs every other session (Mon, Wed, Fri)
}

// ---------- the daily checklist: grouped by area, built from the week phase and day type ----------
export function itemsFor(state, k) {
  const w = weekOf(state.startDate, k), c = dayCfg(state, k), d = dow(k), g = gymPlan(k), I = []
  const add = (area, id, label, sub = '') => I.push({ area, id, label, sub })
  for (const p of PRAYERS) add('iman', 'p_' + p, PNAME[p])
  add('iman', 'dua', 'Dua after every prayer')
  if (w >= 1) add('iman', 'quran', '5 minutes of Quran with translation')
  if (w >= 2) add('iman', 'tahajjud', 'Tahajjud before bed')
  if (g) add('body', 'gym', 'Gym', `${g.split}${g.abs ? ' + abs' : ''}`)
  if (c.run) add('body', 'run', 'Run', `Easy 25 to 30 min. Aim ~${WEEKS[w].run} km`)
  add('body', 'clean', 'Clean eating')
  add('body', 'nosnack', 'No snacks in my room')
  if (d === 1) add('body', 'weight', 'Weigh in', 'Mondays only')
  if (d >= 1 && d <= 5) add('trading', 'train', c.revision ? 'Revision, 3h timed' : 'Training, 3h timed', 'Live session does not count')
  if (d >= 1 && d <= 4) add('trading', 'live', 'Live session', 'Checklist before, journal after')
  if (d === 5) add('trading', 'review', 'Weekly trade review', 'No live session on Fridays')
  add('money', 'money', 'Money logged', 'Income, spend, or nothing today')
  add('mind', 'darija', `Darija ${DARIJA_MIN} min`)
  add('mind', 'phone', 'Phone across the room')
  add('mind', 'night', 'Night check')
  add('mind', 'diary', 'Diary, one line')
  return I
}
export const trainMin = (state, k) => arr(state, 'sessions').filter((s) => s.date === k).reduce((a, s) => a + s.min, 0)
export function itemDone(state, k, id) {
  const d = getDay(state, k)
  if (id.startsWith('p_')) return !!d.prayers[id.slice(2)]
  switch (id) {
    case 'gym': return arr(state, 'gym').some((x) => x.date === k)
    case 'run': return arr(state, 'runs').some((x) => x.date === k)
    case 'weight': return arr(state, 'weights').some((x) => x.date === k)
    case 'train': return trainMin(state, k) >= TRAIN_DAY_MIN
    case 'money': return d.moneyNone || arr(state, 'income').some((x) => x.date === k) || d.spend > 0
    case 'darija': return (d.darijaMin || 0) >= DARIJA_MIN
    case 'live': return !!d.ticks.live || d.trades.length > 0
    case 'night': return !!(d.night && d.night.saved)
    case 'diary': return String(d.diary || '').trim().length > 0
    default: return !!d.ticks[id]
  }
}
export function areaStats(state, k) {
  const out = {}
  for (const [a] of AREAS) out[a] = { done: 0, total: 0 }
  for (const it of itemsFor(state, k)) { out[it.area].total++; if (itemDone(state, k, it.id)) out[it.area].done++ }
  for (const a in out) out[a].pct = out[a].total ? out[a].done / out[a].total : null
  return out
}
export function dayPct(state, k) {
  const I = itemsFor(state, k); if (!I.length) return 1
  return I.filter((i) => itemDone(state, k, i.id)).length / I.length
}

// ---------- Minimum Day (yesterday under 50%) ----------
export const minDone = (state, k) => { const d = getDay(state, k); return PRAYERS.every((p) => d.prayers[p]) && String(d.diary || '').trim().length > 0 && !!d.ticks.phone }
export function minModeActive(state, k) {
  if (dayIndex(state.startDate, addDays(k, -1)) < 0) return false
  if (getDay(state, k).fullDay) return false
  return !dayKept(state, addDays(k, -1))
}
export function dayKept(state, k) {
  if (dayPct(state, k) >= 0.5) return true
  return minModeActive(state, k) && minDone(state, k)
}
export function threeInRow(state, k) {
  for (let i = 1; i <= 3; i++) { const y = addDays(k, -i); if (dayIndex(state.startDate, y) < 0 || dayKept(state, y)) return false }
  return true
}

// ---------- timers (derived from timestamps, never from ticks) ----------
export const timerElapsed = (t, nowMs) => (t.acc || 0) + (t.running ? nowMs - t.startedAt : 0)
export function darijaStreak(state, k) {
  const ok = (x) => (getDay(state, x).darijaMin || 0) >= DARIJA_MIN
  let n = 0, x = ok(k) ? k : addDays(k, -1)
  while (ok(x)) { n++; x = addDays(x, -1) }
  return n
}

// ---------- live session rules ----------
export const MAX = MAX_TRADES
export function tradingState(state, k) {
  const d = getDay(state, k), w = dow(k)
  if (w === 5) return { open: false, code: 'friday', msg: 'No trading Friday. Weekly trade review instead.' }
  if (w === 0 || w === 6) return { open: false, code: 'weekend', msg: 'No live session today' }
  if (d.trades.some((t) => t.outcome === 'loss')) return { open: false, code: 'loss', msg: 'Done. Close the platform.' }
  if (d.trades.length >= MAX_TRADES) return { open: false, code: 'max', msg: 'Done for today' }
  return { open: true, code: 'open', msg: '' }
}
// red-folder day: you may trade, but no entries from 10 min before to 15 min after the release
export function newsWindow(state, k) {
  const r = getDay(state, k).redFolder
  if (!r || !r.on || !r.time) return null
  const t = toMin(r.time)
  return { from: t - 10, to: t + 15, release: t }
}
export const inNews = (state, k, min) => { const n = newsWindow(state, k); return !!n && min >= n.from && min < n.to }
export const prepDone = (state, k) => { const d = getDay(state, k); return (state.settings.checklist || []).every((i) => d.prep[i.id]) }
export function canLog(state, k, nowMin) {
  const t = tradingState(state, k)
  if (!t.open) return { ok: false, msg: t.msg }
  if (!prepDone(state, k)) return { ok: false, msg: 'Tick every prep item first' }
  if (nowMin != null && inNews(state, k, nowMin)) { const n = newsWindow(state, k); return { ok: false, msg: `News window. No entries until ${hm(n.to)}` } }
  return { ok: true, msg: '' }
}
export const firstTradingDayFrom = (k) => { while (!isTradingDay(k)) k = addDays(k, 1); return k }
// a rule-break trade makes the next trading day SIM ONLY (banner starts the day after the break)
export function simInfo(state, k) {
  let sim = false, banner = null
  for (const b of Object.keys(state.days)) {
    if (b >= k || !getDay(state, b).trades.some((t) => t.followed === false)) continue
    const f = addDays(b, 1), s = firstTradingDayFrom(f)
    if (k === s) { sim = true; banner = 'SIM ONLY today. A rule was broken.' }
    else if (k === f && !banner) banner = `SIM ONLY next trading day (${DAY[dow(s)]}). A rule was broken.`
  }
  return { sim, banner }
}

// ---------- today's schedule, built from the day type ----------
export function blocksFor(state, k) {
  const c = dayCfg(state, k), d = dow(k), B = [], T = toMin
  const add = (id, label, start, end, sub = '') => B.push({ id, label, start, end, sub })
  const trade = d >= 1 && d <= 4, weekday = d >= 1 && d <= 5
  const trainLabel = c.revision ? 'REVISION' : 'TRAINING'
  const sess = () => {
    if (trade) { add('prep', 'PREP', 840, 870, 'Checklist first.'); add('session', 'LIVE SESSION', 870, 930, 'Hard stop 15:30, or 2 trades.'); add('journal', 'JOURNAL', 930, 960, 'Journal every trade.') }
    else if (d === 5) add('review', 'TRADE REVIEW', 870, 930, 'No live session. Review the week.')
  }
  if (c.type === 'night') {
    add('shift', 'SHIFT', 0, 420, 'Fajr on time during the shift.')
    add('sleep', 'SLEEP', 450, 810)
    sess()
    add('gymrun', 'GYM + RUN', 960, 1050)
    if (weekday) add('train', trainLabel, 1050, 1230, '3 hours, timed.')
    add('nap', 'NAP', 1230, 1350)
    add('leave', 'LEAVE FOR SHIFT', 1370, 1380, 'Shift starts 23:00.')
    add('shiftstart', 'SHIFT', 1380, 1440)
    return B
  }
  if (c.type !== 'uni' && weekday) add('train', trainLabel, 540, 720, '3 hours, timed.')
  sess()
  if (c.uber) {
    add('gymrun', 'GYM + RUN', 960, 1050)
    if (c.type === 'uni' && weekday) add('train', trainLabel, 1050, 1080, 'Start now. Finish what is left after Uber.')
    add('uber', 'UBER EATS', 1080, 1380)
    add('nightcheck', 'NIGHT CHECK', 1380, 1410)
    return B
  }
  if (c.type === 'uni') {
    if (weekday) add('train', trainLabel, 960, 1140, '3 hours, timed.')
    add('gymrun', 'GYM + RUN', weekday ? 1140 : 960, weekday ? 1230 : 1050)
    add('free', 'FREE TIME', 1230, 1350)
  } else {
    add('gymrun', 'GYM + RUN', 960, 1050)
    add('evening', 'EVENING WORK', 1080, 1350, 'Uber Eats or reselling.')
  }
  add('nightcheck', 'NIGHT CHECK', 1350, 1380)
  return B
}
export function currentBlock(blocks, sec) {
  const m = sec / 60
  const i = blocks.findIndex((x) => m >= x.start && m < x.end)
  const nx = blocks.find((x) => x.start > m)
  if (i >= 0) return { ...blocks[i], left: blocks[i].end * 60 - sec, next: blocks.slice(i + 1).find((x) => x.start >= blocks[i].end) || null }
  return { id: 'gap', label: 'OPEN', sub: nx ? '' : 'Done for today.', start: m, end: nx ? nx.start : 1440, left: (nx ? nx.start * 60 : 86400) - sec, next: nx || null }
}

// ---------- reminders (in-app now; the push server mirrors them) ----------
export const DEFAULT_NOTIF = { pray10: true, prep: true, stop: true, night: true, shift: true, sun: true }
export function remindersFor(state, k, pd) {
  const n = state.settings.notif || DEFAULT_NOTIF, d = getDay(state, k), L = [], trade = isTradingDay(k), shift = isShiftDay(state, k)
  if (n.pray10 && pd) for (const p of PRAYERS) if (pd[PNAME[p]]) L.push({ id: 'pray_' + p, at: toMin(pd[PNAME[p]]) - 10, title: `${PNAME[p]} in 10 minutes` })
  if (n.prep && trade) L.push({ id: 'prep', at: 835, title: 'Prep in 5. Checklist first.' })
  if (n.stop && trade) L.push({ id: 'stop', at: 930, title: 'Hard stop. Journal.' })
  if (n.night && !shift && !(d.night && d.night.saved)) L.push({ id: 'night', at: 1350, title: 'Night check' })
  if (n.shift && shift) L.push({ id: 'shift', at: 1360, title: 'Shift in 20' })
  if (n.sun && dow(k) === 0) L.push({ id: 'sun', at: 1080, title: 'Weekly review. Copy summary to Claude.' })
  return L
}

// ---------- weekly numbers ----------
const norm = (m) => (m < 720 ? m + 1440 : m) // 01:30 sorts after 23:00
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const inDates = (dates, x) => dates.includes(x.date)
export function weekStats(state, w) {
  const dates = weekDates(state.startDate, w), n = dates.length, ds = dates.map((k) => getDay(state, k))
  const nights = dates.filter((k) => getDay(state, k).night?.saved)
  const nonShift = nights.filter((k) => !isShiftDay(state, k))
  const trades = ds.flatMap((d) => d.trades)
  const runs = arr(state, 'runs').filter((x) => inDates(dates, x))
  const weights = [...arr(state, 'weights')].sort((a, b) => a.date.localeCompare(b.date))
  const last = [...weights].reverse().find((x) => x.date <= dates.at(-1)), prev = [...weights].reverse().find((x) => x.date < dates[0])
  let habitsDone = 0, habitsExpected = 0
  for (const [id, from] of [['dua', 0], ['quran', 1], ['tahajjud', 2]]) if (w >= from) { habitsExpected += n; habitsDone += ds.filter((d) => d.ticks[id]).length }
  return {
    n, prayersOn: ds.reduce((a, d) => a + PRAYERS.filter((p) => d.prayers[p] === 'on').length, 0),
    habitsDone, habitsExpected,
    gym: arr(state, 'gym').filter((x) => inDates(dates, x)).length, runs: runs.length, runKm: avg(runs.map((r) => Number(r.km))),
    weightNow: last ? last.kg : null, weightDelta: last && prev ? last.kg - prev.kg : null,
    trainMin: dates.reduce((a, k) => a + trainMin(state, k), 0), weekdays: dates.filter((k) => dow(k) >= 1 && dow(k) <= 5).length,
    ruleBreaks: trades.filter((t) => t.followed === false).length,
    income: arr(state, 'income').filter((x) => inDates(dates, x)).reduce((a, x) => a + Number(x.amount), 0),
    darijaDays: ds.filter((d) => (d.darijaMin || 0) >= DARIJA_MIN).length, words: arr(state, 'words').filter((x) => inDates(dates, x)).length,
    rating: avg(nights.map((k) => Number(getDay(state, k).night.rate)).filter((x) => x > 0)),
    tiktokAvg: avg(nights.map((k) => getDay(state, k).night).filter((x) => x.tiktok !== '' && x.tiktok != null).map((x) => Number(x.tiktok))),
    lightsAvg: avg(nonShift.map((k) => getDay(state, k).night).filter((x) => x.lights).map((x) => norm(toMin(x.lights)))),
  }
}
export function weekRows(state, w) {
  const s = weekStats(state, w), T = WEEKS[w], n = s.n, rows = []
  const row = (label, now, target, ok) => rows.push({ label, now, target, ok })
  row('TikTok per day', s.tiktokAvg == null ? '-' : fmtMin(s.tiktokAvg), `max ${fmtMin(T.tiktok)}`, s.tiktokAvg == null ? null : s.tiktokAvg <= T.tiktok)
  row('Lights-out (non-shift)', s.lightsAvg == null ? '-' : hm(s.lightsAvg), `by ${T.lights}`, s.lightsAvg == null ? null : s.lightsAvg <= norm(toMin(T.lights)))
  row('Run distance (avg)', s.runKm == null ? '-' : `${s.runKm.toFixed(1)} km`, `~${T.run} km`, s.runKm == null ? null : s.runKm >= T.run - 0.25)
  row('Prayers on time', `${s.prayersOn}/${n * 5}`, String(n * 5), null) // neutral colour on purpose
  row('Iman habits', `${s.habitsDone}/${s.habitsExpected}`, String(s.habitsExpected), s.habitsExpected ? s.habitsDone >= s.habitsExpected : null)
  const gt = Math.round((n * 6) / 7), rt = Math.round((n * 3) / 7)
  row('Gym sessions', String(s.gym), String(gt), s.gym >= gt)
  row('Runs', String(s.runs), String(rt), s.runs >= rt)
  row('Weight', s.weightNow == null ? '-' : `${s.weightNow} kg`, '69 to 70 kg', null)
  row('Weight change', s.weightDelta == null ? '-' : `${s.weightDelta > 0 ? '+' : ''}${s.weightDelta.toFixed(1)} kg`, 'about -1 kg', s.weightDelta == null ? null : s.weightDelta <= -0.5)
  const th = 3 * s.weekdays
  row('Training hours', `${(s.trainMin / 60).toFixed(1)}h`, `${th}h+`, s.trainMin >= th * 60)
  row('Trading rule breaks', String(s.ruleBreaks), '0', s.ruleBreaks === 0)
  row('Income', `£${s.income.toFixed(0)}`, '-', null)
  row('Darija days', `${s.darijaDays}/${n}`, String(n), s.darijaDays >= n)
  row('New Darija words', String(s.words), '-', null)
  row('Average day rating', s.rating == null ? '-' : `${s.rating.toFixed(1)}/10`, '-', null)
  return rows
}
export function summaryText(state, w) {
  const dates = weekDates(state.startDate, w), T = WEEKS[w]
  const L = [`LOCK IN - Week ${w + 1} (${prettyDate(dates[0])} to ${prettyDate(dates.at(-1))})`, `Targets: TikTok max ${fmtMin(T.tiktok)}/day, lights-out by ${T.lights}, runs ~${T.run} km`, '']
  for (const r of weekRows(state, w)) L.push(`${r.ok === true ? '[ok]' : r.ok === false ? '[miss]' : '[-]'} ${r.label}: ${r.now} (target ${r.target})`)
  L.push('', 'Day by day (done %, type, rating):')
  for (const k of dates) { const d = getDay(state, k); L.push(`${prettyDate(k)}: ${Math.round(dayPct(state, k) * 100)}%, ${dayTypeLabel(state, k)}${d.night?.saved ? `, rated ${d.night.rate}/10, lights-out ${d.night.lights}, TikTok ${d.night.tiktok}m` : ''}`) }
  const wins = dates.map((k) => [k, getDay(state, k).night?.win]).filter((x) => x[1])
  if (wins.length) L.push('', 'Wins:', ...wins.map(([k, t]) => `- ${prettyDate(k)}: ${t}`))
  const tr = dates.flatMap((k) => getDay(state, k).trades.map((t) => ({ k, ...t })))
  if (tr.length) L.push('', 'Trades:', ...tr.map((t) => `- ${prettyDate(t.k)} ${t.time} ${t.dir} ${t.outcome}${t.usd !== '' && t.usd != null ? ` $${t.usd}` : ''}${t.r !== '' && t.r != null ? ` ${t.r}R` : ''}${t.followed === false ? ' RULE BROKEN' : ''}${t.sim ? ' (sim)' : ''}`))
  if ((state.counters || []).length) L.push('', 'Counters:', ...state.counters.map((c) => `- ${c.name}: ${counterDays(c, Date.now())} days, best ${Math.floor(counterBest(c, Date.now()))}, relapses ${(c.history || []).length}`))
  L.push('', '(Diary is private and not included.)')
  return L.join('\n')
}

// ---------- addiction counters: a streak since a start time; a relapse resets it and is kept in the history ----------
export const counterMs = (c, nowMs) => Math.max(0, nowMs - c.since)
export const counterDays = (c, nowMs) => Math.floor(counterMs(c, nowMs) / 864e5)
export const counterBest = (c, nowMs) => Math.max(counterMs(c, nowMs), ...(c.history || []).map((h) => h.end - h.start)) / 864e5
export function counterRelapse(c, nowMs, note = '') { c.history = [...(c.history || []), { start: c.since, end: nowMs, note }]; c.since = nowMs }
