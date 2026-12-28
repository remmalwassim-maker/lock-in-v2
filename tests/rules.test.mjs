import test from 'node:test'
import assert from 'node:assert/strict'
import * as L from '../js/logic.js'
import * as C from '../js/crypto.js'

const CHECK = [{ id: 'a', text: 'News' }, { id: 'b', text: 'Bias' }]
const mk = (days = {}, settings = {}) => ({
  startDate: '2026-12-28',
  settings: { planner: L.defaultPlanner(), nightShift: false, exams: L.DEFAULT_EXAMS, checklist: CHECK, sources: [], notif: L.DEFAULT_NOTIF, ...settings },
  days, gym: [], runs: [], weights: [], sessions: [], income: [], words: [],
})
const trade = (o = {}) => ({ time: '14:40', dir: 'long', outcome: 'win', followed: true, ...o })
const ids = (s, k) => L.itemsFor(s, k).map((i) => i.id)
// 2026-12-28 Mon, 29 Tue, 30 Wed, 31 Thu, 2027-01-01 Fri, 02 Sat, 03 Sun

test('reset runs Mon 28 Dec 2026 to Tue 26 Jan 2027 (30 days)', () => {
  assert.equal(L.dow('2026-12-28'), 1)
  assert.equal(L.addDays('2026-12-28', 29), '2027-01-26')
  assert.equal(L.inPlan('2026-12-28', '2027-01-26'), true)
  assert.equal(L.inPlan('2026-12-28', '2027-01-27'), false)
})

test('Iman habits phase in: dua w1, +Quran w2, +tahajjud w3', () => {
  const s = mk()
  assert.ok(ids(s, '2026-12-29').includes('dua') && !ids(s, '2026-12-29').includes('quran'))
  assert.ok(ids(s, '2027-01-05').includes('quran') && !ids(s, '2027-01-05').includes('tahajjud'))
  assert.ok(ids(s, '2027-01-12').includes('tahajjud'))
})

test('prayers have no missed option: logged on/late counts as done', () => {
  const s = mk({ '2026-12-29': { prayers: { fajr: 'late', dhuhr: 'on' } } })
  assert.equal(L.itemDone(s, '2026-12-29', 'p_fajr'), true)
  assert.equal(L.itemDone(s, '2026-12-29', 'p_asr'), false)
})

test('items by weekday: weigh-in Mon, review Fri, no live Fri, no gym Sun, run only on run days', () => {
  const s = mk()
  assert.ok(ids(s, '2026-12-28').includes('weight') && !ids(s, '2026-12-29').includes('weight'))
  assert.ok(ids(s, '2027-01-01').includes('review') && !ids(s, '2027-01-01').includes('live'))
  assert.ok(!ids(s, '2027-01-03').includes('gym'))
  assert.ok(ids(s, '2026-12-29').includes('run') && !ids(s, '2026-12-28').includes('run')) // Tue run day, Mon not
  s.settings.planner[2].football = true
  assert.ok(!ids(s, '2026-12-29').includes('run')) // never on football days
})

test('gym split: chest/back/arms+shoulders twice a week, abs every other session', () => {
  const names = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].map((k) => L.gymPlan(k))
  assert.deepEqual(names.map((x) => x.split), ['Chest', 'Back', 'Arms & shoulders', 'Chest', 'Back', 'Arms & shoulders'])
  assert.deepEqual(names.map((x) => x.abs), [true, false, true, false, true, false])
  assert.equal(L.gymPlan('2027-01-03'), null)
})

test('revision days are auto-created 2 days before each exam (13, 20, 25, 28 Jan)', () => {
  const s = mk(), rev = ['2027-01-11', '2027-01-12', '2027-01-18', '2027-01-19', '2027-01-23', '2027-01-24', '2027-01-26', '2027-01-27']
  for (const k of rev) assert.equal(L.dayCfg(s, k).revision, true, k)
  assert.equal(L.dayCfg(s, '2027-01-13').revision, false)
  assert.equal(L.blocksFor(s, '2027-01-12').find((b) => b.id === 'train').label, 'REVISION')
  assert.equal(L.blocksFor(s, '2027-01-14').find((b) => b.id === 'train').label, 'TRAINING')
  assert.ok(L.blocksFor(s, '2027-01-12').some((b) => b.id === 'session')) // live session stays
})

