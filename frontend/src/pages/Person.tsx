import { useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { img, type PersonDetail } from '../lib/api'
import { useFetch } from '../lib/useFetch'
import { MediaCard } from '../components/MediaCard'
import { ErrorBox, Tabs } from '../components/Section'
import { Pagination } from '../components/Pagination'
import { FilmIcon, TvIcon } from '../components/Icons'

type Filter = 'movie' | 'tv' | 'all'
type Sort = 'recent' | 'rating'

const PAGE_SIZE = 18

// reparti di TMDB in italiano
const DEPARTMENTS: Record<string, string> = { Acting: 'Recitazione', Sound: 'Musica', Directing: 'Regia', Writing: 'Sceneggiatura', Production: 'Produzione', Camera: 'Fotografia', Editing: 'Montaggio', Art: 'Scenografia', 'Costume & Make-Up': 'Costumi e trucco', 'Visual Effects': 'Effetti visivi', Crew: 'Troupe', Lighting: 'Luci' }

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
}

function age(birthday: string, until?: string | null) {
  const b = new Date(birthday)
  const e = until ? new Date(until) : new Date()
  let a = e.getFullYear() - b.getFullYear()
  if (e.getMonth() < b.getMonth() || (e.getMonth() === b.getMonth() && e.getDate() < b.getDate())) a--
  return a
}

export default function Person() {
  const { id } = useParams()
  const { data: p, error } = useFetch<PersonDetail>(`/api/person/${id}`)
  const [filter, setFilter] = useState<Filter>('movie')
  const [sort, setSort] = useState<Sort>('recent')
  const [bioOpen, setBioOpen] = useState(false)

  const counts = useMemo(() => {
    const c = p?.credits ?? []
    return { movie: c.filter((x) => x.media_type === 'movie').length, tv: c.filter((x) => x.media_type === 'tv').length }
  }, [p])

  // se non ha film ma ha serie, parto dalle serie
  const effective: Filter = filter === 'movie' && p && counts.movie === 0 && counts.tv > 0 ? 'tv' : filter

  const shown = useMemo(() => {
    const list = (p?.credits ?? []).filter((c) => effective === 'all' || c.media_type === effective)
    // media pesata: pochi voti → il punteggio tende a 6.5, così un 10 con 1 voto non finisce in cima
    const weighted = (c: { vote_average: number; votes: number }) => (c.votes * c.vote_average + 300 * 6.5) / (c.votes + 300)
    return sort === 'rating' ? [...list].sort((a, b) => weighted(b) - weighted(a)) : list
  }, [p, effective, sort])

  // la pagina torna a 1 quando cambiano persona, filtro o ordinamento
  const pageKey = `${id}|${effective}|${sort}`
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 })
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const page = pageState.key === pageKey ? Math.min(pageState.page, totalPages) : 1
  const pageItems = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const filmographyRef = useRef<HTMLElement>(null)

  function goToPage(n: number) {
    setPageState({ key: pageKey, page: n })
    filmographyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (error) return <div className="pt-10"><ErrorBox message={error} /></div>
  if (!p) return <div className="mt-6 h-[28rem] animate-pulse rounded-[2rem] border border-white/10 bg-white/5" />

  const photo = img(p.profile_path, 'w500')
  const longBio = p.biography.length > 600

  return (
    <div className="space-y-12">
      <section className="relative mt-6 overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.04] p-6 backdrop-blur-2xl sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gradient-to-br from-fuchsia-500/35 to-cyan-400/25 blur-3xl" />
        <div className="relative grid gap-8 md:grid-cols-[240px_1fr]">
          <div className="mx-auto w-48 md:w-full">
            {photo ? (
              <img src={photo} alt={p.name} className="aspect-[2/3] w-full rounded-3xl border border-white/15 object-cover shadow-2xl" />
            ) : (
              <div className="grid aspect-[2/3] place-items-center rounded-3xl border border-white/15 bg-white/5 text-6xl font-black text-white/20">
                {p.name[0]}
              </div>
            )}
          </div>
          <div className="min-w-0">
            {p.known_for_department && (
              <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-violet-200">
                {DEPARTMENTS[p.known_for_department] ?? p.known_for_department}
              </span>
            )}
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">{p.name}</h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/60">
              {p.birthday && (
                <span>
                  Nato il {fmtDate(p.birthday)}
                  {!p.deathday && ` (${age(p.birthday)} anni)`}
                </span>
              )}
              {p.deathday && <span>Morto il {fmtDate(p.deathday)}{p.birthday && ` (${age(p.birthday, p.deathday)} anni)`}</span>}
              {p.place_of_birth && <span>{p.place_of_birth}</span>}
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <span className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm">
                <FilmIcon width={18} height={18} className="text-violet-300" /> <b className="text-lg">{counts.movie}</b> film
              </span>
              <span className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm">
                <TvIcon width={18} height={18} className="text-cyan-300" /> <b className="text-lg">{counts.tv}</b> serie TV
              </span>
            </div>
            {p.biography ? (
              <div className="mt-6 max-w-3xl">
                <p className={`whitespace-pre-line leading-relaxed text-white/75 ${longBio && !bioOpen ? 'line-clamp-6' : ''}`}>{p.biography}</p>
                {longBio && (
                  <button onClick={() => setBioOpen((o) => !o)} className="mt-2 text-sm font-bold text-fuchsia-300 hover:text-fuchsia-200">
                    {bioOpen ? 'Mostra meno' : 'Leggi tutto'}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-6 text-white/45">Nessuna biografia disponibile.</p>
            )}
          </div>
        </div>
      </section>

      <section ref={filmographyRef} className="scroll-mt-28">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Filmografia</h2>
            <p className="text-sm text-white/50">
              {shown.length} titoli
              {totalPages > 1 && ` · ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, shown.length)}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Tabs
              value={effective}
              onChange={setFilter}
              tabs={[
                { value: 'movie', label: `Film (${counts.movie})` },
                { value: 'tv', label: `Serie TV (${counts.tv})` },
                { value: 'all', label: 'Tutti' },
              ]}
            />
            <Tabs
              value={sort}
              onChange={setSort}
              accent="from-cyan-500 to-blue-500"
              tabs={[
                { value: 'recent', label: 'Più recenti' },
                { value: 'rating', label: 'Più votati' },
              ]}
            />
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-white/55">Nessun titolo in questa categoria.</p>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 pt-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {pageItems.map((c) => (
              <MediaCard
                key={`${c.media_type}${c.id}`}
                item={c}
                className="!w-full"
                subtitle={c.character ? `${c.character}${c.episodes ? ` · ${c.episodes} ep.` : ''}` : undefined}
              />
            ))}
          </div>
        )}
        <Pagination page={page} total={totalPages} onChange={goToPage} />
      </section>
    </div>
  )
}
