import { HttpError } from './http.ts'

const BASE = 'https://api.themoviedb.org/3'
const cache = new Map<string, { exp: number; data: unknown }>()

type Params = Record<string, string | number | undefined>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Raw = any

export function tmdbConfigured(): boolean {
  return Boolean(process.env.TMDB_READ_TOKEN || process.env.TMDB_API_KEY)
}

export async function tmdb(p: string, params: Params = {}, ttlMs = 10 * 60_000): Promise<Raw> {
  const url = new URL(BASE + p)
  url.searchParams.set('language', 'it-IT')
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v))
  }

  const headers: Record<string, string> = { accept: 'application/json' }
  const key = process.env.TMDB_API_KEY?.trim()
  const token = process.env.TMDB_READ_TOKEN?.trim() || (key?.startsWith('eyJ') ? key : undefined)
  if (token) headers.authorization = `Bearer ${token}`
  else if (key) url.searchParams.set('api_key', key)
  else throw new HttpError(503, 'TMDB non configurato: imposta TMDB_API_KEY o TMDB_READ_TOKEN in .env.local')

  const cacheKey = url.toString()
  const hit = cache.get(cacheKey)
  if (hit && hit.exp > Date.now()) return hit.data

  const res = await fetch(url, { headers })
  if (!res.ok) {
    if (res.status === 401) throw new HttpError(502, 'Chiave TMDB non valida')
    if (res.status === 404) throw new HttpError(404, 'Contenuto non trovato')
    throw new HttpError(502, `Errore TMDB (${res.status})`)
  }
  const data = await res.json()
  cache.set(cacheKey, { exp: Date.now() + ttlMs, data })
  if (cache.size > 2000) cache.delete(cache.keys().next().value!)
  return data
}

export type MediaType = 'movie' | 'tv'

export interface MediaItem {
  id: number
  media_type: MediaType
  title: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  vote_average: number
  date: string | null
}

export function normalize(r: Raw, fallback?: MediaType): MediaItem | null {
  const type: string = r.media_type ?? fallback
  if (type !== 'movie' && type !== 'tv') return null
  return {
    id: r.id,
    media_type: type,
    title: r.title ?? r.name ?? 'Senza titolo',
    overview: r.overview ?? '',
    poster_path: r.poster_path ?? null,
    backdrop_path: r.backdrop_path ?? null,
    vote_average: Math.round((r.vote_average ?? 0) * 10) / 10,
    date: r.release_date || r.first_air_date || null,
  }
}

export function normalizeList(results: Raw[], fallback?: MediaType): MediaItem[] {
  return results.map((r) => normalize(r, fallback)).filter((x): x is MediaItem => x !== null)
}

/** Minuti totali di visione: durata del film, oppure episodi × durata media per le serie. */
export function runtimeMinutes(type: MediaType, d: Raw): number {
  if (type === 'movie') return d.runtime ?? 0
  const perEpisode: number =
    d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime ?? d.next_episode_to_air?.runtime ?? 45
  return perEpisode * (d.number_of_episodes ?? 0)
}

export function pickTrailer(videos: Raw[]): Raw | undefined {
  const yt = videos.filter((v) => v.site === 'YouTube')
  const score = (v: Raw) =>
    (v.type === 'Trailer' ? 4 : v.type === 'Teaser' ? 2 : 0) + (v.iso_639_1 === 'it' ? 2 : 0) + (v.official ? 1 : 0)
  return yt.sort((a, b) => score(b) - score(a))[0]
}
