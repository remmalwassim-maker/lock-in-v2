// LOCK IN v3 push sender (edge function lockin2-push). Actions: sub | state | unsub from the app, tick every minute from pg_cron (Europe/London).
// Talks to Postgres directly (SUPABASE_DB_URL). Secrets used (already set for v1): VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT.
// Deploy with "Verify JWT" OFF (the app calls it with the publishable key).
import webpush from 'npm:web-push@3.6.7'
import postgres from 'npm:postgres@3.4.4'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false })
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', Deno.env.get('VAPID_PUBLIC')!, Deno.env.get('VAPID_PRIVATE')!)

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: cors })
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const addDays = (k: string, n: number) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

const dayCache = new Map<string, Record<string, string>>()
async function timesFor(ymd: string): Promise<Record<string, string> | null> {
  if (dayCache.has(ymd)) return dayCache.get(ymd)!
  try {
    const [y, m, d] = ymd.split('-')
    const r = await fetch(`https://api.aladhan.com/v1/timingsByCity/${d}-${m}-${y}?city=London&country=United%20Kingdom&method=15`)
    const tm = (await r.json()).data.timings, o: Record<string, string> = {}
    for (const n of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) o[n] = String(tm[n]).slice(0, 5)
    dayCache.set(ymd, o); return o
  } catch { return null }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  let b: any = {}
  try { b = await req.json() } catch { /* empty */ }
  try {
    if (b.action === 'sub' && b.sub?.endpoint && b.sub?.keys) {
      await sql`insert into lockin2_subs (endpoint, p256dh, auth, notif, start_date, tz, night_done, shift_days)
        values (${b.sub.endpoint}, ${b.sub.keys.p256dh}, ${b.sub.keys.auth}, ${sql.json(b.notif ?? {})}, ${b.startDate ?? null}, ${b.tz ?? 'Europe/London'}, ${b.nightDone ?? null}, ${sql.json(b.shiftDays ?? [])})
        on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, notif = excluded.notif, start_date = excluded.start_date, tz = excluded.tz, night_done = excluded.night_done, shift_days = excluded.shift_days`
      return json({ ok: true })
    }
    if (b.action === 'state' && b.endpoint) {
      await sql`update lockin2_subs set notif = ${sql.json(b.notif ?? {})}, start_date = ${b.startDate ?? null}, night_done = ${b.nightDone ?? null}, shift_days = ${sql.json(b.shiftDays ?? [])} where endpoint = ${b.endpoint}`
      return json({ ok: true })
    }
    if (b.action === 'unsub' && b.endpoint) { await sql`delete from lockin2_subs where endpoint = ${b.endpoint}`; return json({ ok: true }) }
    if (b.action !== 'tick') return json({ error: 'bad request' }, 400)

    // ---- tick: London clock
    const now = new Date()
    const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
    const dow = new Date(ymd + 'T12:00:00Z').getUTCDay()
    const cur = toMin(hhmm), trading = dow >= 1 && dow <= 4
    const times = await timesFor(ymd)

    const subs = await sql`select * from lockin2_subs`
    let sent = 0
    for (const s of subs) {
      if (s.last_min === ymd + 'T' + hhmm) continue
      const start = s.start_date || '2026-12-28'
      if (ymd < start || ymd > addDays(start, 31)) continue // only during the 30-day plan
      const n = s.notif ?? {}, shift = (s.shift_days ?? []).includes(ymd), out: string[] = []
      if (n.pray10 && times) for (const [name, t] of Object.entries(times)) if (cur === toMin(t) - 10) out.push(`${name} in 10 minutes`)
      if (trading) {
        if (n.prep && cur === 835) out.push('Prep in 5. Checklist first.')
        if (n.stop && cur === 930) out.push('Hard stop. Journal.')
      }
      if (n.night && !shift && cur === 1350 && s.night_done !== ymd) out.push('Night check')
      if (n.shift && shift && cur === 1360) out.push('Shift in 20')
      if (n.sun && dow === 0 && cur === 1080) out.push('Weekly review. Copy summary to Claude.')
      if (!out.length) continue
      await sql`update lockin2_subs set last_min = ${ymd + 'T' + hhmm} where endpoint = ${s.endpoint}`
      for (const body of out) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: 'LOCK IN', body, tag: 'lockin2-' + hm(cur) })); sent++ } catch (e) {
          const c = (e as { statusCode?: number }).statusCode
          if (c === 404 || c === 410) await sql`delete from lockin2_subs where endpoint = ${s.endpoint}`
        }
      }
    }
    return json({ ok: true, at: ymd + ' ' + hhmm, checked: subs.length, sent })
  } catch (e) { return json({ error: String((e as Error).message ?? e) }, 500) }
})
