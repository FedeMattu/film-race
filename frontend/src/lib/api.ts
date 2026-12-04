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

export interface TrailerItem extends MediaItem {
  trailer: { key: string; name: string }
}

export interface Provider {
  provider_id: number
  provider_name: string
  logo_path: string
}

export interface MediaDetail extends MediaItem {
  tagline: string
  genres: string[]
  runtime_minutes: number
  episode_runtime: number | null
  seasons: number | null
  episodes: number | null
  status: string | null
  trailer: { key: string; name: string } | null
  cast: { id: number; name: string; character: string; profile_path: string | null }[]
  /** compositori della colonna sonora (da TMDB), al massimo 3 */
  composers: { id: number; name: string; profile_path: string | null; job: string }[]
  providers: { link: string; free: Provider[]; flatrate: Provider[]; rent: Provider[]; buy: Provider[] } | null
  recommendations: MediaItem[]
  liked: boolean
}

/** Luoghi da Wikidata: country è il paese quando il luogo non è già un paese */
export interface Place {
  name: string
  country: string | null
}
export interface Locations {
  filmed: Place[]
  setting: Place[]
}

export interface PersonCredit extends MediaItem {
  character: string
  episodes: number | null
  votes: number
}

export interface PersonDetail {
  id: number
  name: string
  biography: string
  birthday: string | null
  deathday: string | null
  place_of_birth: string | null
  known_for_department: string | null
  profile_path: string | null
  credits: PersonCredit[]
}

export interface RankedActor {
  id: number
  name: string
  profile_path: string | null
  gender: number
  popularity: number
  known_for: { id: number; media_type: MediaType; title: string }[]
  rank: number
  previous_rank: number | null
  /** posizioni guadagnate (+) o perse (−); null = nuovo ingresso */
  change: number | null
}

export interface Ranking {
  compared_to: string | null
  items: RankedActor[]
}

export interface User {
  id: number
  name: string
  email: string
  created_at: string
}

export interface Session {
  user: User | null
  likes: string[]
  minutes: number
  watchlist: string[]
}

export interface WatchlistItem {
  media_type: MediaType
  id: number
  title: string
  poster_path: string | null
  release_date: string | null
  runtime_minutes: number
  created_at: string
}

export interface LikedItem {
  media_type: MediaType
  id: number
  title: string
  poster_path: string | null
  runtime_minutes: number
  created_at: string
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init
  const res = await fetch(path, {
    ...rest,
    credentials: 'same-origin',
    headers: json !== undefined ? { 'content-type': 'application/json', ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Errore ${res.status}`)
  return data as T
}

export const img = (path: string | null, size: 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null

export const mediaHref = (m: { media_type: MediaType; id: number }) => `/${m.media_type === 'movie' ? 'film' : 'serie'}/${m.id}`

export function fmtMinutes(min: number): string {
  if (!min) return '0m'
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}

export const fmtYear = (d: string | null) => (d ? d.slice(0, 4) : '—')

export const fmtNumber = (n: number) => new Intl.NumberFormat('it-IT').format(n)
