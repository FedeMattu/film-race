// Classifica degli attori più popolari (dati TMDB) con variazione di posizione rispetto al giorno prima.
import { db } from '../database/db.ts'
import { HttpError } from './http.ts'
import { tmdb, type Raw } from './tmdb.ts'

export type Period = 'day' | 'week' | 'all'
export type GenderFilter = 'all' | 'male' | 'female'

const PAGES = 10 // 10 × 20 persone: dopo i filtri (solo attori, titoli noti) ne restano ~100
const MAX = 100
const MIN_VOTES = 100
const today = () => new Date().toISOString().slice(0, 10)

export function parsePeriod(v: string | null): Period {
  if (!v || v === 'day' || v === 'week' || v === 'all') return (v ?? 'week') as Period
  throw new HttpError(400, 'Periodo non valido (day | week | all)')
}
export function parseGender(v: string | null): GenderFilter {
  if (!v || v === 'all' || v === 'male' || v === 'female') return (v ?? 'all') as GenderFilter
  throw new HttpError(400, 'Filtro non valido (all | male | female)')
}

interface Actor {
  id: number
  name: string
  profile_path: string | null
  gender: number // 1 donna, 2 uomo (TMDB)
  popularity: number
  known_for: { id: number; media_type: 'movie' | 'tv'; title: string }[]
}

async function fetchActors(period: Period): Promise<Actor[]> {
  const path = period === 'all' ? '/person/popular' : `/trending/person/${period}`
  const pages = await Promise.all(Array.from({ length: PAGES }, (_, i) => tmdb(path, { page: i + 1 }, 60 * 60_000)))
  const seen = new Set<number>()
  const out: Actor[] = []
  for (const r of pages.flatMap((p) => (p.results ?? []) as Raw[])) {
    if (r.known_for_department !== 'Acting' || r.adult || seen.has(r.id)) continue
    // le liste di tendenza contengono anche interpreti di film erotici non marcati "adult":
    // tengo solo chi ha almeno un titolo noto (≥ MIN_VOTES voti) e nessun titolo per adulti
    const known = (r.known_for ?? []) as Raw[]
    if (known.some((k) => k.adult) || !known.some((k) => (k.vote_count ?? 0) >= MIN_VOTES)) continue
    seen.add(r.id)
    out.push({
      id: r.id,
      name: r.name,
      profile_path: r.profile_path ?? null,
      gender: r.gender ?? 0,
      popularity: Math.round((r.popularity ?? 0) * 10) / 10,
      known_for: ((r.known_for ?? []) as Raw[])
        .filter((k) => k.media_type === 'movie' || k.media_type === 'tv')
        .slice(0, 3)
        .map((k) => ({ id: k.id, media_type: k.media_type, title: k.title ?? k.name })),
    })
    if (out.length >= MAX) break
  }
  return out
}

/** Salva la classifica di oggi (una volta al giorno per periodo). */
async function snapshot(period: Period, actors: Actor[]) {
  const day = today()
  if (!actors.length || (await db.get('SELECT 1 FROM ranking_snapshots WHERE day = ? AND period = ? LIMIT 1', day, period))) return
  await db.batch([
    // un'unica INSERT con tutte le righe: online ogni istruzione è un viaggio fino al database
    {
      sql: `INSERT INTO ranking_snapshots (day, period, person_id, rank, gender) VALUES ${actors.map(() => '(?, ?, ?, ?, ?)').join(', ')} ON CONFLICT DO NOTHING`,
      args: actors.flatMap((a, i) => [day, period, a.id, i + 1, a.gender]),
    },
    // tengo solo le ultime 2 settimane
    { sql: 'DELETE FROM ranking_snapshots WHERE day < ?', args: [new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)] },
  ])
}

const matches = (gender: number, f: GenderFilter) => f === 'all' || (f === 'female' ? gender === 1 : gender === 2)

export async function getRanking(period: Period, gender: GenderFilter) {
  const actors = await fetchActors(period)
  await snapshot(period, actors)

  // classifica del giorno precedente più recente, filtrata e rinumerata come quella attuale
  const prevDay = (await db.get<{ d: string | null }>('SELECT MAX(day) AS d FROM ranking_snapshots WHERE period = ? AND day < ?', period, today()))?.d ?? null
  const prevRank = new Map<number, number>()
  if (prevDay) {
    const rows = await db.all<{ person_id: number; gender: number }>(
      'SELECT person_id, gender FROM ranking_snapshots WHERE day = ? AND period = ? ORDER BY rank',
      prevDay,
      period,
    )
    rows.filter((r) => matches(r.gender, gender)).forEach((r, i) => prevRank.set(r.person_id, i + 1))
  }

  const list = actors.filter((a) => matches(a.gender, gender))
  return {
    compared_to: prevDay, // null = primo giorno: niente frecce
    items: list.map((a, i) => {
      const rank = i + 1
      const prev = prevRank.get(a.id) ?? null
      return { ...a, rank, previous_rank: prev, change: prevDay ? (prev ? prev - rank : null) : 0 }
    }),
  }
}

/** Chiamata dal job orario: tiene aggiornate le fotografie anche nei giorni senza visite. */
export async function snapshotAll() {
  for (const p of ['day', 'week', 'all'] as const) await snapshot(p, await fetchActors(p))
}
