import { Link } from 'react-router'
import { img, type RankedActor } from '../lib/api'

/** ▲3 / ▼2 / = / NUOVO rispetto alla classifica del giorno prima */
export function RankChange({ actor, size = 'md' }: { actor: RankedActor; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
  if (actor.change === null)
    return <span className={`rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 font-black uppercase tracking-wider text-white ${cls}`}>Nuovo</span>
  if (actor.change > 0)
    return (
      <span className={`inline-flex items-center gap-0.5 rounded-full bg-emerald-400/15 font-black text-emerald-300 ${cls}`} title={`Su di ${actor.change} posizioni`}>
        ▲{actor.change}
      </span>
    )
  if (actor.change < 0)
    return (
      <span className={`inline-flex items-center gap-0.5 rounded-full bg-rose-400/15 font-black text-rose-300 ${cls}`} title={`Giù di ${-actor.change} posizioni`}>
        ▼{-actor.change}
      </span>
    )
  return <span className={`rounded-full bg-white/10 font-black text-white/50 ${cls}`} title="Stessa posizione">=</span>
}

export const MEDALS = [
  { ring: 'from-amber-200 via-yellow-400 to-amber-600', text: 'text-amber-950', glow: 'shadow-amber-400/60', label: 'Oro' },
  { ring: 'from-slate-100 via-slate-300 to-slate-500', text: 'text-slate-900', glow: 'shadow-slate-300/50', label: 'Argento' },
  { ring: 'from-orange-300 via-amber-600 to-orange-800', text: 'text-orange-950', glow: 'shadow-orange-500/50', label: 'Bronzo' },
]

export function Portrait({ actor, className = '' }: { actor: RankedActor; className?: string }) {
  const photo = img(actor.profile_path, 'w185')
  return photo ? (
    <img src={photo} alt={actor.name} loading="lazy" className={`object-cover ${className}`} />
  ) : (
    <span className={`grid place-items-center bg-white/5 text-3xl font-black text-white/25 ${className}`}>{actor.name[0]}</span>
  )
}

/** Card rotonda con numero di posizione, usata nel carosello della home. */
export function ActorRankCard({ actor }: { actor: RankedActor }) {
  const medal = MEDALS[actor.rank - 1]
  return (
    <Link to={`/persona/${actor.id}`} className="group w-32 shrink-0 text-center">
      <div className="relative">
        <div
          className={`aspect-square overflow-hidden rounded-full p-[3px] transition-all duration-300 group-hover:-translate-y-1 ${
            medal ? `bg-gradient-to-br ${medal.ring} shadow-[0_10px_30px_-10px] ${medal.glow}` : 'bg-white/10 group-hover:bg-violet-400/60'
          }`}
        >
          <Portrait actor={actor} className="h-full w-full rounded-full transition-transform duration-500 group-hover:scale-105" />
        </div>
        <span
          className={`absolute -bottom-1 -left-1 grid h-9 min-w-9 place-items-center rounded-full border-2 border-zinc-950 px-1.5 text-sm font-black ${
            medal ? `bg-gradient-to-br ${medal.ring} ${medal.text}` : 'bg-zinc-800 text-white'
          }`}
        >
          {actor.rank}
        </span>
      </div>
      <p className="mt-3 line-clamp-1 text-sm font-bold group-hover:text-fuchsia-200">{actor.name}</p>
      <div className="mt-1 flex justify-center"><RankChange actor={actor} size="sm" /></div>
    </Link>
  )
}
