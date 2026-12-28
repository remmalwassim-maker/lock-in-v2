import * as L from '../logic.js'
import { S } from '../store.js'
import { esc, miniRing, countdown } from '../ui.js'
import { prayerDay } from '../prayer.js'
import { dayStartMs, nowMs } from '../clock.js'

export function banners(c) {
  const { k, sec } = c, out = [], d = L.getDay(S, k)
  const sim = L.simInfo(S, k)
  if (sim.banner) out.push(`<div class="banner ${sim.sim ? 'bad' : 'warn'}"><b>${sim.sim ? 'SIM ONLY' : 'HEADS UP'}</b><span>${esc(sim.banner)}</span></div>`)
  const nw = L.newsWindow(S, k)
  if (nw) out.push(`<div class="banner warn"><b>RED FOLDER ${L.hm(nw.release)}</b><span>No entries from ${L.hm(nw.from)} to ${L.hm(nw.to)}.${L.inNews(S, k, sec / 60) ? ' News window is open now.' : ''}</span></div>`)
  if (L.isExamDay(S, k)) out.push(`<div class="banner info"><b>EXAM TODAY</b><span>Good luck. Do the basics.</span></div>`)
  if (L.minModeActive(S, k)) out.push(`<div class="banner bad"><b>NEVER MISS TWICE</b><span>Minimum Day: prayers, one line in the diary, phone across the room.</span></div>`)
  if (L.inPlan(S.startDate, k) && L.threeInRow(S, k)) out.push(`<div class="banner bad"><b>3 DAYS OFF TRACK</b><span>Sit down with yourself.</span></div>`)
  return out.join('')
}

export function counterCards(compact) {
  const t = nowMs()
  return S.counters.map((c) => `<section class="card row2"><div><div class="eyebrow">${esc(c.name).toUpperCase()}</div><div class="mut sm">Best ${Math.floor(L.counterBest(c, t))} days . ${(c.history || []).length} relapse${(c.history || []).length === 1 ? '' : 's'}</div></div><div class="num amber" data-ctr="${c.id}">${L.counterDays(c, t)}<span class="mut" style="font-size:16px"> days</span></div></section>`).join('')
}

export function renderNow(c) {
  const { k, sec, pd } = c
  const idx = L.dayIndex(S.startDate, k), base = dayStartMs(k)
  const blocks = L.blocksFor(S, k), cur = L.currentBlock(blocks, sec)
  const endMs = base + cur.end * 60000
  const sub = cur.id === 'gap' ? (cur.next ? `until ${cur.next.label.toLowerCase()} at ${L.hm(cur.next.start)}` : cur.sub) : `left. Until ${L.hm(cur.end)}`
  const nxt = cur.id === 'gap' ? null : cur.next
  const names = L.PRAYERS.map((p) => L.PNAME[p])
  let nextP = null
  if (pd) {
    const i = names.findIndex((n) => L.toMin(pd[n]) * 60 > sec)
    if (i >= 0) nextP = { n: names[i], t: pd[names[i]], ms: base + L.toMin(pd[names[i]]) * 60000 }
    else { const t = prayerDay(L.addDays(k, 1)); if (t) nextP = { n: 'Fajr', t: t.Fajr, ms: base + 86400000 + L.toMin(t.Fajr) * 60000 } }
  }
  const st = L.areaStats(S, k)
  const dayLine = idx < 0 ? `Starts in ${-idx} day${idx === -1 ? '' : 's'}` : idx >= L.PLAN_DAYS ? 'Reset complete' : `Day ${idx + 1} / ${L.PLAN_DAYS}`
  return `
  ${banners(c)}
  <div class="row2"><div><div class="eyebrow">${dayLine}</div><div class="mut sm">${L.dayTypeLabel(S, k)}</div></div><div class="mut sm">${L.prettyDate(k)}</div></div>
  <section class="hero">
    <div class="eyebrow">NOW</div>
    <h1 class="blk">${esc(cur.label)}</h1>
    <div class="big amber" data-cd="${endMs}">${countdown((endMs - nowMs()) / 1000)}</div>
    <div class="sub">${esc(sub)}</div>
    ${cur.id !== 'gap' && cur.sub ? `<div class="hint">${esc(cur.sub)}</div>` : ''}
  </section>
  ${nxt ? `<section class="card row2"><div><div class="eyebrow">NEXT</div><div class="h2">${esc(nxt.label)} <span class="mut">${L.hm(nxt.start)}</span></div></div><div class="num" data-cd="${base + nxt.start * 60000}">${countdown((base + nxt.start * 60000 - nowMs()) / 1000)}</div></section>` : ''}
  <section class="card"><div class="row2"><div class="eyebrow">NEXT PRAYER. LONDON</div>${nextP ? `<div class="mut">${nextP.n} ${nextP.t}</div>` : ''}</div>
    ${nextP ? `<div class="num amber" data-cd="${nextP.ms}">${countdown((nextP.ms - nowMs()) / 1000)}</div>` : `<div class="mut pad">No prayer times cached yet. Open the app online once.</div>`}</section>
  ${counterCards(true)}
  <section class="card"><div class="eyebrow">TODAY</div><div class="mrs">${L.AREAS.map(([a, n]) => miniRing(st[a].pct, n, st[a].total ? `${st[a].done}/${st[a].total}` : '-')).join('')}</div></section>`
}
