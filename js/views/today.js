import * as L from '../logic.js'
import { S } from '../store.js'
import { esc, clock } from '../ui.js'
import { nowMs } from '../clock.js'
import { banners } from './now.js'

export const TRAIN_CATS = ['Replay reps', 'Review', 'Study']
// the day a night check belongs to: before 04:00 it still counts for yesterday (if that one isn't done)
export const nightKey = (c) => (c.sec < 4 * 3600 && L.inPlan(S.startDate, L.addDays(c.k, -1)) && !L.itemDone(S, L.addDays(c.k, -1), 'night') ? L.addDays(c.k, -1) : c.k)

const row = (done, title, sub, attrs) => `<div class="nn sm ${done ? 'done' : ''}" ${attrs}><span class="box">${done ? 'OK' : ''}</span><div class="grow"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`
const sect = (name, st, inner) => `<div class="row2 top"><div class="eyebrow">${name}</div><div class="mut sm">${st.done}/${st.total}</div></div>${inner}`
export const timerMs = (t) => L.timerElapsed(t, nowMs())

function prayerRow(k, p) {
  const v = L.getDay(S, k).prayers[p]
  return `<div class="pray"><b>${L.PNAME[p]}</b><div class="seg">${[['on', 'On time'], ['late', 'Late only']].map(([val, lab]) => `<button class="${v === val ? 'sel ' + val : ''}" data-act="prayer" data-p="${p}" data-v="${val}">${lab}</button>`).join('')}</div></div>`
}
function itemRow(c, it) {
  const { k } = c, d = L.getDay(S, k), done = L.itemDone(S, k, it.id), idn = it.id
  if (idn.startsWith('p_')) return prayerRow(k, idn.slice(2))
  if (idn === 'gym') return row(done, 'Gym', done ? 'Done. Tap to edit' : it.sub + '. Tap to log', 'data-act="gym"')
  if (idn === 'run') return row(done, 'Run', done ? 'Done. Tap to edit' : it.sub, 'data-act="run"')
  if (idn === 'weight') return row(done, 'Weigh in', done ? `${S.weights.find((x) => x.date === k)?.kg} kg` : 'Mondays. Goal 69 to 70 kg', 'data-act="weight"')
  if (idn === 'night') { const nk = nightKey(c), n = L.getDay(S, nk).night; return row(L.itemDone(S, nk, 'night'), 'Night check', n?.saved ? `Rated ${n.rate}/10. Tap to edit` : 'Lights-out, TikTok, rating, win, focus', 'data-act="night"') }
  if (idn === 'money' || idn === 'darija' || idn === 'diary' || idn === 'train' || idn === 'live') return '' // these live in their own cards
  const sub = idn === 'phone' ? `Lights-out by ${L.WEEKS[c.w].lights}` : it.sub
  return row(done, it.label, sub, `data-act="tick" data-id="${idn}"`)
}

function trainCard(c) {
  const { k } = c, t = S.timer, goal = L.TRAIN_DAY_MIN * 60000, shown = L.trainMin(S, k) * 60000 + (t.running || t.acc ? timerMs(t) : 0)
  const rev = L.dayCfg(S, k).revision
  return `<div class="card timer"><div class="row2"><div class="eyebrow">${rev ? 'REVISION' : 'TRAINING'} TIMER</div><div class="mut sm">${L.fmtMin(L.trainMin(S, k))} / 3h today</div></div>
    <div class="big amber" data-elapsed="train">${clock(timerMs(t) / 1000)}</div>
    <div class="chips">${TRAIN_CATS.map((x) => `<button class="chip ${t.cat === x ? 'sel' : ''}" data-act="cat" data-v="${x}">${rev && x === 'Review' ? 'Revision' : x}</button>`).join('')}</div>
    <div class="btns">${t.running ? `<button class="btn big-btn" data-act="timerPause">Pause</button>` : `<button class="btn big-btn amberbg" data-act="timerStart">${t.acc ? 'Resume' : 'Start'}</button>`}<button class="btn big-btn" data-act="timerStop" ${t.acc || t.running ? '' : 'disabled'}>Stop and save</button></div>
    <div class="bar"><i style="width:${Math.min(100, (shown / goal) * 100).toFixed(0)}%"></i></div>
    <div class="mut sm pad">Live session does not count. Week: ${(L.weekDates(S.startDate, c.w).reduce((a, x) => a + L.trainMin(S, x), 0) / 60).toFixed(1)}h of 15h</div></div>`
}

