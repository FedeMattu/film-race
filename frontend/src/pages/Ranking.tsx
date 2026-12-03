import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { type Ranking as RankingData, type RankedActor } from '../lib/api'
import { useFetch } from '../lib/useFetch'
import { ErrorBox, Tabs } from '../components/Section'
import { Pagination } from '../components/Pagination'
import { MEDALS, Portrait, RankChange } from '../components/ActorRank'
import { StarIcon } from '../components/Icons'

const PAGE_SIZE = 18
type Period = 'day' | 'week' | 'all'
type Gender = 'all' | 'female' | 'male'

const PERIOD_TEXT: Record<Period, string> = {
  day: 'Chi è più cercato oggi su TMDB',
  week: 'Chi è più cercato questa settimana su TMDB',
  all: 'La popolarità complessiva su TMDB',
}

function KnownFor({ actor }: { actor: RankedActor }) {
  if (!actor.known_for.length) return null
  // testo semplice: la riga intera è già un link alla pagina dell'attore
  return <p className="line-clamp-1 text-sm text-white/50">{actor.known_for.map((k) => k.title).join(' · ')}</p>
}

/** Podio: secondo a sinistra, primo al centro (più alto), terzo a destra. */
function Podium({ top }: { top: RankedActor[] }) {
  const order = [top[1], top[0], top[2]].filter(Boolean) as RankedActor[]
  const step = { 1: 'h-28 sm:h-36', 2: 'h-20 sm:h-24', 3: 'h-14 sm:h-16' } as Record<number, string>
  return (
    <div className="grid grid-cols-3 items-end gap-3 sm:gap-6">
      {order.map((a) => {
        const m = MEDALS[a.rank - 1]!
        const first = a.rank === 1
        return (
          <div key={a.id} className="flex min-w-0 flex-col items-center text-center [animation:rise_.5s_ease-out_both]" style={{ animationDelay: `${(a.rank - 1) * 90}ms` }}>
            <Link to={`/persona/${a.id}`} className="group flex w-full flex-col items-center">
              {first && <span className="mb-1 text-2xl drop-shadow-[0_0_12px_rgba(251,191,36,.8)]" aria-hidden>👑</span>}
              <div className={`rounded-full bg-gradient-to-br p-1 shadow-[0_14px_40px_-12px] transition-transform duration-300 group-hover:-translate-y-1 ${m.ring} ${m.glow} ${first ? 'w-28 sm:w-40' : 'w-20 sm:w-32'}`}>
                <Portrait actor={a} className="aspect-square w-full rounded-full" />
              </div>
              <p className={`mt-3 line-clamp-2 font-black leading-tight group-hover:text-fuchsia-200 ${first ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'}`}>{a.name}</p>
            </Link>
            <div className="mt-1.5 flex items-center gap-1.5">
              <RankChange actor={a} size="sm" />
            </div>
            <div className={`relative mt-3 grid w-full place-items-start justify-center overflow-hidden rounded-t-3xl border border-b-0 border-white/15 bg-white/[.06] pt-3 backdrop-blur-xl ${step[a.rank]}`}>
              <span className={`bg-gradient-to-b bg-clip-text text-4xl font-black text-transparent sm:text-5xl ${m.ring}`}>{a.rank}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Row({ actor }: { actor: RankedActor }) {
  return (
    <li className="[animation:fade_.35s_ease-out_both]">
      <Link
        to={`/persona/${actor.id}`}
        className="group flex items-center gap-4 rounded-3xl border border-white/10 bg-white/[.04] p-3 pr-5 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-violet-400/50 hover:bg-white/[.07]"
      >
        <span className="w-10 shrink-0 text-center text-2xl font-black tabular-nums text-white/80">{actor.rank}</span>
        <Portrait actor={actor} className="h-16 w-16 shrink-0 rounded-2xl border border-white/10" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-1 font-bold group-hover:text-fuchsia-200">{actor.name}</p>
          <KnownFor actor={actor} />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <RankChange actor={actor} />
          <span className="hidden items-center gap-1 text-xs text-white/40 sm:flex" title="Indice di popolarità TMDB">
            <StarIcon width={12} height={12} /> {actor.popularity.toLocaleString('it-IT')}
          </span>
        </div>
      </Link>
    </li>
  )
}

export default function Ranking() {
  const [period, setPeriod] = useState<Period>('week')
  const [gender, setGender] = useState<Gender>('all')
  const { data, error, loading } = useFetch<RankingData>(`/api/people/ranking?period=${period}&gender=${gender}`)
  const pageKey = `${period}|${gender}`
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 })
  const listRef = useRef<HTMLDivElement>(null)

  const items = data?.items ?? []
  // il podio sta solo in prima pagina; le pagine successive partono dal 4°
  const rest = items.slice(3)
  const totalPages = Math.max(1, Math.ceil(rest.length / PAGE_SIZE))
  const page = pageState.key === pageKey ? Math.min(pageState.page, totalPages) : 1
  const pageItems = rest.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function goToPage(n: number) {
    setPageState({ key: pageKey, page: n })
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const since = data?.compared_to
    ? `Frecce rispetto al ${new Date(data.compared_to + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`
    : 'Le frecce ▲▼ compariranno da domani, confrontando con la classifica di oggi'

  return (
    <div className="space-y-10 pt-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.04] p-6 backdrop-blur-2xl sm:p-10">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-gradient-to-br from-amber-400/30 to-fuchsia-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="text-4xl font-black tracking-tight">Classifica attori</h1>
            <p className="mt-1 text-white/60">{PERIOD_TEXT[period]}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Tabs value={period} onChange={setPeriod} accent="from-amber-400 to-orange-500" tabs={[{ value: 'day', label: 'Oggi' }, { value: 'week', label: 'Settimana' }, { value: 'all', label: 'Di sempre' }]} />
            <Tabs value={gender} onChange={setGender} tabs={[{ value: 'all', label: 'Tutti' }, { value: 'female', label: 'Attrici' }, { value: 'male', label: 'Attori' }]} />
          </div>
        </div>

        <div className="relative mt-10">
          {error ? (
            <ErrorBox message={error} />
          ) : loading || !data ? (
            <div className="grid grid-cols-3 items-end gap-6">
              {[24, 36, 16].map((h, i) => (
                <div key={i} className="flex flex-col items-center gap-3">
                  <div className={`aspect-square animate-pulse rounded-full bg-white/10 ${i === 1 ? 'w-28 sm:w-40' : 'w-20 sm:w-32'}`} />
                  <div className="w-full animate-pulse rounded-t-3xl bg-white/5" style={{ height: h * 4 }} />
                </div>
              ))}
            </div>
          ) : items.length ? (
            <Podium key={pageKey} top={items.slice(0, 3)} />
          ) : (
            <p className="text-white/55">Nessun risultato.</p>
          )}
        </div>
      </section>

      <div ref={listRef} className="scroll-mt-28">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-white/50">
            {rest.length > 0 && `Posizioni ${pageItems[0]?.rank ?? 4}–${pageItems.at(-1)?.rank ?? 4} di ${items.length}`}
          </p>
          <p className="text-xs text-white/40">{since}</p>
        </div>
        {loading || !data ? (
          <div className="grid gap-3 lg:grid-cols-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[88px] animate-pulse rounded-3xl bg-white/5" />)}</div>
        ) : (
          <ol key={`${pageKey}|${page}`} className="grid gap-3 lg:grid-cols-2">
            {pageItems.map((a) => <Row key={a.id} actor={a} />)}
          </ol>
        )}
        <Pagination page={page} total={totalPages} onChange={goToPage} />
        <p className="mt-6 text-center text-xs text-white/35">
          La popolarità è calcolata da TMDB in base a visite, ricerche e attività sul suo sito: misura chi è “del momento”, non incassi o premi.
        </p>
      </div>
    </div>
  )
}
