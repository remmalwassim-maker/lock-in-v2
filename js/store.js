// Encrypted state. Everything personal lives in ONE AES-GCM vault in localStorage; the key comes from the PIN (PBKDF2) and only ever exists in memory.
import { ITER, b64, unb64, newSalt, deriveKey, sealVault, openVault } from './crypto.js'
import { DEFAULT_START, DEFAULT_EXAMS, DEFAULT_SOURCES, DEFAULT_NOTIF, defaultPlanner } from './logic.js'

const VKEY = 'lockin3.vault', OLD = 'lockin2'
export const DEFAULT_CHECKLIST = [
  { id: 'c1', text: 'News checked (red folder = no entries around the release)' },
  { id: 'c2', text: 'Bias set' },
  { id: 'c3', text: 'A+ zones marked' },
  { id: 'c4', text: 'Scenarios written' },
]
const fresh = () => ({
  v: 3, startDate: DEFAULT_START,
  settings: { planner: defaultPlanner(), nightShift: false, exams: [...DEFAULT_EXAMS], checklist: structuredClone(DEFAULT_CHECKLIST), sources: [...DEFAULT_SOURCES], notif: { ...DEFAULT_NOTIF } },
  days: {}, gym: [], runs: [], weights: [], sessions: [], income: [], words: [], counters: [],
  timer: { running: false, startedAt: 0, acc: 0, cat: 'Replay reps', date: '' },
  dtimer: { running: false, startedAt: 0, acc: 0, date: '', done15: false },
  fired: {}, pushOn: false,
})
function merge(raw) {
  const f = fresh(), s = { ...f, ...raw }
  s.settings = { ...f.settings, ...(raw.settings || {}) }
  s.settings.planner = { ...f.settings.planner, ...(raw.settings?.planner || {}) }
  s.settings.notif = { ...f.settings.notif, ...(raw.settings?.notif || {}) }
  for (const a of ['gym', 'runs', 'weights', 'sessions', 'income', 'words', 'counters']) if (!Array.isArray(s[a])) s[a] = []
  for (const o of ['days', 'fired']) if (!s[o] || typeof s[o] !== 'object') s[o] = {}
  if (!Array.isArray(s.settings.checklist) || !s.settings.checklist.length) s.settings.checklist = f.settings.checklist
  s.timer = { ...f.timer, ...(raw.timer || {}) }; s.dtimer = { ...f.dtimer, ...(raw.dtimer || {}) }
  return s
}

export let S = null
let key = null, salt = null, iter = ITER
export const uid = () => Math.random().toString(36).slice(2, 9)
export const hasVault = () => { try { return !!localStorage.getItem(VKEY) } catch { return false } }
export const isUnlocked = () => !!S

// ---- old unencrypted v2 data (kept untouched until the user deletes it)
export function legacyV2() { try { const r = localStorage.getItem(OLD); return r ? JSON.parse(r) : null } catch { return null } }
export const legacyV2Text = () => { try { return localStorage.getItem(OLD) } catch { return null } }
export const deleteLegacyV2 = () => { try { localStorage.removeItem(OLD); localStorage.removeItem('lockin2.tab') } catch {} }
function migrateV2(s, raw) { // bring across what still exists in v3: trades, training sessions, the pre-market checklist
  if (Array.isArray(raw.settings?.checklist) && raw.settings.checklist.length) s.settings.checklist = raw.settings.checklist
  if (Array.isArray(raw.sessions)) s.sessions.push(...raw.sessions.map((x) => ({ id: x.id || uid(), date: x.date, min: x.min, cat: x.cat, reason: x.reason || '' })))
  for (const [k, d] of Object.entries(raw.days || {})) if (d.trades?.length) { s.days[k] ||= {}; s.days[k].trades = d.trades }
}

// ---- vault lifecycle
export async function createVault(pin, migrateFrom = null) {
  salt = newSalt(); iter = ITER; key = await deriveKey(pin, salt, iter); S = fresh()
  if (migrateFrom) migrateV2(S, migrateFrom)
  await flush()
}
export async function unlock(pin) {
  const vault = JSON.parse(localStorage.getItem(VKEY))
  const r = await openVault(pin, vault) // throws on a wrong PIN
  key = r.key; salt = unb64(vault.salt); iter = vault.iter; S = merge(r.data)
}
export async function lock() { await flush(); S = null; key = null }
export async function verifyPin(pin) { try { await openVault(pin, JSON.parse(localStorage.getItem(VKEY))); return true } catch { return false } }
export async function changePin(pin) { salt = newSalt(); iter = ITER; key = await deriveKey(pin, salt, iter); await flush() }
export function wipe() { try { localStorage.removeItem(VKEY) } catch {} S = null; key = null }

// ---- saving: encrypt and write after every change (AES-GCM on ~100 KB is instant; PBKDF2 only runs at unlock)
let chain = Promise.resolve()
async function doFlush() { if (!S || !key) return; const v = await sealVault(key, salt, iter, S); try { localStorage.setItem(VKEY, JSON.stringify(v)) } catch {} }
export function save() { chain = chain.then(doFlush).catch(() => {}) }
export const flush = () => { save(); return chain }

// ---- encrypted export / import (file = the same ciphertext blob; the importer needs the PIN it was made with)
export const exportVaultText = async () => { await flush(); return localStorage.getItem(VKEY) }
export async function importVaultText(text, backupPin) {
  const vault = JSON.parse(text)
  if (!vault || !vault.ct || !vault.salt) throw new Error('Not a LOCK IN backup')
  const { data } = await openVault(backupPin, vault) // wrong PIN throws
  S = merge(data); await flush()
}

// ---- helpers
export function dayRec(k) {
  S.days[k] ||= {}
  const d = S.days[k]
  d.prayers ||= {}; d.ticks ||= {}; d.prep ||= {}; d.trades ||= []
  if (d.diary == null) d.diary = ''
  if (d.darijaMin == null) d.darijaMin = 0
  return d
}
