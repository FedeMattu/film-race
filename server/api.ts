import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  createSession,
  currentUser,
  destroySession,
  hashPassword,
  requireUser,
  sessionCookie,
  validateEmail,
  validateName,
  validatePassword,
  verifyPassword,
  type User,
} from './auth.ts'
import { getDb } from '../database/db.ts'
import { GENRES, parseGenre, type Genre } from './genres.ts'
import { HttpError, readJson, sendJson } from './http.ts'
import { getPrefs, setPrefs, unsubscribe } from './notify.ts'
import { getRanking, parseGender, parsePeriod } from './ranking.ts'
import { normalize, normalizeList, pickTrailer, runtimeMinutes, tmdb, tmdbConfigured, type MediaItem, type MediaType, type Raw } from './tmdb.ts'

type Handler = (ctx: Ctx) => Promise<unknown> | unknown
interface Ctx {
  req: IncomingMessage
  res: ServerResponse
  params: Record<string, string>
  query: URLSearchParams
  setHeader: (k: string, v: string) => void
}

const routes: { method: string; pattern: RegExp; keys: string[]; handler: Handler }[] = []
function route(method: string, path: string, handler: Handler) {
  const keys: string[] = []
  const pattern = new RegExp(
    '^' + path.replace(/:(\w+)/g, (_, k: string) => (keys.push(k), '([^/]+)')) + '/?$',
  )
  routes.push({ method, pattern, keys, handler })
}

function mediaType(v: string | null | undefined): MediaType {
  if (v === 'movie' || v === 'tv') return v
  throw new HttpError(400, 'Tipo non valido (movie | tv)')
}

function likesSummary(userId: number) {
  const rows = getDb()
    .prepare('SELECT media_type, tmdb_id, runtime_minutes FROM likes WHERE user_id = ?')
    .all(userId) as { media_type: MediaType; tmdb_id: number; runtime_minutes: number }[]
  const wl = getDb()
    .prepare('SELECT media_type, tmdb_id FROM watchlist WHERE user_id = ?')
    .all(userId) as { media_type: MediaType; tmdb_id: number }[]
  return {
    likes: rows.map((r) => `${r.media_type}:${r.tmdb_id}`),
    minutes: rows.reduce((s, r) => s + r.runtime_minutes, 0),
    watchlist: wl.map((r) => `${r.media_type}:${r.tmdb_id}`),
  }
}

function publicUser(u: User) {
  return { id: u.id, name: u.name, email: u.email, created_at: u.created_at }
}

/* ---------------- Home ---------------- */

route('GET', '/api/status', () => ({ tmdb: tmdbConfigured() }))

route('GET', '/api/home/totals', async () => {
  const [movies, tv] = await Promise.all([
    tmdb('/discover/movie', { include_adult: 'false' }, 6 * 3600_000),
    tmdb('/discover/tv', { include_adult: 'false' }, 6 * 3600_000),
  ])
  return { movies: movies.total_results as number, tv: tv.total_results as number }
})

route('GET', '/api/home/hero', async () => {
  const data = await tmdb('/trending/all/day')
  return normalizeList(data.results)
    .filter((m) => m.backdrop_path)
    .slice(0, 6)
})

const isoDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10)

route('GET', '/api/genres', () => GENRES.map(({ slug, label, movie, tv }) => ({ slug, label, movie: movie !== null, tv: tv !== null })))

async function trailerCandidates(type: MediaType, genre: Genre | null): Promise<Raw[]> {
  if (!genre) {
    return type === 'movie' ? (await tmdb('/movie/upcoming', { region: 'IT' })).results : (await tmdb('/tv/on_the_air')).results
  }
  const id = genre[type]
  if (id === null) return []
  // stessi criteri di "in arrivo" / "in onda", ma filtrati per genere
  const params =
    type === 'movie'
      ? {
          with_genres: id,
          region: 'IT',
          with_release_type: '2|3', // uscita in sala in Italia, come /movie/upcoming
          'release_date.gte': isoDay(-14),
          'release_date.lte': isoDay(120),
          sort_by: 'popularity.desc',
          include_adult: 'false',
        }
      : { with_genres: id, 'air_date.gte': isoDay(), 'air_date.lte': isoDay(7), sort_by: 'popularity.desc', include_adult: 'false' }
  return (await tmdb(`/discover/${type}`, params)).results
}

