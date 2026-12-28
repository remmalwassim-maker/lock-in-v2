import * as L from '../logic.js'
import { S, legacyV2 } from '../store.js'
import { esc } from '../ui.js'
import { pushSupported, isStandalone, isIOS } from '../push.js'

const NOTIF = [['pray10', '10 min before each prayer'], ['prep', '13:55 prep'], ['stop', '15:30 hard stop'], ['night', '22:30 night check (non-shift days)'], ['shift', '22:40 Shift in 20 (shift days)'], ['sun', 'Sunday 18:00 weekly review']]
const sel = (path, opts, v) => `<select data-pl="${path}">${opts.map(([val, lab]) => `<option value="${val}" ${val === v ? 'selected' : ''}>${lab}</option>`).join('')}</select>`
const tg = (path, on, label) => `<button class="chip ${on ? 'sel' : ''}" data-act="plToggle" data-pl="${path}">${label}</button>`

function plannerHtml() {
  return [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const p = { ...L.defaultPlanner()[d], ...(S.settings.planner[d] || {}) }
    return `<div class="card"><div class="row2"><b>${L.DAY[d]}</b>${sel(d + '.type', [['uni', 'Uni day'], ['free', 'Free day'], ['night', 'Night shift']], p.type)}</div>
      <div class="chips left">${tg(d + '.run', p.run, 'Run day')}${tg(d + '.football', p.football, 'Football')}${tg(d + '.uber', p.uber, 'Uber Eats')}</div></div>`
  }).join('')
}

export function renderSettings() {
  const supported = pushSupported(), needHome = isIOS() && !isStandalone(), old = legacyV2()
  return `<div class="row2"><h1 class="blk">Settings</h1><button class="btn sm" data-act="closeSettings">Done</button></div>
  <div class="eyebrow top">RESET START DATE</div>
  <form data-form="startDate" class="inl"><input type="date" name="d" value="${S.startDate}" required><button class="btn amberbg">Save</button></form>
  <p class="mut sm">Weeks run Monday to Sunday. Default Mon 28 Dec 2026.</p>
  <div class="eyebrow top">NIGHT SHIFTS</div>
  <button class="toggle ${S.settings.nightShift ? 'on' : ''}" data-act="nightShift"><span>Night shift days (23:00 to 07:00)</span><b>${S.settings.nightShift ? 'ON' : 'OFF'}</b></button>
  <div class="eyebrow top">WEEKLY PLANNER</div><p class="mut sm">Sets each weekday's type. Revision days are automatic.</p>${plannerHtml()}
  <div class="eyebrow top">EXAM DATES</div>
  <div class="chips left">${S.settings.exams.map((e) => `<button class="chip sel" data-act="delExam" data-d="${e}">${L.prettyDate(e)} x</button>`).join('')}</div>
  <form data-form="addExam" class="inl"><input type="date" name="d" required><button class="btn">Add</button></form>
  <div class="eyebrow top">INCOME SOURCES</div>
  <div class="chips left">${S.settings.sources.map((s, i) => `<button class="chip sel" data-act="delSource" data-i="${i}">${esc(s)} x</button>`).join('')}</div>
  <form data-form="addSource" class="inl"><input name="t" placeholder="Zapp, Reselling" required autocomplete="off"><button class="btn">Add</button></form>
  <div class="eyebrow top">PRE-SESSION CHECKLIST</div>
  ${S.settings.checklist.map((i) => `<form data-form="checkItem" data-id="${i.id}" class="inl"><input name="t" value="${esc(i.text)}"><button class="btn sm">Save</button><button type="button" class="btn sm danger" data-act="delCheck" data-id="${i.id}">Del</button></form>`).join('')}
  <form data-form="addCheck" class="inl"><input name="t" placeholder="Add checklist item" required autocomplete="off"><button class="btn">Add</button></form>
  <div class="eyebrow top">NOTIFICATIONS</div>
  ${NOTIF.map(([id, lab]) => `<button class="toggle ${S.settings.notif[id] ? 'on' : ''}" data-act="notif" data-id="${id}"><span>${lab}</span><b>${S.settings.notif[id] ? 'ON' : 'OFF'}</b></button>`).join('')}
  <div class="card" style="margin-top:12px"><b>Alerts when the app is closed</b>
    <p class="mut sm pad">${!supported ? 'This browser does not support push.' : needHome ? 'On iPhone: open the app from the Home Screen icon first (Share, Add to Home Screen), then turn this on.' : S.pushOn ? 'On. Reminders are sent by the server.' : 'Off. Reminders only show while the app is open.'}</p>
    ${supported && !needHome ? (S.pushOn ? '<button class="btn wide" data-act="pushOff">Turn off</button>' : '<button class="btn amberbg wide" data-act="pushOn">Turn on notifications</button>') : ''}</div>
  <div class="eyebrow top">CALENDAR</div>
  <div class="card"><p class="mut sm">Subscribe once and your Calendar app shows the sessions, exams and reminder alerts, and updates itself.</p>
    <a class="btn amberbg wide" href="webcal://remmalwassim-maker.github.io/lock-in-v2/reminders.ics">Subscribe in Calendar</a></div>
  <div class="eyebrow top">APPLE HEALTH</div>
  <div class="card"><p class="mut sm">iPhone does not let a web app read Health directly. Use a Shortcut instead: Shortcuts, new Shortcut, "Find Health Samples" (Body Mass or Workouts), then "Open URLs" with the link below, filling in the numbers from the previous step. Add it as an Automation to run daily. Entries are logged after you enter your PIN.</p>
    <input readonly value="${esc(location.origin + location.pathname.replace(/index\.html$/, ''))}?weight=76.5&run=3.2&runmin=29&gym=1" onclick="this.select()">
    <p class="mut sm pad">weight in kg, run in km, runmin in minutes, gym=1, optional date=YYYY-MM-DD. Same day entries are replaced.</p></div>
  <div class="eyebrow top">PRIVACY</div>
  <div class="card"><p class="mut sm">Everything is encrypted with your PIN on this phone. If you forget the PIN the data cannot be recovered.</p>
    <button class="btn wide" data-act="lockNow">Lock now</button><button class="btn wide" data-act="pinChange">Change PIN</button></div>
  <div class="eyebrow top">BACKUP</div>
  <div class="card"><p class="mut sm">An encrypted file only opens with the PIN it was made with.</p>
    <button class="btn wide" data-act="exportFile">Export encrypted backup</button><button class="btn wide" data-act="exportCopy">Copy encrypted backup</button>
    <button class="btn wide" data-act="importAsk">Import a backup</button><div class="mut sm pad" id="dataMsg"></div></div>
  ${old ? `<div class="eyebrow top">OLD DATA (v2, NOT ENCRYPTED)</div><div class="card"><p class="mut sm">The previous version stored its data without encryption on this phone.</p>
    <button class="btn wide" data-act="oldExport">Export old data</button><button class="btn danger wide" data-act="oldDelete">Delete old unencrypted data</button></div>` : ''}
  <div class="eyebrow top">RESET</div><button class="btn danger wide" data-act="resetAsk">Delete all data on this phone</button>`
}
