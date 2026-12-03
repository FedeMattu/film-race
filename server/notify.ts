// Job delle notifiche email:
//  - "Sta per uscire": ogni ora controlla i film in arrivo nelle sale italiane; quelli mai visti prima
//    vengono inviati a chi ha attivato gli avvisi (un'unica email per giro).
//  - Watchlist: i titoli in lista da più di una settimana e non ancora visti generano un promemoria (una volta per titolo).
import { randomBytes } from 'node:crypto'
import { db, sqlNow } from '../database/db.ts'
import { appUrl, fmtDate, mailConfigured, newReleasesMail, sendMail, watchlistMail, type MailItem } from './mail.ts'
import { snapshotAll } from './ranking.ts'
import { tmdb, tmdbConfigured, type Raw } from './tmdb.ts'

const HOUR = 60 * 60_000
const isoDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10)
const log = (...a: unknown[]) => console.log('[email]', ...a)

/* ---------------- Preferenze ---------------- */

export interface EmailPrefs {
  new_releases: boolean
  watchlist_reminders: boolean
}

async function ensurePrefs(userId: number) {
  await db.run(
    'INSERT INTO email_prefs (user_id, unsubscribe_token) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING',
    userId,
    randomBytes(24).toString('base64url'),
  )
}

export async function getPrefs(userId: number): Promise<EmailPrefs> {
  await ensurePrefs(userId)
  const r = (await db.get<{ new_releases: number; watchlist_reminders: number }>(
    'SELECT new_releases, watchlist_reminders FROM email_prefs WHERE user_id = ?',
    userId,
  ))!
  return { new_releases: !!r.new_releases, watchlist_reminders: !!r.watchlist_reminders }
}

export async function setPrefs(userId: number, p: Partial<EmailPrefs>): Promise<EmailPrefs> {
  const next = { ...(await getPrefs(userId)), ...p }
  await db.run(
    'UPDATE email_prefs SET new_releases = ?, watchlist_reminders = ? WHERE user_id = ?',
    next.new_releases ? 1 : 0,
    next.watchlist_reminders ? 1 : 0,
    userId,
  )
  return next
}

/** Disiscrizione dal link nell'email (senza login). kind: release | watchlist | all */
export async function unsubscribe(token: string, kind: string): Promise<boolean> {
  const col = kind === 'release' ? 'new_releases = 0' : kind === 'watchlist' ? 'watchlist_reminders = 0' : 'new_releases = 0, watchlist_reminders = 0'
  return (await db.run(`UPDATE email_prefs SET ${col} WHERE unsubscribe_token = ?`, token)).changes > 0
}

const unsubUrl = (token: string, kind: string) => `${appUrl()}/api/email/unsubscribe?token=${token}&kind=${kind}`

/* ---------------- Nuovi film in arrivo ---------------- */

/** I film più attesi in uscita nei cinema italiani nei prossimi 4 mesi. */
export async function fetchUpcoming(): Promise<Raw[]> {
  const data = await tmdb(
    '/discover/movie',
    {
      region: 'IT',
      with_release_type: '2|3',
      'release_date.gte': isoDay(1),
      'release_date.lte': isoDay(120),
      sort_by: 'popularity.desc',
      include_adult: 'false',
    },
    30 * 60_000,
  )
  return (data.results as Raw[]).filter((r) => r.poster_path)
}

export const releaseItem = (r: Raw): MailItem => ({
  media_type: 'movie',
  id: r.id,
  title: r.title,
  poster_path: r.poster_path,
  overview: r.overview,
  note: `Esce ${fmtDate(r.release_date)}`,
})

async function runNewReleases() {
  const upcoming = await fetchUpcoming()
  const firstRun = !(await db.get('SELECT 1 FROM known_upcoming LIMIT 1'))
  const known = new Set((await db.all<{ tmdb_id: number }>('SELECT tmdb_id FROM known_upcoming')).map((r) => r.tmdb_id))
  const fresh = upcoming.filter((r) => !known.has(r.id))

  await db.batch(
    fresh.map((r) => ({
      sql: 'INSERT INTO known_upcoming (tmdb_id, title, release_date) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
      args: [r.id, r.title, r.release_date ?? null],
    })),
  )

  // al primo avvio registro solo la situazione attuale, altrimenti tutti riceverebbero 20 film "nuovi"
  if (firstRun) return log(`film in arrivo memorizzati: ${fresh.length} (primo avvio, nessuna email)`)
  if (!fresh.length) return

  const users = await db.all<{ id: number; email: string; name: string; token: string }>(
    `SELECT u.id, u.email, u.name, p.unsubscribe_token AS token FROM users u
     JOIN email_prefs p ON p.user_id = u.id WHERE p.new_releases = 1 AND u.email NOT LIKE '%.test'`,
  )

  for (const u of users) {
    const done = new Set(
      (await db.all<{ tmdb_id: number }>("SELECT tmdb_id FROM email_log WHERE user_id = ? AND kind = 'release'", u.id)).map((r) => r.tmdb_id),
    )
    const items = fresh.filter((r) => !done.has(r.id)).slice(0, 6)
    if (!items.length) continue
    try {
      await sendMail(newReleasesMail(u.email, u.name, items.map(releaseItem), unsubUrl(u.token, 'release')))
      await db.batch(
        items.map((r) => ({
          sql: "INSERT INTO email_log (user_id, kind, media_type, tmdb_id) VALUES (?, 'release', 'movie', ?) ON CONFLICT DO NOTHING",
          args: [u.id, r.id],
        })),
      )
      log(`nuovi film → utente ${u.id}: ${items.map((r) => r.title).join(', ')}`)
    } catch (e) {
      log(`invio fallito (utente ${u.id}):`, (e as Error).message)
    }
  }
}