route('GET', '/api/home/trailers', async ({ query }) => {
  const type = mediaType(query.get('type') ?? 'movie')
  const genre = parseGenre(query.get('genre'))
  const items = normalizeList(await trailerCandidates(type, genre), type).filter((m) => m.backdrop_path).slice(0, 16)
  const withTrailers = await Promise.all(
    items.map(async (m) => {
      try {
        const v = await tmdb(`/${type}/${m.id}/videos`, { include_video_language: 'it,en,null' }, 3600_000)
        const t = pickTrailer(v.results ?? [])
        return t ? { ...m, trailer: { key: t.key as string, name: t.name as string } } : null
      } catch {
        return null
      }
    }),
  )
  return withTrailers.filter(Boolean).slice(0, 12)
})

async function popularByGenre(type: MediaType, genre: Genre): Promise<Raw[]> {
  const id = genre[type]
  if (id === null) return []
  const res = await tmdb(`/discover/${type}`, { with_genres: id, sort_by: 'popularity.desc', include_adult: 'false', 'vote_count.gte': 50 })
  return res.results.map((r: Raw) => ({ ...r, media_type: type }))
}

route('GET', '/api/home/popular', async ({ query }) => {
  const type = query.get('type') ?? 'all'
  const genre = parseGenre(query.get('genre'))
  if (!genre) {
    if (type === 'all') return normalizeList((await tmdb('/trending/all/week')).results)
    const t = mediaType(type)
    return normalizeList((await tmdb(`/${t}/popular`, { region: 'IT' })).results, t)
  }
  if (type === 'all') {
    // film e serie del genere, mescolati per popolarità
    const [movies, tv] = await Promise.all([popularByGenre('movie', genre), popularByGenre('tv', genre)])
    return normalizeList([...movies, ...tv].sort((a, b) => b.popularity - a.popularity).slice(0, 20))
  }
  return normalizeList(await popularByGenre(mediaType(type), genre))
})

route('GET', '/api/home/free', async ({ query }) => {
  const type = mediaType(query.get('type') ?? 'movie')
  const genre = parseGenre(query.get('genre'))
  const genreId = genre ? genre[type] : undefined
  if (genreId === null) return { region: 'IT', items: [] }
  const params = (region: string) => ({
    with_watch_monetization_types: 'free|ads',
    watch_region: region,
    sort_by: 'popularity.desc',
    include_adult: 'false',
    with_genres: genreId,
  })
  let region = 'IT'
  let items = normalizeList((await tmdb(`/discover/${type}`, params(region))).results, type)
  if (items.length < 8) {
    region = 'US'
    items = normalizeList((await tmdb(`/discover/${type}`, params(region))).results, type)
  }
  return { region, items: items.filter((m) => m.poster_path) }
})

route('GET', '/api/search', async ({ query }) => {
  const q = (query.get('q') ?? '').trim()
  if (!q) return []
  const data = await tmdb('/search/multi', { query: q, include_adult: 'false', page: query.get('page') ?? 1 }, 5 * 60_000)
  return normalizeList(data.results)
})

// suggerimenti mentre si scrive: pochi risultati, titoli e persone
route('GET', '/api/suggest', async ({ query }) => {
  const q = (query.get('q') ?? '').trim()
  if (q.length < 2) return []
  const data = await tmdb('/search/multi', { query: q, include_adult: 'false', page: 1 }, 10 * 60_000)
  const out: unknown[] = []
  for (const r of (data.results ?? []) as Raw[]) {
    if (r.media_type === 'person') {
      out.push({
        kind: 'person',
        id: r.id,
        title: r.name,
        image: r.profile_path ?? null,
        subtitle: ({ Acting: 'Attore', Directing: 'Regista', Writing: 'Sceneggiatore', Production: 'Produttore', Sound: 'Musica', Camera: 'Fotografia' } as Record<string, string>)[r.known_for_department] ?? '',
      })
    } else {
      const m = normalize(r)
      if (m) out.push({ kind: m.media_type, id: m.id, title: m.title, image: m.poster_path, date: m.date, vote: m.vote_average })
    }
    if (out.length >= 7) break
  }
  return out
})