test('day-type switching: uni vs free vs night shift (off by default)', () => {
  const s = mk()
  assert.equal(L.dayCfg(s, '2026-12-28').type, 'uni')
  assert.ok(L.blocksFor(s, '2026-12-28').some((b) => b.id === 'free' && b.start === 1230 && b.end === 1350)) // free time 20:30-22:30
  assert.equal(L.dayCfg(s, '2027-01-02').type, 'free')
  const free = L.blocksFor(s, '2026-12-30'); s.settings.planner[3].type = 'free'
  const f2 = L.blocksFor(s, '2026-12-30') // Wed switched to free: 09:00-12:00 training
  assert.deepEqual([f2[0].id, f2[0].start, f2[0].end], ['train', 540, 720])
  assert.ok(!free.some((b) => b.id === 'uni')) // no uni timer: you know when uni is
  s.settings.planner[3].type = 'night'
  assert.equal(L.dayCfg(s, '2026-12-30').type, 'uni') // night shift disabled: falls back
  s.settings.nightShift = true
  const n = L.blocksFor(s, '2026-12-30'), by = (id) => n.find((b) => b.id === id)
  assert.equal(L.dayCfg(s, '2026-12-30').type, 'night')
  assert.deepEqual([by('sleep').start, by('sleep').end], [450, 810]) // 07:30-13:30
  assert.deepEqual([by('prep').start, by('session').start, by('gymrun').start], [840, 870, 960])
  assert.deepEqual([by('nap').start, by('nap').end, by('leave').start], [1230, 1350, 1370]) // nap 20:30-22:30, leave 22:50
})

test('Uber Eats tonight adds 18:00-23:00 and removes free time', () => {
  const s = mk({ '2026-12-29': { uber: true } })
  const b = L.blocksFor(s, '2026-12-29')
  assert.ok(b.some((x) => x.id === 'uber' && x.start === 1080 && x.end === 1380))
  assert.ok(!b.some((x) => x.id === 'free'))
})

test('Friday has a trade review instead of a live session', () => {
  const b = L.blocksFor(mk(), '2027-01-01')
  assert.ok(b.some((x) => x.id === 'review') && !b.some((x) => x.id === 'session'))
})

test('Minimum Day triggers when yesterday is under 50% done; "full day" overrides', () => {
  let s = mk({ '2026-12-28': { prayers: { fajr: 'on' } } })
  assert.equal(L.minModeActive(s, '2026-12-29'), true)
  s.days['2026-12-29'] = { fullDay: true }
  assert.equal(L.minModeActive(s, '2026-12-29'), false)
  assert.equal(L.minModeActive(s, '2026-12-28'), false) // day 1 has no yesterday
  const all = { prayers: { fajr: 'on', dhuhr: 'on', asr: 'on', maghrib: 'on', isha: 'on' }, ticks: { dua: true, clean: true, nosnack: true, phone: true, gym: true }, diary: 'x' }
  s = mk({ '2026-12-28': all }); s.gym.push({ date: '2026-12-28' })
  assert.ok(L.dayPct(s, '2026-12-28') >= 0.5)
  assert.equal(L.minModeActive(s, '2026-12-29'), false)
})

test('Minimum Day = prayers + one diary line + phone across the room keeps the day', () => {
  const kept = { prayers: { fajr: 'on', dhuhr: 'on', asr: 'late', maghrib: 'on', isha: 'on' }, diary: 'rough day', ticks: { phone: true } }
  const s = mk({ '2026-12-28': {}, '2026-12-29': kept })
  assert.equal(L.minModeActive(s, '2026-12-29'), true)
  assert.equal(L.minDone(s, '2026-12-29'), true)
  assert.equal(L.dayKept(s, '2026-12-29'), true)
  assert.equal(L.minModeActive(s, '2026-12-30'), false)
  s.days['2026-12-29'].diary = ''
  assert.equal(L.dayKept(s, '2026-12-29'), false)
})

test('3 days off track is detected', () => {
  const s = mk({ '2026-12-28': {}, '2026-12-29': {}, '2026-12-30': {} })
  assert.equal(L.threeInRow(s, '2026-12-31'), true)
  s.days['2026-12-30'] = { prayers: { fajr: 'on', dhuhr: 'on', asr: 'on', maghrib: 'on', isha: 'on' }, ticks: { dua: true, clean: true, nosnack: true, phone: true }, diary: 'x' }
  assert.equal(L.threeInRow(s, '2026-12-31'), false)
})

test('checklist gate: Log trade locked until every prep item is ticked', () => {
  let s = mk({ '2026-12-29': { prep: { a: true } } })
  assert.equal(L.canLog(s, '2026-12-29').ok, false)
  s = mk({ '2026-12-29': { prep: { a: true, b: true } } })
  assert.equal(L.canLog(s, '2026-12-29').ok, true)
})

