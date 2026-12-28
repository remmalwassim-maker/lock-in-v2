// WebCrypto helpers: PBKDF2 (SHA-256) derives an AES-GCM key from the 6-digit PIN. Everything personal is stored as ciphertext only.
const enc = new TextEncoder(), dec = new TextDecoder()
export const ITER = 600000

export const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export const newSalt = () => crypto.getRandomValues(new Uint8Array(16))

export async function deriveKey(pin, salt, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function encryptJSON(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)))
  return { iv: b64(iv), ct: b64(ct) }
}
export async function decryptJSON(key, { iv, ct }) { // throws on a wrong key or tampered data
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct))
  return JSON.parse(dec.decode(pt))
}
// a full vault blob (what is stored in localStorage and what encrypted export files contain)
export async function sealVault(key, salt, iter, obj) { return { v: 1, salt: b64(salt), iter, ...(await encryptJSON(key, obj)) } }
export async function openVault(pin, vault) { const key = await deriveKey(pin, unb64(vault.salt), vault.iter); return { key, data: await decryptJSON(key, vault) } }
