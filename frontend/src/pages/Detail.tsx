import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { fmtMinutes, fmtYear, img, type Locations, type MediaDetail, type MediaType, type Place, type Provider } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useFetch } from '../lib/useFetch'
import { MediaCard, RatingRing } from '../components/MediaCard'
import { ErrorBox, Rail, Section } from '../components/Section'
import { LikeButton } from '../components/LikeButton'
import { WatchlistButton } from '../components/WatchlistButton'
import { TrailerModal } from '../components/TrailerModal'
import { ClockIcon, GlobeIcon, MusicIcon, PinIcon, PlayIcon } from '../components/Icons'

function ProviderRow({ label, list }: { label: string; list: Provider[] }) {
  if (!list.length) return null
  return (
    <div>
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/45">{label}</p>
      <div className="flex flex-wrap gap-2">
        {list.map((p) => (
          <img key={p.provider_id} src={img(p.logo_path, 'w185')!} alt={p.provider_name} title={p.provider_name} className="h-11 w-11 rounded-xl border border-white/10" />
        ))}
      </div>
    </div>
  )
}

function PlaceRow({ icon, label, places }: { icon: ReactNode; label: string; places: Place[] }) {
  if (!places.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="flex items-center gap-1.5 font-bold text-white/55">
        {icon} {label}
      </span>
      {places.map((p) => (
        <span key={p.name + (p.country ?? '')} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-bold text-white/85">
          {p.name}
          {p.country && <span className="font-medium text-white/45"> · {p.country}</span>}
        </span>
      ))}
    </div>
  )
}

/** Dove è stato girato e dove è ambientato (Wikidata): arriva dopo il resto della scheda e compare solo se c'è. */
function LocationRows({ type, id }: { type: MediaType; id: number }) {
  const { data } = useFetch<Locations>(`/api/media/${type}/${id}/locations`)
  if (!data || (!data.filmed.length && !data.setting.length)) return null
  return (
    <div className="mt-3 space-y-2 [animation:rise_.5s_ease]">
      <PlaceRow icon={<PinIcon width={16} height={16} className="text-cyan-300" />} label="Girato a" places={data.filmed} />
      <PlaceRow icon={<GlobeIcon width={16} height={16} className="text-amber-300" />} label="Ambientato a" places={data.setting} />
    </div>
  )
}