/* ---------------- Promemoria watchlist (> 7 giorni) ---------------- */

export const watchlistNote = (createdAt: string, release: string | null) => {
  const days = Math.max(7, Math.floor((Date.now() - Date.parse(createdAt.replace(' ', 'T') + 'Z')) / 86_400_000))
  const since = `In lista da ${days} giorni`
  return release && release > isoDay() ? `${since} · esce ${fmtDate(release)}` : since
}

async function runWatchlistReminders() {
  const rows = await db.all<{
    user_id: number
    email: string
    name: string
    token: string
    media_type: 'movie' | 'tv'
    tmdb_id: number
    title: string
    poster_path: string | null
    release_date: string | null
    created_at: string
  }>(
    `SELECT w.user_id, u.email, u.name, p.unsubscribe_token AS token,
              w.media_type, w.tmdb_id, w.title, w.poster_path, w.release_date, w.created_at
       FROM watchlist w
       JOIN users u ON u.id = w.user_id
       JOIN email_prefs p ON p.user_id = w.user_id AND p.watchlist_reminders = 1
       WHERE w.created_at <= ? AND u.email NOT LIKE '%.test'
         AND NOT EXISTS (SELECT 1 FROM likes l WHERE l.user_id = w.user_id AND l.media_type = w.media_type AND l.tmdb_id = w.tmdb_id)
         AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.user_id = w.user_id AND e.kind = 'watchlist'
                         AND e.media_type = w.media_type AND e.tmdb_id = w.tmdb_id)
       ORDER BY w.created_at`,
    sqlNow(-7 * 86_400_000), // in lista da più di una settimana
  )

  const byUser = new Map<number, typeof rows>()
  for (const r of rows) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r])
  for (const [userId, list] of byUser) {
    const u = list[0]!
    const items = list.slice(0, 6)
    try {
      await sendMail(
        watchlistMail(
          u.email,
          u.name,
          items.map((r) => ({ media_type: r.media_type, id: r.tmdb_id, title: r.title, poster_path: r.poster_path, note: watchlistNote(r.created_at, r.release_date) })),
          unsubUrl(u.token, 'watchlist'),
        ),
      )
      await db.batch(
        items.map((r) => ({
          sql: "INSERT INTO email_log (user_id, kind, media_type, tmdb_id) VALUES (?, 'watchlist', ?, ?) ON CONFLICT DO NOTHING",
          args: [userId, r.media_type, r.tmdb_id],
        })),
      )
      log(`watchlist → utente ${userId}: ${items.map((r) => r.title).join(', ')}`)
    } catch (e) {
      log(`invio fallito (utente ${userId}):`, (e as Error).message)
    }
  }
}

/* ---------------- Scheduler ---------------- */

let running = false
export async function runNotifications() {
  if (running) return
  running = true
  try {
    // fotografia giornaliera della classifica attori (per le frecce ▲▼)
    if (tmdbConfigured()) await snapshotAll().catch((e) => log('classifica attori non salvata:', (e as Error).message))
    if (!mailConfigured()) return
    if (tmdbConfigured()) await runNewReleases().catch((e) => log('controllo film in arrivo fallito:', (e as Error).message))
    await runWatchlistReminders().catch((e) => log('promemoria watchlist falliti:', (e as Error).message))
  } finally {
    running = false
  }
}

const g = globalThis as { __filmInfoNotifier?: NodeJS.Timeout }
export function startNotifier() {
  if (g.__filmInfoNotifier) return
  log(mailConfigured() ? 'notifiche attive: controllo ogni ora' : 'SMTP non configurato: notifiche email disattivate (resta attiva la classifica attori)')
  setTimeout(runNotifications, 20_000)
  g.__filmInfoNotifier = setInterval(runNotifications, HOUR)
  g.__filmInfoNotifier.unref?.()
}
