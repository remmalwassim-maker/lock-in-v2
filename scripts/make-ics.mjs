// Builds reminders.ics: one calendar event per reminder with an alert at event time.
// iOS PWAs can't schedule notifications while closed, but Calendar alerts always fire.
// Usage: node scripts/make-ics.mjs [startDate=2026-12-28]
import fs from 'node:fs'
import { addDays, dow, PLAN_DAYS, DEFAULT_EXAMS, revisionDates } from '../js/logic.js'

const start = process.argv[2] || '2026-12-28'
const pad = (n) => String(n).padStart(2, '0')
const stamp = (k, m) => `${k.replaceAll('-', '')}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`
const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LOCK IN v3//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:LOCK IN reminders']
const ev = (k, m, title) => out.push('BEGIN:VEVENT', `UID:lockin-${k}-${m}@lockin`, `DTSTAMP:20260101T000000Z`, `DTSTART:${stamp(k, m)}`, `DTEND:${stamp(k, m + 5)}`, `SUMMARY:${title}`, 'BEGIN:VALARM', 'TRIGGER:PT0S', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'END:VALARM', 'END:VEVENT')

// plain events (no alert) so the Calendar app shows the shape of the day
const plain = (k, m, len, title) => out.push('BEGIN:VEVENT', `UID:lockin-p-${k}-${m}@lockin`, 'DTSTAMP:20260101T000000Z', `DTSTART:${stamp(k, m)}`, `DTEND:${stamp(k, m + len)}`, `SUMMARY:${title}`, 'END:VEVENT')
const day = (k, title) => out.push('BEGIN:VEVENT', `UID:lockin-d-${k}-${title.length}@lockin`, 'DTSTAMP:20260101T000000Z', `DTSTART;VALUE=DATE:${k.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${addDays(k, 1).replaceAll('-', '')}`, `SUMMARY:${title}`, 'END:VEVENT')
const rev = revisionDates(DEFAULT_EXAMS)
const times = {}
for (const ym of new Set(Array.from({ length: PLAN_DAYS }, (_, i) => addDays(start, i).slice(0, 7)))) {
  const [y, m] = ym.split('-')
  const j = await (await fetch(`https://api.aladhan.com/v1/calendarByCity/${y}/${Number(m)}?city=London&country=United%20Kingdom&method=15`)).json()
  for (const e of j.data) { const [dd, mm, yy] = e.date.gregorian.date.split('-'); times[`${yy}-${mm}-${dd}`] = Object.fromEntries(['Fajr','Dhuhr','Asr','Maghrib','Isha'].map((n) => [n, e.timings[n].slice(0, 5)])) }
}
for (let i = 0; i < PLAN_DAYS; i++) {
  const k = addDays(start, i), d = dow(k), trade = d >= 1 && d <= 4
  for (const [n, t] of Object.entries(times[k] || {})) { const [h, mi] = t.split(':').map(Number); ev(k, h * 60 + mi - 10, `${n} in 10 minutes`) }
  if (trade) { ev(k, 835, 'Prep in 5. Checklist first.'); ev(k, 930, 'Hard stop. Journal.') }
  ev(k, 1350, 'Night check')
  if (trade) plain(k, 870, 60, 'LOCK IN: live session')
  if (d === 5) plain(k, 870, 60, 'LOCK IN: weekly trade review')
  if (rev.has(k)) day(k, 'LOCK IN: revision day')
  if (DEFAULT_EXAMS.includes(k)) day(k, 'LOCK IN: EXAM')
  if (d === 0) ev(k, 1080, 'Weekly review. Copy summary to Claude.')
}
out.push('END:VCALENDAR')
fs.writeFileSync(new URL('../reminders.ics', import.meta.url), out.join('\r\n') + '\r\n')
console.log('reminders.ics written,', out.filter((l) => l === 'BEGIN:VEVENT').length, 'events')