export default function Detail({ type }: { type: MediaType }) {
  const { id } = useParams()
  const { data: d, error } = useFetch<MediaDetail>(`/api/media/${type}/${id}`)
  const { user, isLiked } = useAuth()
  const [playing, setPlaying] = useState(false)

  if (error) return <div className="pt-10"><ErrorBox message={error} /></div>
  if (!d) return <div className="mt-6 h-[32rem] animate-pulse rounded-[2rem] border border-white/10 bg-white/5" />

  const liked = isLiked(d.media_type, d.id)
  const runtimeLabel =
    d.media_type === 'movie'
      ? fmtMinutes(d.runtime_minutes)
      : `${d.seasons ?? '?'} stagioni · ${d.episodes ?? '?'} episodi${d.episode_runtime ? ` · ${d.episode_runtime}m/ep` : ''}`

  return (
    <div className="space-y-14">
      <section className="relative mt-6 overflow-hidden rounded-[2rem] border border-white/10">
        {d.backdrop_path && <img src={img(d.backdrop_path, 'w1280')!} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-zinc-950/70 backdrop-blur-sm" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
        <div className="relative grid gap-8 p-6 sm:p-10 md:grid-cols-[260px_1fr]">
          <div className="mx-auto w-52 md:w-full">
            {d.poster_path ? (
              <img src={img(d.poster_path, 'w500')!} alt={d.title} className="w-full rounded-3xl border border-white/15 shadow-2xl" />
            ) : (
              <div className="aspect-[2/3] rounded-3xl border border-white/15 bg-white/5" />
            )}
          </div>
          <div className="flex flex-col justify-center">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-violet-200">
                {d.media_type === 'movie' ? 'Film' : 'Serie TV'}
              </span>
              {d.genres.map((g) => (
                <span key={g} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-white/75">{g}</span>
              ))}
            </div>
            <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-5xl">
              {d.title} <span className="font-medium text-white/45">({fmtYear(d.date)})</span>
            </h1>
            {d.tagline && <p className="mt-2 italic text-white/60">{d.tagline}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-2"><RatingRing value={d.vote_average} size={46} /><span className="font-bold text-white/70">Voto<br />utenti</span></div>
              <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-white/75"><ClockIcon width={16} height={16} />{runtimeLabel}</span>
            </div>
            {d.composers.length > 0 && (
              // chi ha scritto la colonna sonora: porta alla sua pagina con la filmografia musicale
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <span className="flex items-center gap-1.5 font-bold text-white/55">
                  <MusicIcon width={16} height={16} className="text-fuchsia-300" /> {d.composers[0]!.job}
                </span>
                {d.composers.map((c) => (
                  <Link
                    key={c.id}
                    to={`/persona/${c.id}`}
                    title={c.job}
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 font-bold text-white/85 transition hover:border-fuchsia-400/50 hover:text-fuchsia-100"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-fuchsia-500/40 to-violet-500/40 text-xs font-black">
                      {c.profile_path ? <img src={img(c.profile_path, 'w185')!} alt="" loading="lazy" className="h-full w-full object-cover" /> : c.name[0]}
                    </span>
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
            <LocationRows type={d.media_type} id={d.id} />
            <p className="mt-5 max-w-3xl leading-relaxed text-white/80">{d.overview || 'Nessuna trama disponibile in italiano.'}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <LikeButton type={d.media_type} id={d.id} variant="pill" />
              <WatchlistButton type={d.media_type} id={d.id} variant="pill" />
              {d.trailer && (
                <button onClick={() => setPlaying(true)} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-3 font-bold backdrop-blur-md transition hover:bg-white/10">
                  <PlayIcon width={16} height={16} /> Guarda il trailer
                </button>
              )}
            </div>
            <p className="mt-3 text-sm text-white/50">
              {user
                ? liked
                  ? `+${fmtMinutes(d.runtime_minutes)} nel tuo contatore di visione`
                  : `Metti Mi piace per aggiungere ${fmtMinutes(d.runtime_minutes)} al tuo contatore`
                : <><Link to="/accedi" className="font-bold text-fuchsia-300">Accedi</Link> per contare le ore di visione</>}
            </p>
          </div>
        </div>
      </section>

      {d.providers && (d.providers.free.length + d.providers.flatrate.length + d.providers.rent.length + d.providers.buy.length > 0) && (
        <Section title="Dove guardarlo" subtitle="In Italia · dati JustWatch via TMDB" glow="bg-cyan-500/15">
          <div className="flex flex-wrap gap-8 rounded-3xl border border-white/10 bg-white/[.04] p-6 backdrop-blur-xl">
            <ProviderRow label="Gratis" list={d.providers.free} />
            <ProviderRow label="In abbonamento" list={d.providers.flatrate} />
            <ProviderRow label="Noleggio" list={d.providers.rent} />
            <ProviderRow label="Acquisto" list={d.providers.buy} />
          </div>
        </Section>
      )}

      {d.cast.length > 0 && (
        <Section title="Cast principale" glow="bg-violet-600/15">
          <Rail>
            {d.cast.map((c) => (
              <Link key={c.id} to={`/persona/${c.id}`} className="group w-32 shrink-0 text-center">
                <div className="grid aspect-square place-items-center overflow-hidden rounded-full border border-white/10 bg-white/5 text-3xl font-black text-white/20 transition-all duration-300 group-hover:-translate-y-1 group-hover:border-violet-400/60 group-hover:shadow-[0_10px_30px_-10px] group-hover:shadow-violet-500/70">
                  {c.profile_path ? (
                    <img src={img(c.profile_path, 'w185')!} alt={c.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  ) : (
                    c.name[0]
                  )}
                </div>
                <p className="mt-2 line-clamp-1 text-sm font-bold group-hover:text-fuchsia-200">{c.name}</p>
                <p className="line-clamp-1 text-xs text-white/50">{c.character}</p>
              </Link>
            ))}
          </Rail>
        </Section>
      )}

      {d.recommendations.length > 0 && (
        <Section title="Ti potrebbe piacere" glow="bg-fuchsia-600/15">
          <Rail>{d.recommendations.map((m) => <MediaCard key={m.id} item={m} />)}</Rail>
        </Section>
      )}

      {playing && d.trailer && <TrailerModal videoKey={d.trailer.key} title={`${d.title} — ${d.trailer.name}`} onClose={() => setPlaying(false)} />}
    </div>
  )
}
