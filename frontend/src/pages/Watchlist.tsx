import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { api, fmtMinutes, fmtYear, img, mediaHref, type WatchlistItem } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ErrorBox, Tabs } from '../components/Section'
import { Pagination } from '../components/Pagination'
import { BookmarkIcon, CheckIcon, ClockIcon, FilmIcon, XIcon } from '../components/Icons'

const PAGE_SIZE = 18
type Filter = 'all' | 'movie' | 'tv'
type Sort = 'added' | 'release' | 'short'

const today = () => new Date().toISOString().slice(0, 10)

function releaseLabel(date: string | null) {
  if (!date) return 'Data da annunciare'
  if (date > today()) return `Esce il ${new Date(date).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}`
  return fmtYear(date)
}

export default function Watchlist() {
  const { user, ready, watchlist, toggleLike, toggleWatchlist } = useAuth()
  const [items, setItems] = useState<WatchlistItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('added')
  const [busy, setBusy] = useState<string | null>(null)
  const pageKey = `${filter}|${sort}`
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 })
  const topRef = useRef<HTMLElement>(null)

  // ricarico quando la watchlist cambia (anche da altre pagine o da un Mi piace)
  const wlKey = [...watchlist].sort().join(',')
  useEffect(() => {
    if (!user) return
    api<WatchlistItem[]>('/api/watchlist')
      .then(setItems)
      .catch((e: Error) => setError(e.message))
  }, [user, wlKey])

  const shown = useMemo(() => {
    const list = (items ?? []).filter((l) => filter === 'all' || l.media_type === filter)
    if (sort === 'release') {
      // prima quelli già usciti (più recenti in alto), poi quelli in arrivo
      return [...list].sort((a, b) => (b.release_date ?? '9999').localeCompare(a.release_date ?? '9999'))
    }
    if (sort === 'short') return [...list].sort((a, b) => (a.runtime_minutes || 9e9) - (b.runtime_minutes || 9e9))
    return list
  }, [items, filter, sort])

  if (!ready) return <div className="mt-10 h-64 animate-pulse rounded-[2rem] bg-white/5" />
  if (!user) return <Navigate to="/accedi?next=/watchlist" replace />

  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const page = pageState.key === pageKey ? Math.min(pageState.page, totalPages) : 1
  const pageItems = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const all = items ?? []
  const minutes = all.reduce((s, l) => s + l.runtime_minutes, 0)
  const upcoming = all.filter((l) => l.release_date && l.release_date > today()).length

  function goToPage(n: number) {
    setPageState({ key: pageKey, page: n })
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function act(l: WatchlistItem, what: 'seen' | 'remove') {
    const key = `${l.media_type}:${l.id}`
    setBusy(key)
    try {
      if (what === 'seen') await toggleLike(l.media_type, l.id) // visto → esce dalla watchlist
      else await toggleWatchlist(l.media_type, l.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-10 pt-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.04] p-6 backdrop-blur-2xl sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-amber-400/35 to-fuchsia-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950">
              <BookmarkIcon filled width={22} height={22} />
            </span>
            <h1 className="mt-4 text-4xl font-black tracking-tight">Da vedere</h1>
            <p className="mt-1 max-w-xl text-white/60">
              I film e le serie che vuoi vedere. Quando ne guardi uno, premi “Visto”: finisce tra i tuoi Mi piace e le ore entrano nel contatore.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-white/45">Titoli</p>
              <p className="text-2xl font-black">{all.length}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-white/45">Da recuperare</p>
              <p className="text-2xl font-black">{fmtMinutes(minutes)}</p>
            </div>
            {upcoming > 0 && (
              <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3">
                <p className="text-xs font-bold uppercase tracking-wider text-white/45">Non ancora usciti</p>
                <p className="text-2xl font-black">{upcoming}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section ref={topRef} className="scroll-mt-28">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <p className="text-sm text-white/50">
            {shown.length} titoli
            {totalPages > 1 && ` · ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, shown.length)}`}
          </p>
          <div className="flex flex-wrap gap-3">
            <Tabs value={filter} onChange={setFilter} accent="from-amber-400 to-orange-500" tabs={[{ value: 'all', label: 'Tutti' }, { value: 'movie', label: 'Film' }, { value: 'tv', label: 'Serie TV' }]} />
            <Tabs
              value={sort}
              onChange={setSort}
              accent="from-cyan-500 to-blue-500"
              tabs={[{ value: 'added', label: 'Aggiunti' }, { value: 'release', label: 'Uscita' }, { value: 'short', label: 'Più brevi' }]}
            />
          </div>
        </div>

        {error && <div className="mb-4"><ErrorBox message={error} /></div>}

        {!items ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[2/3] animate-pulse rounded-2xl bg-white/5" />)}
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[.03] p-10 text-center">
            <p className="text-lg font-bold">{all.length ? 'Nessun titolo in questa categoria' : 'La tua watchlist è vuota'}</p>
            <p className="mt-1 text-white/55">Premi il segnalibro su un film o una serie che vuoi vedere più avanti.</p>
            <Link to="/" className="mt-5 inline-block rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-2.5 font-bold text-zinc-950">Esplora</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {pageItems.map((l) => {
              const key = `${l.media_type}:${l.id}`
              const poster = img(l.poster_path)
              return (
                <div key={key} className={`group transition-opacity ${busy === key ? 'opacity-50' : ''}`}>
                  <Link to={mediaHref(l)} className="relative block aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-white/5 transition group-hover:border-amber-300/60">
                    {poster ? (
                      <img src={poster} alt={l.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    ) : (
                      <div className="grid h-full place-items-center text-white/30"><FilmIcon width={36} height={36} /></div>
                    )}
                    <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
                      {l.media_type === 'movie' ? 'Film' : 'Serie'}
                    </span>
                    {l.runtime_minutes > 0 && (
                      <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-xs font-bold backdrop-blur-md">
                        <ClockIcon width={13} height={13} /> {fmtMinutes(l.runtime_minutes)}
                      </span>
                    )}
                    <button
                      onClick={(e) => {
                        e.preventDefault()
                        act(l, 'remove')
                      }}
                      disabled={busy === key}
                      aria-label={`Togli ${l.title} dalla watchlist`}
                      title="Togli dalla watchlist"
                      className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-black/50 text-white/80 opacity-100 backdrop-blur-md transition hover:border-rose-400/70 hover:text-rose-200 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <XIcon width={15} height={15} />
                    </button>
                  </Link>
                  <p className="mt-2 line-clamp-1 font-bold">{l.title}</p>
                  <p className={`text-sm ${l.release_date && l.release_date > today() ? 'text-amber-200/80' : 'text-white/50'}`}>{releaseLabel(l.release_date)}</p>
                  <button
                    onClick={() => act(l, 'seen')}
                    disabled={busy === key}
                    className="glass-chip mt-2 flex w-full items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-bold text-emerald-200 hover:text-emerald-100"
                  >
                    <CheckIcon width={15} height={15} /> Visto
                  </button>
                </div>
              )
            })}
          </div>
        )}
        <Pagination page={page} total={totalPages} onChange={goToPage} />
      </section>
    </div>
  )
}
