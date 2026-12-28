# LOCK IN v3 (Reset 2)

Personal 30-day reset PWA (Mon 28 Dec 2026 to Tue 26 Jan 2027). Plain HTML/CSS/JS, no build step.
Tabs: Now, Today, Log, Week, Plan. Five areas: Iman, Body, Trading, Money, Mind.

- Privacy: 6-digit PIN. All data is one AES-GCM vault in localStorage; the key is PBKDF2(SHA-256, 600k) from the PIN and lives only in memory. Locks on open and after 2 min in the background. Forgotten PIN = data unrecoverable.
- Rules and maths: `js/logic.js` (pure). Tests: `node --test tests/rules.test.mjs`
- Push (optional): `supabase/setup.sql` + `supabase/lockin2-push/index.ts`
- Calendar fallback alerts: `node scripts/make-ics.mjs` -> `reminders.ics`
- Test clock: `__setNow('2027-01-05T14:35:00')` in the console (resets with `__setNow()`)
- Install: open the site in Safari, Share, Add to Home Screen.
