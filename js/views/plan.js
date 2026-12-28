// Read-only plan, one scroll.
const AREAS = [
  ['IMAN', ['5 prayers: On time or Late only. No "missed".', 'Week 1: dua after every prayer.', 'Week 2: add 5 min Quran with translation.', 'Week 3: add tahajjud before bed.', 'Masjid is a bonus tick.']],
  ['BODY', ['Gym 6 days a week: chest, back, arms and shoulders, each twice. Abs every other session.', 'Run 3 a week, 25 to 30 min easy, after the gym, never on football days. About 3 km in week 1, 5 km by week 4.', 'Clean eating. No snacks in my room.', 'Weigh in on Mondays. 76 to 77 kg now, goal 69 to 70 kg, about 1 kg a week.']],
  ['TRADING', ['3 hours of timed training a day (replay, review, study). Live session does not count. 15 hours a week.', 'Live session 14:30 to 15:30. Checklist first. Max 2 trades. One loss = done.', 'Break a rule = SIM ONLY next trading day. No trading on Fridays.', 'Red-folder day: trade, but no entries from 10 min before to 15 min after the release.']],
  ['MONEY', ['Log income each day with its source.', 'Spend is optional.']],
  ['MIND', ['Darija 15 min every day. Save new words.', 'TikTok down each week. Lights-out earlier each week.', 'Night check: rate the day, one win, tomorrow\'s one focus.', 'Private diary, encrypted.']],
]
const TYPES = [
  ['Uni day', 'Uni, prep 14:00, trade 14:30, training, gym + run, free time 20:30 to 22:30.'],
  ['Free day', 'Training 09:00 to 12:00, trade 14:30, gym + run, evening for Uber Eats or reselling.'],
  ['Night shift day', 'Off by default (Settings). Shift 23:00 to 07:00, Fajr on time, sleep 07:30 to 13:30, prep 14:00, trade 14:30, gym + run, training, nap 20:30 to 22:30, leave 22:50.'],
  ['Uber Eats evening', 'Optional on any day: adds 18:00 to 23:00 work.'],
  ['Revision day', 'Automatic 2 days before each exam (13, 20, 25, 28 Jan). Training becomes revision. Live session stays.'],
  ['Friday', 'No live session. Weekly trade review.'],
]
const BAD = ['Never miss twice.', 'Minimum day: prayers, one line in the diary, phone across the room.', 'If you do not feel it, show up for 10 minutes anyway. Only stop if it is genuinely not possible.', '3 days off track: sit down with yourself.']
const list = (a) => a.map((t) => `<div class="rule-i"><b>.</b><span>${t}</span></div>`).join('')

export function renderPlan() {
  return `<div class="row2"><div><div class="eyebrow">PLAN</div><h1 class="blk">30-day reset</h1></div><button class="btn sm" data-act="openSettings">Settings</button></div>
  <p class="mut">Mon 28 Dec 2026 to Tue 26 Jan 2027.</p>
  ${AREAS.map(([n, r]) => `<div class="eyebrow top">${n}</div><div class="list tight">${list(r)}</div>`).join('')}
  <div class="eyebrow top">DAY TYPES</div><div class="list tight">${TYPES.map(([n, t]) => `<div class="rt"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
  <div class="eyebrow top">BAD-DAY RULES</div><div class="list tight">${BAD.map((t, i) => `<div class="rule-i"><b>${i + 1}</b><span>${t}</span></div>`).join('')}</div>
  <div class="eyebrow top">GOALS</div><div class="list tight">${list(['69 to 70 kg', 'First payout by 31 Mar 2027', 'Stronger iman'])}</div>`
}
