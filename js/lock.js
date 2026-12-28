// PIN screen: first-time setup (create, confirm, one-time warning) and unlock. 6 digits, keypad or keyboard.
import * as ST from './store.js'
import { esc } from './ui.js'

const el = () => document.getElementById('lock')
const FAILS = 'lockin3.fails'
const getF = () => { try { return JSON.parse(localStorage.getItem(FAILS)) || { n: 0, until: 0 } } catch { return { n: 0, until: 0 } } }
const setF = (f) => { try { localStorage.setItem(FAILS, JSON.stringify(f)) } catch {} }
let pin = '', mode = 'unlock', first = '', msg = '', busy = false, migrate = true, onOk = null, title = ''

const keys = () => `<div class="pad3">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-lk="${n}">${n}</button>`).join('')}<span></span><button data-lk="0">0</button><button data-lk="del" aria-label="Delete">Del</button></div>`
const dots = () => `<div class="dots" aria-label="PIN">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div>`

function draw() {
  const e = el(), legacy = ST.legacyV2()
  let head = ''
  if (mode === 'warn') {
    e.innerHTML = `<div class="lk"><div class="eyebrow">LOCK IN</div><h1 class="blk">No way back</h1><p class="mut">Your PIN encrypts everything on this phone. <b>If you forget it, your data cannot be recovered.</b> Not by me, not by anyone. Export an encrypted backup now and then.</p><button class="btn big-btn amberbg wide" data-lk="understood">I understand</button></div>`
    return
  }
  if (mode === 'setup') head = `<h1 class="blk">Create your PIN</h1><p class="mut">6 digits. You will enter it every time the app opens.</p>`
  else if (mode === 'confirm') head = `<h1 class="blk">Confirm your PIN</h1><p class="mut">Enter it once more.</p>`
  else head = `<h1 class="blk">${esc(title || 'Locked')}</h1><p class="mut">Enter your PIN.</p>`
  const f = getF(), wait = Math.ceil((f.until - Date.now()) / 1000)
  e.innerHTML = `<div class="lk"><div class="eyebrow">LOCK IN</div>${head}${dots()}<div class="lmsg ${msg ? 'red' : ''}" id="lmsg">${esc(wait > 0 && mode === 'unlock' ? `Too many tries. Wait ${wait}s` : msg)}</div>${keys()}
  ${mode === 'setup' && legacy ? `<label class="lopt"><input type="checkbox" data-lk="mig" ${migrate ? 'checked' : ''}> Bring across my old trades, training sessions and checklist</label><button class="btn ghost wide" data-lk="oldexp">Download my old data first</button>` : ''}</div>`
}

async function submit() {
  if (busy) return; busy = true
  try {
    if (mode === 'setup') { first = pin; pin = ''; mode = 'confirm'; msg = '' }
    else if (mode === 'confirm') {
      if (pin !== first) { pin = ''; first = ''; mode = 'setup'; msg = 'PINs did not match. Start again.' }
      else { mode = 'warn'; draw(); busy = false; return }
    } else {
      const f = getF()
      if (f.until > Date.now()) { pin = ''; msg = ''; return }
      try { await ST.unlock(pin); setF({ n: 0, until: 0 }); hide(); onOk?.(); return }
      catch { const n = f.n + 1; setF({ n, until: n >= 5 ? Date.now() + 30000 * (n - 4) : 0 }); pin = ''; msg = 'Wrong PIN'; if (navigator.vibrate) navigator.vibrate(60) }
    }
  } finally { busy = false }
  draw()
}
async function finishSetup() {
  busy = true; el().querySelector('button')?.setAttribute('disabled', '')
  await ST.createVault(first, migrate ? ST.legacyV2() : null)
  busy = false; first = ''; pin = ''; hide(); onOk?.()
}
function press(v) {
  if (busy) return
  if (v === 'del') pin = pin.slice(0, -1)
  else if (/^\d$/.test(v) && pin.length < 6) pin += v
  msg = ''
  if (pin.length === 6) { draw(); submit(); return }
  draw()
}
function hide() { el().hidden = true; el().innerHTML = ''; pin = '' }

export function showLock(cb) {
  onOk = cb; pin = ''; msg = ''; first = ''
  mode = ST.hasVault() ? 'unlock' : 'setup'
  el().hidden = false; draw()
  if (mode === 'unlock') { const f = getF(); if (f.until > Date.now()) setTimeout(function t() { if (!el().hidden && mode === 'unlock') { draw(); if (getF().until > Date.now()) setTimeout(t, 1000) } }, 1000) }
}
export const lockVisible = () => !el().hidden
export function setTitle(t) { title = t }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lk]'); if (!b) return
  const v = b.dataset.lk
  if (v === 'understood') return finishSetup()
  if (v === 'oldexp') { window.dispatchEvent(new CustomEvent('lockin-old-export')); return }
  if (v === 'mig') { migrate = b.checked; return }
  press(v)
})
document.addEventListener('keydown', (e) => {
  if (el().hidden || mode === 'warn') return
  if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del')
})