function liveCard(c) {
  const { k, sec } = c, d = L.getDay(S, k), ts = L.tradingState(S, k), sim = L.simInfo(S, k), nw = L.newsWindow(S, k)
  if (L.dow(k) === 5) return `<div class="card"><div class="eyebrow">LIVE SESSION</div><div class="h2 pad">${ts.msg}</div></div>`
  if (!L.isTradingDay(k)) return `<div class="card"><div class="eyebrow">LIVE SESSION</div><div class="mut pad">No live session at the weekend.</div></div>`
  const can = L.canLog(S, k, sec / 60), prep = S.settings.checklist
  return `<div class="card"><div class="row2"><div class="eyebrow">LIVE SESSION 14:30 TO 15:30</div>${sim.sim ? '<b class="red sm">SIM ONLY</b>' : ''}</div>
    ${ts.open ? `<div class="list">${prep.map((i) => row(d.prep[i.id], i.text, '', `data-act="prep" data-id="${i.id}"`)).join('')}</div>` : `<div class="stop"><b>${ts.msg}</b></div>`}
    <button class="toggle ${d.redFolder?.on ? 'on' : ''}" data-act="redFolder"><span>Red-folder news today</span><b>${d.redFolder?.on ? 'ON' : 'OFF'}</b></button>
    ${d.redFolder?.on ? `<label class="fld"><span>Release time. No entries ${nw ? `${L.hm(nw.from)} to ${L.hm(nw.to)}` : '10 min before to 15 after'}</span><input type="time" data-red="time" value="${d.redFolder.time || ''}"></label>` : ''}
    <button class="btn big-btn wide ${can.ok ? 'amberbg' : 'locked'}" data-act="logTrade">${can.ok ? 'Log trade' : esc(can.msg)}</button>
    <div class="mut sm pad">${d.trades.length}/${L.MAX_TRADES} trades. One loss = done. Break a rule = SIM ONLY next trading day.</div>
    ${d.trades.map((t) => `<div class="li"><b>${esc(t.time)}</b><span>${t.dir} ${t.outcome}${t.usd !== '' && t.usd != null ? ` $${esc(t.usd)}` : ''}${t.r ? ` ${esc(t.r)}R` : ''}${t.sim ? ' (sim)' : ''}</span>${t.followed === false ? '<em>RULE BROKEN</em>' : ''}</div>`).join('')}</div>`
}

function moneyCard(c) {
  const { k } = c, d = L.getDay(S, k), inc = S.income.filter((x) => x.date === k)
  return `<div class="card"><div class="eyebrow">INCOME TODAY</div>
    ${inc.map((x) => `<div class="li"><b>£${+Number(x.amount).toFixed(2)}</b><span>${esc(x.source)}</span></div>`).join('')}
    <form data-form="income" class="inl"><input name="amount" inputmode="decimal" placeholder="£" required style="max-width:96px"><select name="source">${S.settings.sources.map((s) => `<option>${esc(s)}</option>`).join('')}</select><button class="btn sm amberbg">Add</button></form>
    <label class="fld"><span>Spend today (optional)</span><input type="number" inputmode="decimal" min="0" step="0.01" data-spend value="${d.spend || ''}" placeholder="£0"></label>
    ${L.itemDone(S, k, 'money') ? '' : '<button class="btn ghost wide" data-act="moneyNone">Nothing today</button>'}</div>`
}

function darijaCard(c) {
  const { k } = c, d = L.getDay(S, k), t = S.dtimer, streak = L.darijaStreak(S, k), words = S.words.filter((x) => x.date === k)
  const min = d.darijaMin || 0
  return `<div class="card"><div class="row2"><div class="eyebrow">DARIJA 15 MIN</div><div class="mut sm">${streak} day streak</div></div>
    <div class="big center ${min >= L.DARIJA_MIN ? 'green' : 'amber'}" data-elapsed="darija">${clock(timerMs(t) / 1000)}</div>
    <div class="mut sm center pad">${min} min logged today</div>
    <div class="btns">${t.running ? `<button class="btn big-btn" data-act="dtPause">Pause</button>` : `<button class="btn big-btn amberbg" data-act="dtStart">${t.acc ? 'Resume' : 'Start'}</button>`}<button class="btn big-btn" data-act="dtStop" ${t.acc || t.running ? '' : 'disabled'}>Stop and save</button></div>
    <button class="btn ghost wide" data-act="dtAdd">+5 min done offline</button>
    <form data-form="word" class="two" style="margin-top:12px"><input name="text" placeholder="New word or phrase" required autocomplete="off"><input name="meaning" placeholder="Meaning" autocomplete="off"><button class="btn wide amberbg" style="grid-column:1/3;margin-top:0">Save to My Darija</button></form>
    ${words.map((w) => `<div class="li"><b>${esc(w.text)}</b><span>${esc(w.meaning || '')}</span></div>`).join('')}</div>`
}