/* ---------------- Dettaglio ---------------- */

route('GET', '/api/media/:type/:id', async ({ req, params }) => {
  const type = mediaType(params.type)
  const id = Number(params.id)
  if (!Number.isInteger(id)) throw new HttpError(400, 'ID non valido')
  const d: Raw = await tmdb(`/${type}/${id}`, {
    append_to_response: 'videos,credits,watch/providers,recommendations',
    include_video_language: 'it,en,null',
  })
  const base = normalize(d, type)!
  const providers = d['watch/providers']?.results?.IT ?? null
  const trailer = pickTrailer(d.videos?.results ?? [])
  const user = currentUser(req)
  const liked = user
    ? Boolean(
        getDb()
          .prepare('SELECT 1 FROM likes WHERE user_id = ? AND media_type = ? AND tmdb_id = ?')
          .get(user.id, type, id),
      )
    : false
  return {
    ...base,
    tagline: d.tagline ?? '',
    genres: (d.genres ?? []).map((g: Raw) => g.name as string),
    runtime_minutes: runtimeMinutes(type, d),
    episode_runtime: type === 'tv' ? (d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime ?? null) : null,
    seasons: d.number_of_seasons ?? null,
    episodes: d.number_of_episodes ?? null,
    status: d.status ?? null,
    trailer: trailer ? { key: trailer.key, name: trailer.name } : null,
    cast: (d.credits?.cast ?? []).slice(0, 16).map((c: Raw) => ({
      id: c.id,
      name: c.name,
      character: c.character ?? '',
      profile_path: c.profile_path ?? null,
    })),
    providers: providers
      ? {
          link: providers.link as string,
          free: [...(providers.free ?? []), ...(providers.ads ?? [])],
          flatrate: providers.flatrate ?? [],
          rent: providers.rent ?? [],
          buy: providers.buy ?? [],
        }
      : null,
    recommendations: normalizeList(d.recommendations?.results ?? [], type).slice(0, 16),
    liked,
  }
})

/* ---------------- Classifica attori ---------------- */

route('GET', '/api/people/ranking', ({ query }) => getRanking(parsePeriod(query.get('period')), parseGender(query.get('gender'))))

/* ---------------- Persona (attore) ---------------- */

route('GET', '/api/person/:id', async ({ params }) => {
  const id = Number(params.id)
  if (!Number.isInteger(id)) throw new HttpError(400, 'ID non valido')
  const p: Raw = await tmdb(`/person/${id}`, { append_to_response: 'combined_credits' })
  let biography: string = p.biography ?? ''
  if (!biography) {
    // molte biografie non sono tradotte: ripiego sull'inglese
    biography = (await tmdb(`/person/${id}`, { language: 'en-US' })).biography ?? ''
  }

  // una persona può comparire più volte nello stesso titolo (più ruoli, episodi): unisco i personaggi
  const byKey = new Map<string, MediaItem & { character: string; episodes: number | null; votes: number }>()
  for (const c of p.combined_credits?.cast ?? []) {
    const m = normalize(c)
    if (!m) continue
    const key = `${m.media_type}:${m.id}`
    const prev = byKey.get(key)
    const character: string = c.character ?? ''
    if (prev) {
      if (character && !prev.character.split(' / ').includes(character)) {
        prev.character = prev.character ? `${prev.character} / ${character}` : character
      }
    } else {
      byKey.set(key, { ...m, character, episodes: c.episode_count ?? null, votes: c.vote_count ?? 0 })
    }
  }
  const credits = [...byKey.values()].sort((a, b) => (b.date ?? '9999').localeCompare(a.date ?? '9999'))

  return {
    id: p.id,
    name: p.name,
    biography,
    birthday: p.birthday ?? null,
    deathday: p.deathday ?? null,
    place_of_birth: p.place_of_birth ?? null,
    known_for_department: p.known_for_department ?? null,
    profile_path: p.profile_path ?? null,
    credits,
  }
})