test('max 2 trades, and one loss = done for the day', () => {
  const prep = { a: true, b: true }
  let s = mk({ '2026-12-29': { prep, trades: [trade(), trade()] } })
  assert.equal(L.canLog(s, '2026-12-29').msg, 'Done for today')
  s = mk({ '2026-12-29': { prep, trades: [trade({ outcome: 'loss' })] } })
  assert.equal(L.canLog(s, '2026-12-29').msg, 'Done. Close the platform.')
})

test('no live session on Fridays or weekends', () => {
  const s = mk()
  assert.equal(L.tradingState(s, '2027-01-01').open, false)
  assert.equal(L.tradingState(s, '2027-01-02').open, false)
})

test('red-folder day: trading allowed, but no entries from 10 min before to 15 min after release', () => {
  const s = mk({ '2026-12-30': { prep: { a: true, b: true }, redFolder: { on: true, time: '14:30' } } })
  assert.equal(L.tradingState(s, '2026-12-30').open, true)
  const w = L.newsWindow(s, '2026-12-30')
  assert.deepEqual([w.from, w.to], [860, 885]) // 14:20 to 14:45
  assert.equal(L.canLog(s, '2026-12-30', 859).ok, true)
  assert.equal(L.canLog(s, '2026-12-30', 860).ok, false)
  assert.equal(L.canLog(s, '2026-12-30', 884).ok, false)
  assert.equal(L.canLog(s, '2026-12-30', 885).ok, true)
})

test('SIM ONLY: rule break flags next trading day; Thursday break shows Friday heads-up, applies Monday', () => {
  let s = mk({ '2026-12-29': { trades: [trade({ followed: false })] } })
  assert.equal(L.simInfo(s, '2026-12-29').sim, false)
  assert.equal(L.simInfo(s, '2026-12-30').sim, true)
  s = mk({ '2026-12-31': { trades: [trade({ followed: false })] } })
  assert.equal(L.simInfo(s, '2027-01-01').sim, false)
  assert.ok(L.simInfo(s, '2027-01-01').banner)
  assert.equal(L.simInfo(s, '2027-01-04').sim, true)
  assert.equal(L.simInfo(s, '2027-01-05').sim, false)
})

test('week rollover: Mon-start 7-day blocks, week 4 is 9 days ending 26 Jan', () => {
  assert.equal(L.weekOf('2026-12-28', '2027-01-03'), 0)
  assert.equal(L.weekOf('2026-12-28', '2027-01-04'), 1)
  assert.equal(L.weekOf('2026-12-28', '2027-01-18'), 3)
  assert.equal(L.weekDates('2026-12-28', 3).length, 9)
  assert.equal(L.weekDates('2026-12-28', 3).at(-1), '2027-01-26')
})

test('timer survives a phone lock: elapsed comes from timestamps', () => {
  assert.equal(L.timerElapsed({ running: true, startedAt: 1000, acc: 5000 }, 1000 + 600000), 605000)
  assert.equal(L.timerElapsed({ running: false, acc: 5000 }, 9e9), 5000)
})

test('current block, gap and countdown', () => {
  const b = L.blocksFor(mk(), '2026-12-29')
  const c = L.currentBlock(b, 14 * 3600 + 35 * 60)
  assert.equal(c.id, 'session'); assert.equal(c.left, 55 * 60); assert.equal(c.next.id, 'journal')
  const g = L.currentBlock(b, 13 * 3600 + 30 * 60) // after uni, before prep
  assert.equal(g.id, 'gap'); assert.equal(g.next.id, 'prep')
})

test('reminders: prayers -10 min, prep/stop on trading days, night vs shift, Sunday review', () => {
  const pd = { Fajr: '06:20', Dhuhr: '12:05', Asr: '14:05', Maghrib: '16:05', Isha: '17:45' }
  const s = mk()
  const r = L.remindersFor(s, '2026-12-29', pd)
  assert.equal(r.find((x) => x.id === 'pray_fajr').at, 6 * 60 + 10)
  assert.ok(r.some((x) => x.id === 'prep' && x.at === 835) && r.some((x) => x.id === 'stop' && x.at === 930))
  assert.ok(r.some((x) => x.id === 'night' && x.at === 1350) && !r.some((x) => x.id === 'shift'))
  assert.ok(!L.remindersFor(s, '2027-01-01', pd).some((x) => x.id === 'prep')) // Friday
  s.settings.nightShift = true; s.settings.planner[2].type = 'night'
  const n = L.remindersFor(s, '2026-12-29', pd)
  assert.ok(n.some((x) => x.id === 'shift' && x.at === 1360) && !n.some((x) => x.id === 'night')) // 22:40 Shift in 20
  assert.ok(L.remindersFor(s, '2027-01-03', pd).some((x) => x.id === 'sun' && x.at === 1080))
})