function counterCard() {
  const t = nowMs()
  return `<div class="card"><div class="row2"><div class="eyebrow">COUNTERS</div><button class="btn sm" data-act="ctrAdd">Add counter</button></div>
    ${S.counters.map((c) => `<div class="li" style="align-items:center"><b style="min-width:0;flex:1">${esc(c.name)}</b><span style="flex:none"><b class="amber">${L.counterDays(c, t)}</b> days</span><button class="btn sm" data-act="ctrRelapse" data-id="${c.id}">Relapsed</button><button class="btn sm ghost" data-act="ctrEdit" data-id="${c.id}">Edit</button></div>`).join('') || '<p class="mut sm pad">Count the days since you quit something. A relapse resets it and is kept in the history.</p>'}</div>`
}

function diaryCard(c) {
  const d = L.getDay(S, c.k)
  return `<div class="card ${String(d.diary || '').trim() ? 'filled' : ''}"><div class="row2"><div class="eyebrow">PRIVATE DIARY</div><div class="mut sm">Encrypted</div></div>
    <textarea data-diary rows="4" placeholder="Write freely. Only you can read this." style="margin-top:8px">${esc(d.diary || '')}</textarea></div>`
}

export function renderToday(c) {
  const { k, w } = c, idx = L.dayIndex(S.startDate, k), cfg = L.dayCfg(S, k), min = L.minModeActive(S, k), d = L.getDay(S, k)
  let h = banners(c)
  h += `<div class="row2"><div><div class="eyebrow">${L.prettyDate(k)}${idx >= 0 && idx < L.PLAN_DAYS ? ` . DAY ${idx + 1} / ${L.PLAN_DAYS}` : ''}</div><div class="h2">${L.dayTypeLabel(S, k)}</div></div>
    ${cfg.type !== 'night' ? `<button class="chip ${cfg.uber ? 'sel' : ''}" data-act="uber">Uber Eats tonight</button>` : ''}</div>`
  if (min) {
    h += `<h1 class="blk">MINIMUM DAY</h1><p class="mut">Three things keep the day.</p>
    <div class="eyebrow top">1 . PRAYERS</div><div class="list">${L.PRAYERS.map((p) => prayerRow(k, p)).join('')}</div>
    <div class="eyebrow top">2 . ONE LINE IN THE DIARY</div>${diaryCard(c)}
    <div class="eyebrow top">3 . PHONE ACROSS THE ROOM</div>${row(d.ticks.phone, 'Phone across the room', '', 'data-act="tick" data-id="phone"')}
    ${L.minDone(S, k) ? `<div class="banner ok" style="margin-top:12px"><b>DAY KEPT</b><span>Minimum done. Normal routine tomorrow.</span></div>` : ''}
    <button class="btn ghost wide" data-act="fullDay">I'm good, switch back to the full day</button>`
    return h
  }
  const items = L.itemsFor(S, k), st = L.areaStats(S, k), by = (a) => items.filter((i) => i.area === a)
  const rows = (a) => `<div class="list">${by(a).map((it) => itemRow(c, it)).join('')}</div>`
  h += sect('IMAN', st.iman, rows('iman') + `<div class="list">${row(d.ticks.masjid, 'Masjid', 'Bonus', 'data-act="tick" data-id="masjid"')}</div>`)
  h += sect('BODY', st.body, rows('body'))
  h += sect('TRADING', st.trading, `${by('trading').some((i) => i.id === 'train') ? trainCard(c) : ''}${liveCard(c)}${by('trading').some((i) => i.id === 'review') ? `<div class="list">${row(d.ticks.review, 'Weekly trade review', 'No live session on Fridays', 'data-act="tick" data-id="review"')}</div>` : ''}`)
  h += sect('MONEY', st.money, moneyCard(c))
  h += sect('MIND', st.mind, `${darijaCard(c)}${counterCard()}${rows('mind')}${diaryCard(c)}`)
  return h
}