/* ---------------- Auth ---------------- */

route('GET', '/api/auth/me', ({ req }) => {
  const user = currentUser(req)
  if (!user) return { user: null, likes: [], minutes: 0, watchlist: [] }
  return { user: publicUser(user), ...likesSummary(user.id) }
})

route('POST', '/api/auth/register', async ({ req, setHeader }) => {
  const body = await readJson(req)
  const name = validateName(body.name)
  const email = validateEmail(body.email)
  const password = validatePassword(body.password)
  const db = getDb()
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw new HttpError(409, 'Esiste già un account con questa email')
  }
  const result = db
    .prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
    .run(email, name, hashPassword(password))
  const userId = Number(result.lastInsertRowid)
  // consenso esplicito alle email, dalla casella in registrazione
  if (body.emails === true) setPrefs(userId, { new_releases: true, watchlist_reminders: true })
  setHeader('set-cookie', createSession(userId).cookie)
  const user = db.prepare('SELECT id, email, name, created_at FROM users WHERE id = ?').get(userId) as unknown as User
  return { user: publicUser(user), likes: [], minutes: 0, watchlist: [] }
})

route('POST', '/api/auth/login', async ({ req, setHeader }) => {
  const body = await readJson(req)
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const row = getDb()
    .prepare('SELECT id, email, name, created_at, password_hash FROM users WHERE email = ?')
    .get(email) as (User & { password_hash: string }) | undefined
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new HttpError(401, 'Email o password non corretti')
  }
  setHeader('set-cookie', createSession(row.id).cookie)
  return { user: publicUser(row), ...likesSummary(row.id) }
})

route('POST', '/api/auth/logout', ({ req, setHeader }) => {
  destroySession(req)
  setHeader('set-cookie', sessionCookie('', 0))
  return { ok: true }
})

/* ---------------- Profilo & Like ---------------- */