test('week table: prayers are neutral (never coloured), targets scale in week 4', () => {
  const s = mk({ '2026-12-28': { prayers: { fajr: 'late' } } })
  assert.equal(L.weekRows(s, 0).find((r) => r.label === 'Prayers on time').ok, null)
  assert.equal(L.weekRows(s, 0).find((r) => r.label === 'Gym sessions').target, '6')
  assert.equal(L.weekRows(s, 3).find((r) => r.label === 'Gym sessions').target, '8') // 9 days
  assert.equal(L.WEEKS[0].lights, '01:30'); assert.equal(L.WEEKS[3].lights, '00:00')
})

test('week stats: income, weight change, run distance, lights-out past midnight', () => {
  const s = mk({ '2026-12-28': { night: { saved: true, lights: '01:00', tiktok: 60, rate: 8 } }, '2026-12-29': { night: { saved: true, lights: '02:00', tiktok: 120, rate: 6 } } })
  s.income.push({ date: '2026-12-29', amount: 40, source: 'Uber Eats' }, { date: '2026-12-30', amount: 25.5, source: 'Stewarding' })
  s.weights.push({ date: '2026-12-28', kg: 77 }, { date: '2027-01-04', kg: 76 })
  s.runs.push({ date: '2026-12-29', km: 3, min: 28 }, { date: '2026-12-31', km: 4, min: 36 })
  const st = L.weekStats(s, 0)
  assert.equal(st.income, 65.5); assert.equal(L.hm(st.lightsAvg), '01:30'); assert.equal(st.tiktokAvg, 90); assert.equal(st.runKm, 3.5); assert.equal(st.rating, 7)
  assert.equal(L.weekStats(s, 1).weightDelta, -1)
})

test('Darija streak counts consecutive 15-minute days', () => {
  const s = mk({ '2026-12-28': { darijaMin: 15 }, '2026-12-29': { darijaMin: 20 }, '2026-12-30': { darijaMin: 5 } })
  assert.equal(L.darijaStreak(s, '2026-12-29'), 2)
  assert.equal(L.darijaStreak(s, '2026-12-30'), 2) // today not yet done: streak holds from yesterday
  assert.equal(L.darijaStreak(s, '2026-12-31'), 0)
})

test('summary does not include the private diary', () => {
  const s = mk({ '2026-12-28': { diary: 'SECRET THOUGHTS', night: { saved: true, lights: '01:00', tiktok: 30, rate: 7, win: 'ok' } } })
  assert.ok(!L.summaryText(s, 0).includes('SECRET'))
})

test('PIN encryption round-trip: right PIN decrypts, wrong PIN and tampering fail, plaintext not stored', async () => {
  const data = { diary: 'private words', days: { a: 1 } }, salt = C.newSalt(), iter = 1000
  const key = await C.deriveKey('123456', salt, iter)
  const vault = await C.sealVault(key, salt, iter, data)
  assert.ok(!JSON.stringify(vault).includes('private'))
  assert.deepEqual((await C.openVault('123456', vault)).data, data)
  await assert.rejects(() => C.openVault('654321', vault))
  const bad = { ...vault, ct: vault.ct.slice(0, -4) + (vault.ct.endsWith('AAAA') ? 'BBBB' : 'AAAA') }
  await assert.rejects(() => C.openVault('123456', bad))
  const v2 = await C.sealVault(key, salt, iter, data)
  assert.notEqual(v2.iv, vault.iv) // fresh IV every save
})

test('counter: counts days, relapse resets and keeps history and best streak', () => {
  const D = 864e5, c = { id: 'x', name: 'Clean', since: 0, history: [] }
  assert.equal(L.counterDays(c, 10.5 * D), 10)
  L.counterRelapse(c, 10 * D, 'slip')
  assert.equal(L.counterDays(c, 10.5 * D), 0)
  assert.equal(c.history.length, 1)
  assert.equal(Math.round(L.counterBest(c, 13 * D)), 10) // best past streak beats the current 3 days
  assert.equal(L.counterDays(c, 25 * D), 15)
})

test('uni days have no uni timer block', () => {
  assert.ok(!L.blocksFor(mk(), '2026-12-29').some((b) => b.id === 'uni'))
})

test('Uber Eats flag is ignored on night shift days', () => {
  const s = mk({ '2026-12-29': { uber: true } }, { nightShift: true }); s.settings.planner[2].type = 'night'
  assert.equal(L.dayCfg(s, '2026-12-29').uber, false)
  assert.ok(!L.dayTypeLabel(s, '2026-12-29').includes('Uber'))
})
