import * as L from '../logic.js'
import { S } from '../store.js'
import { esc } from '../ui.js'

export function renderWeek(c, sel) {
  const w = sel ?? c.w, T = L.WEEKS[w], dates = L.weekDates(S.startDate, w), rows = L.weekRows(S, w)
  const sunday = L.dow(c.k) === 0
  return `<div class="row2"><button class="btn sm" data-act="weekNav" data-d="-1" ${w === 0 ? 'disabled' : ''}>Prev</button><div class="center"><div class="eyebrow">WEEK ${w + 1} OF 4${w === c.w ? ' . NOW' : ''}</div><div class="mut sm">${L.prettyDate(dates[0])} to ${L.prettyDate(dates.at(-1))}</div></div><button class="btn sm" data-act="weekNav" data-d="1" ${w === 3 ? 'disabled' : ''}>Next</button></div>
  ${sunday && w === c.w ? `<div class="banner info" style="margin-top:12px"><b>SUNDAY REVIEW</b><span>Check the numbers, copy the summary, send it to Claude.</span></div>` : ''}
  <div class="targets"><div><span>TikTok / day</span><b>${L.fmtMin(T.tiktok)}</b></div><div><span>Lights-out</span><b>${T.lights}</b></div><div><span>Run</span><b>~${T.run} km</b></div></div>
  <div class="eyebrow top" style="margin-top:6px">NOW VS TARGET</div>
  ${rows.map((r) => `<div class="metric ${r.ok === true ? 'good' : r.ok === false ? 'amb' : ''}"><span>${r.label}</span><b>${esc(r.now)}</b><em>target ${esc(r.target)}</em></div>`).join('')}
  <button class="btn big-btn amberbg wide" style="margin-top:18px" data-act="copySummary" data-w="${w}">Copy summary</button>
  <div class="mut sm center pad" id="copied">Plain text to paste to Claude. Your diary is never included.</div>`
}