route('GET', '/api/profile', ({ req }) => {
  const user = requireUser(req)
  const likes = getDb()
    .prepare(
      `SELECT media_type, tmdb_id AS id, title, poster_path, runtime_minutes, created_at
       FROM likes WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(user.id)
  return { user: publicUser(user), likes }
})

route('PATCH', '/api/profile', async ({ req }) => {
  const user = requireUser(req)
  const body = await readJson(req)
  const name = validateName(body.name)
  getDb().prepare('UPDATE users SET name = ? WHERE id = ?').run(name, user.id)
  return { user: publicUser({ ...user, name }) }
})

route('PUT', '/api/likes/:type/:id', async ({ req, params }) => {
  const user = requireUser(req)
  const type = mediaType(params.type)
  const id = Number(params.id)
  if (!Number.isInteger(id)) throw new HttpError(400, 'ID non valido')
  // La durata viene calcolata lato server dai dati TMDB, così il contatore non è manipolabile.
  const d = await tmdb(`/${type}/${id}`)
  const db = getDb()
  db.exec('BEGIN')
  try {
    db.prepare(
      `INSERT INTO likes (user_id, media_type, tmdb_id, title, poster_path, runtime_minutes)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, media_type, tmdb_id) DO UPDATE SET runtime_minutes = excluded.runtime_minutes`,
    ).run(user.id, type, id, d.title ?? d.name ?? '', d.poster_path ?? null, runtimeMinutes(type, d))
    // visto → non è più "da vedere"
    db.prepare('DELETE FROM watchlist WHERE user_id = ? AND media_type = ? AND tmdb_id = ?').run(user.id, type, id)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return likesSummary(user.id)
})

/* ---------------- Watchlist (da vedere) ---------------- */

route('GET', '/api/watchlist', ({ req }) => {
  const user = requireUser(req)
  return getDb()
    .prepare(
      `SELECT media_type, tmdb_id AS id, title, poster_path, release_date, runtime_minutes, created_at
       FROM watchlist WHERE user_id = ? ORDER BY created_at DESC, rowid DESC`,
    )
    .all(user.id)
})

route('PUT', '/api/watchlist/:type/:id', async ({ req, params }) => {
  const user = requireUser(req)
  const type = mediaType(params.type)
  const id = Number(params.id)
  if (!Number.isInteger(id)) throw new HttpError(400, 'ID non valido')
  const db = getDb()
  if (db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND media_type = ? AND tmdb_id = ?').get(user.id, type, id)) {
    throw new HttpError(409, 'Hai già visto questo titolo: la watchlist è per quelli ancora da vedere')
  }
  const d = await tmdb(`/${type}/${id}`)
  db.prepare(
    `INSERT INTO watchlist (user_id, media_type, tmdb_id, title, poster_path, release_date, runtime_minutes)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, media_type, tmdb_id) DO NOTHING`,
  ).run(
    user.id,
    type,
    id,
    d.title ?? d.name ?? '',
    d.poster_path ?? null,
    d.release_date || d.first_air_date || null,
    runtimeMinutes(type, d),
  )
  return likesSummary(user.id)
})

route('DELETE', '/api/watchlist/:type/:id', ({ req, params }) => {
  const user = requireUser(req)
  const type = mediaType(params.type)
  getDb()
    .prepare('DELETE FROM watchlist WHERE user_id = ? AND media_type = ? AND tmdb_id = ?')
    .run(user.id, type, Number(params.id))
  return likesSummary(user.id)
})

route('DELETE', '/api/likes/:type/:id', ({ req, params }) => {
  const user = requireUser(req)
  const type = mediaType(params.type)
  getDb()
    .prepare('DELETE FROM likes WHERE user_id = ? AND media_type = ? AND tmdb_id = ?')
    .run(user.id, type, Number(params.id))
  return likesSummary(user.id)
})

/* ---------------- Email ---------------- */

route('GET', '/api/email/prefs', ({ req }) => getPrefs(requireUser(req).id))

route('PATCH', '/api/email/prefs', async ({ req }) => {
  const user = requireUser(req)
  const body = await readJson(req)
  const patch: { new_releases?: boolean; watchlist_reminders?: boolean } = {}
  if (typeof body.new_releases === 'boolean') patch.new_releases = body.new_releases
  if (typeof body.watchlist_reminders === 'boolean') patch.watchlist_reminders = body.watchlist_reminders
  return setPrefs(user.id, patch)
})

// link "Non voglio più ricevere queste email": funziona senza login e risponde con una pagina HTML
route('GET', '/api/email/unsubscribe', ({ res, query }) => {
  const ok = unsubscribe(query.get('token') ?? '', query.get('kind') ?? 'all')
  const msg = ok ? 'Fatto: non riceverai più queste email.' : 'Link non valido.'
  res.writeHead(ok ? 200 : 400, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(`<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FilmInfo · Email</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#fafafa;font-family:Segoe UI,Roboto,Arial,sans-serif">
<div style="max-width:420px;margin:16px;padding:32px;border:1px solid #2e2e35;border-radius:28px;background:#111114;text-align:center">
<h1 style="margin:0 0 8px;font-size:24px">${msg}</h1>
<p style="color:#a1a1aa">Puoi riattivare le notifiche quando vuoi dal tuo profilo.</p>
<a href="/profilo" style="display:inline-block;margin-top:12px;padding:10px 18px;border-radius:999px;background:linear-gradient(90deg,#d946ef,#8b5cf6);color:#fff;font-weight:700;text-decoration:none">Vai al profilo</a>
</div></body></html>`)
})

/* ---------------- Dispatcher ---------------- */

export async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const extraHeaders: Record<string, string> = {}
  try {
    const method = req.method ?? 'GET'
    for (const r of routes) {
      const m = r.pattern.exec(url.pathname)
      if (!m || r.method !== method) continue
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]))
      const body = await r.handler({
        req,
        res,
        params,
        query: url.searchParams,
        setHeader: (k, v) => (extraHeaders[k] = v),
      })
      if (res.writableEnded) return // la route ha già risposto da sola (es. pagina HTML)
      return sendJson(res, 200, body, { 'cache-control': 'no-store', ...extraHeaders })
    }
    throw new HttpError(404, 'Endpoint non trovato')
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500
    const message = err instanceof HttpError ? err.message : 'Errore interno del server'
    if (status === 500) console.error(err)
    sendJson(res, status, { error: message })
  }
}
