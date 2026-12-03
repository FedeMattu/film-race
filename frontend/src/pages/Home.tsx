import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { fmtNumber, fmtYear, img, mediaHref, type MediaItem, type Ranking, type TrailerItem } from '../lib/api'
import { useFetch } from '../lib/useFetch'
import { CardSkeleton, MediaCard, RatingRing } from '../components/MediaCard'
import { ErrorBox, Rail, Section, Tabs } from '../components/Section'
import { TrailerModal } from '../components/TrailerModal'
import { LiquidGlass } from '../components/LiquidGlass'
import { LikeButton } from '../components/LikeButton'
import { WatchlistButton } from '../components/WatchlistButton'
import { ActorRankCard } from '../components/ActorRank'
import { FilmIcon, PlayIcon, SparkIcon, TvIcon } from '../components/Icons'

function Hero() {
  const { data, error } = useFetch<MediaItem[]>('/api/home/hero')
  const totals = useFetch<{ movies: number; tv: number }>('/api/home/totals').data
  const [i, setI] = useState(0)
  const items = data ?? []
  const item = items[i]

  useEffect(() => {
    if (items.length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 7000)
    return () => clearInterval(t)
  }, [items.length])

  if (error) return <div className="pt-8"><ErrorBox message={error} /></div>

  return (
    <section className="relative mt-6 overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.03]">
      <div className="relative min-h-[24rem] sm:min-h-[30rem]">
        {items.map((m, idx) => (
          <img
            key={m.id}
            src={img(m.backdrop_path, 'w1280')!}
            alt=""
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${idx === i ? 'opacity-100' : 'opacity-0'}`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/75 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent sm:via-transparent" />

        <div className="relative flex min-h-[24rem] flex-col justify-end gap-4 p-5 sm:min-h-[30rem] sm:gap-5 sm:p-10">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-fuchsia-200 backdrop-blur-md">
              In tendenza oggi
            </span>
            {totals && (
              <>
                <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-bold backdrop-blur-md">
                  <FilmIcon width={14} height={14} className="text-violet-300" /> {fmtNumber(totals.movies)} film
                </span>
                <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-bold backdrop-blur-md">
                  <TvIcon width={14} height={14} className="text-cyan-300" /> {fmtNumber(totals.tv)} serie TV
                </span>
              </>
            )}
          </div>
          {item ? (
            <div key={item.id} className="max-w-2xl animate-[rise_.6s_ease]">
              <h1 className="text-3xl font-black leading-[1.05] tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,.6)] sm:text-6xl">{item.title}</h1>
              <div className="mt-3 flex items-center gap-3 text-sm text-white/70">
                <RatingRing value={item.vote_average} size={34} />
                <span>{item.media_type === 'movie' ? 'Film' : 'Serie TV'}</span>
                <span>·</span>
                <span>{fmtYear(item.date)}</span>
              </div>
              <p className="mt-3 line-clamp-2 text-sm text-white/80 sm:mt-4 sm:line-clamp-3 sm:text-base">{item.overview || 'Nessuna trama disponibile in italiano.'}</p>
              <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-6 sm:gap-3">
                <Link to={mediaHref(item)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-white/90 sm:px-6 sm:py-3 sm:text-base">
                  Scopri di più
                </Link>
                <LikeButton type={item.media_type} id={item.id} variant="pill" />
                <WatchlistButton type={item.media_type} id={item.id} variant="pill" />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-14 w-2/3 animate-pulse rounded-2xl bg-white/10" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-white/5" />
            </div>
          )}
          {items.length > 1 && (
            <div className="flex gap-2">
              {items.map((m, idx) => (
                <button
                  key={m.id}
                  onClick={() => setI(idx)}
                  aria-label={`Mostra ${m.title}`}
                  className={`h-1.5 rounded-full transition-all ${idx === i ? 'w-8 bg-gradient-to-r from-fuchsia-400 to-cyan-300' : 'w-3 bg-white/30 hover:bg-white/60'}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

interface GenreOption {
  slug: string
  label: string
  movie: boolean
  tv: boolean
}

/** Il genere attivo vive nell'URL (?genere=azione): si può condividere e "indietro" funziona. */
function GenreBar({ genres, value, onChange }: { genres: GenreOption[] | null; value: string | null; onChange: (slug: string | null) => void }) {
  // attivo: goccia colorata lucida (come la pillola dei selettori); inattivi: bollicine di vetro
  const chip = (active: boolean) =>
    `glass-chip shrink-0 snap-start whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${
      active
        ? 'glass-chip--active bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-500 text-white'
        : 'text-white/70 hover:text-white'
    }`
  return (
    <div className="-mx-1">
      <LiquidGlass className="liquid-glass--sm" radius={24} bezel={18} refraction={18} blur={1.5}>
        {/* su telefono una riga che scorre di lato invece di 6 righe di bottoni. Il contenitore la ritaglia
            con la stessa curva del vetro (1px dentro, così il bordo luminoso resta visibile) e la sfuma ai lati */}
        <div className="m-px overflow-hidden rounded-[23px] [mask-image:linear-gradient(to_right,transparent,#000_10px,#000_calc(100%-10px),transparent)] sm:overflow-visible sm:[mask-image:none]">
        <div className="no-scrollbar flex snap-x scroll-px-2 gap-2 overflow-x-auto p-2 sm:flex-wrap sm:overflow-visible" role="toolbar" aria-label="Filtra per genere">
          <button onClick={() => onChange(null)} aria-pressed={!value} className={chip(!value)}>
            Tutti i generi
          </button>
          {genres
            ? genres.map((g) => (
                <button key={g.slug} onClick={() => onChange(value === g.slug ? null : g.slug)} aria-pressed={value === g.slug} className={chip(value === g.slug)}>
                  {g.label}
                </button>
              ))
            : Array.from({ length: 10 }, (_, i) => <span key={i} className="h-9 w-24 shrink-0 animate-pulse rounded-full bg-white/5" />)}
        </div>
        </div>
      </LiquidGlass>
    </div>
  )
}

interface SectionProps {
  genre: GenreOption | null
}

const genreQs = (g: GenreOption | null) => (g ? `&genre=${g.slug}` : '')

function EmptyRail({ genre, type }: { genre: GenreOption | null; type: 'movie' | 'tv' | 'all' }) {
  const what = type === 'movie' ? 'film' : type === 'tv' ? 'serie TV' : 'titoli'
  const noCategory = genre && type === 'tv' && !genre.tv
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[.03] px-6 py-10 text-center text-white/55">
      {noCategory
        ? `TMDB non ha un genere “${genre.label}” per le serie TV.`
        : `Nessun ${what}${genre ? ` “${genre.label}”` : ''} da mostrare qui.`}
    </div>
  )
}

function LatestTrailers({ genre }: SectionProps) {
  const [type, setType] = useState<'movie' | 'tv'>('movie')
  const { data, error, loading } = useFetch<TrailerItem[]>(`/api/home/trailers?type=${type}${genreQs(genre)}`)
  const [hover, setHover] = useState<string | null>(null)
  const [playing, setPlaying] = useState<TrailerItem | null>(null)
  const bg = (data?.some((t) => t.backdrop_path === hover) ? hover : null) ?? data?.[0]?.backdrop_path ?? null
  const base = type === 'movie' ? 'Film in arrivo nelle sale' : 'Serie TV in onda adesso'

  return (
    <div className="relative -mx-4 overflow-hidden px-4 py-8 sm:-mx-8 sm:rounded-[2rem] sm:border sm:border-white/10 sm:px-8">
      {bg && (
        <img src={img(bg, 'w1280')!} alt="" className="absolute inset-0 -z-10 h-full w-full scale-110 object-cover opacity-40 blur-2xl transition-all duration-700" />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-violet-950/70 via-zinc-950/70 to-cyan-950/60" />
      <Section
        title="Ultimi trailer"
        icon={<span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-400"><PlayIcon width={16} height={16} /></span>}
        subtitle={genre ? `${base} · ${genre.label}` : base}
        glow="bg-rose-500/20"
        actions={
          <Tabs
            value={type}
            onChange={setType}
            accent="from-rose-500 to-orange-400"
            tabs={[{ value: 'movie', label: 'Film' }, { value: 'tv', label: 'Serie TV' }]}
          />
        }
      >
        {error ? (
          <ErrorBox message={error} />
        ) : data && !loading && data.length === 0 ? (
          <EmptyRail genre={genre} type={type} />
        ) : (
          <Rail>
            {loading || !data
              ? Array.from({ length: 4 }, (_, i) => <div key={i} className="aspect-video w-72 shrink-0 animate-pulse rounded-2xl border border-white/10 bg-white/5 sm:w-80" />)
              : data.map((t) => (
                  <div key={t.id} className="w-72 shrink-0 sm:w-80" onMouseEnter={() => setHover(t.backdrop_path)}>
                    <button
                      onClick={() => setPlaying(t)}
                      className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-white/15 transition-all duration-300 hover:-translate-y-1 hover:border-white/40 hover:shadow-[0_16px_40px_-12px] hover:shadow-rose-500/50"
                    >
                      <img src={img(t.backdrop_path, 'w780')!} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      <div className="absolute inset-0 bg-black/30 transition group-hover:bg-black/10" />
                      <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-white/15 backdrop-blur-md transition group-hover:scale-110 group-hover:bg-white/25">
                        <PlayIcon width={22} height={22} />
                      </span>
                    </button>
                    <Link to={mediaHref(t)} className="mt-2.5 block text-center hover:underline">
                      <p className="line-clamp-1 font-bold">{t.title}</p>
                      <p className="line-clamp-1 text-sm text-white/55">{t.trailer.name}</p>
                    </Link>
                  </div>
                ))}
          </Rail>
        )}
      </Section>
      {playing && <TrailerModal videoKey={playing.trailer.key} title={`${playing.title} — ${playing.trailer.name}`} onClose={() => setPlaying(null)} />}
    </div>
  )
}

function Popular({ genre }: SectionProps) {
  const [type, setType] = useState<'all' | 'movie' | 'tv'>('all')
  const { data, error, loading } = useFetch<MediaItem[]>(`/api/home/popular?type=${type}${genreQs(genre)}`)
  return (
    <Section
      title="Cosa è popolare"
      icon={<span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500"><SparkIcon width={18} height={18} /></span>}
      subtitle={genre ? `I titoli più popolari · ${genre.label}` : 'I titoli più visti della settimana'}
      glow="bg-fuchsia-600/20"
      actions={
        <Tabs
          value={type}
          onChange={setType}
          tabs={[{ value: 'all', label: 'Tutti' }, { value: 'movie', label: 'Film' }, { value: 'tv', label: 'Serie TV' }]}
        />
      }
    >
      {error ? (
        <ErrorBox message={error} />
      ) : data && !loading && data.length === 0 ? (
        <EmptyRail genre={genre} type={type} />
      ) : (
        <Rail>{loading || !data ? Array.from({ length: 7 }, (_, i) => <CardSkeleton key={i} />) : data.map((m) => <MediaCard key={`${m.media_type}${m.id}`} item={m} />)}</Rail>
      )}
    </Section>
  )
}

function FreeToWatch({ genre }: SectionProps) {
  const [type, setType] = useState<'movie' | 'tv'>('movie')
  const { data, error, loading } = useFetch<{ region: string; items: MediaItem[] }>(`/api/home/free?type=${type}${genreQs(genre)}`)
  const where = data ? ` in ${data.region === 'IT' ? 'Italia' : 'USA (pochi titoli gratuiti in Italia)'}` : ''
  return (
    <Section
      title="Visione gratuita"
      icon={<span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-sm font-black">€0</span>}
      subtitle={`Disponibili gratis o con pubblicità${where}${genre ? ` · ${genre.label}` : ''}`}
      glow="bg-emerald-500/15"
      actions={
        <Tabs
          value={type}
          onChange={setType}
          accent="from-emerald-400 to-cyan-500"
          tabs={[{ value: 'movie', label: 'Film' }, { value: 'tv', label: 'Serie TV' }]}
        />
      }
    >
      {error ? (
        <ErrorBox message={error} />
      ) : data && !loading && data.items.length === 0 ? (
        <EmptyRail genre={genre} type={type} />
      ) : (
        <Rail>{loading || !data ? Array.from({ length: 7 }, (_, i) => <CardSkeleton key={i} />) : data.items.map((m) => <MediaCard key={m.id} item={m} />)}</Rail>
      )}
    </Section>
  )
}

function TopActors() {
  const { data, error } = useFetch<Ranking>('/api/people/ranking?period=week')
  return (
    <Section
      title="Attori del momento"
      icon={<span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-base" aria-hidden>🏆</span>}
      subtitle="I più popolari di questa settimana"
      glow="bg-amber-500/15"
      actions={
        <Link to="/classifica" className="glass-chip rounded-full px-4 py-2 text-sm font-bold text-white/85 hover:text-white">
          Classifica completa →
        </Link>
      }
    >
      {error ? (
        <ErrorBox message={error} />
      ) : (
        <Rail>
          {data
            ? data.items.slice(0, 10).map((a) => <ActorRankCard key={a.id} actor={a} />)
            : Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="w-32 shrink-0">
                  <div className="aspect-square animate-pulse rounded-full bg-white/5" />
                  <div className="mx-auto mt-3 h-4 w-3/4 animate-pulse rounded bg-white/10" />
                </div>
              ))}
        </Rail>
      )}
    </Section>
  )
}

function SetupNotice() {
  return (
    <div className="mt-10 rounded-[2rem] border border-amber-300/30 bg-amber-400/10 p-8 backdrop-blur-xl">
      <h1 className="text-2xl font-black">Collega TMDB per iniziare</h1>
      <p className="mt-2 text-white/70">
        Crea il file <code className="rounded bg-black/40 px-1.5 py-0.5">.env.local</code> nella cartella del progetto con la tua chiave
        (API Key v3 oppure Read Access Token v4) e riavvia <code className="rounded bg-black/40 px-1.5 py-0.5">npm run dev</code>:
      </p>
      <pre className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-black/50 p-4 text-sm">TMDB_API_KEY=la_tua_chiave</pre>
    </div>
  )
}

export default function Home() {
  const status = useFetch<{ tmdb: boolean }>('/api/status').data
  const genres = useFetch<GenreOption[]>('/api/genres').data
  const [params, setParams] = useSearchParams()
  const slug = params.get('genere')
  const genre = genres?.find((g) => g.slug === slug) ?? null

  function setGenre(next: string | null) {
    setParams(next ? { genere: next } : {}, { replace: true, preventScrollReset: true })
  }

  if (status && !status.tmdb) return <SetupNotice />
  return (
    <div className="space-y-14">
      <Hero />
      <GenreBar genres={genres} value={genre?.slug ?? null} onChange={setGenre} />
      <LatestTrailers genre={genre} />
      <Popular genre={genre} />
      {!genre && <TopActors />}
      <FreeToWatch genre={genre} />
    </div>
  )
}
