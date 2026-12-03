import { Link } from 'react-router'
import { fmtYear, img, mediaHref, type MediaItem } from '../lib/api'
import { LikeButton } from './LikeButton'
import { WatchlistButton } from './WatchlistButton'
import { FilmIcon } from './Icons'

export function RatingRing({ value, size = 38 }: { value: number; size?: number }) {
  const pct = Math.round(value * 10)
  const color = pct >= 70 ? '#34d399' : pct >= 50 ? '#facc15' : pct > 0 ? '#f43f5e' : '#71717a'
  const r = size / 2 - 3
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid place-items-center rounded-full bg-black/70 backdrop-blur-md" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.12)" strokeWidth="3" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="3" fill="none" strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100} strokeLinecap="round" />
      </svg>
      <span className="text-[11px] font-bold">{pct ? `${pct}%` : 'NR'}</span>
    </div>
  )
}

export function MediaCard({ item, className = '', subtitle }: { item: MediaItem; className?: string; subtitle?: string }) {
  const poster = img(item.poster_path, 'w342')
  return (
    <Link to={mediaHref(item)} className={`group block w-40 shrink-0 sm:w-44 ${className}`}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-white/5 transition-all duration-300 group-hover:-translate-y-1 group-hover:border-violet-400/60 group-hover:shadow-[0_12px_40px_-12px] group-hover:shadow-violet-500/70">
        {poster ? (
          <img src={poster} alt={item.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="grid h-full w-full place-items-center text-white/30">
            <FilmIcon width={36} height={36} />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />
        <div className="absolute right-2 top-2 flex flex-col gap-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 [&:has([aria-pressed=true])]:opacity-100">
          <LikeButton type={item.media_type} id={item.id} />
          <WatchlistButton type={item.media_type} id={item.id} />
        </div>
        <div className="absolute bottom-2 left-2">
          <RatingRing value={item.vote_average} />
        </div>
        <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
          {item.media_type === 'movie' ? 'Film' : 'Serie'}
        </span>
      </div>
      <div className="mt-2.5 px-0.5">
        <p className="line-clamp-1 font-bold leading-tight">{item.title}</p>
        <p className="text-sm text-white/50">{item.date ? fmtYear(item.date) : 'In arrivo'}</p>
        {subtitle && <p className="line-clamp-1 text-sm text-fuchsia-200/70" title={subtitle}>{subtitle}</p>}
      </div>
    </Link>
  )
}

export function CardSkeleton() {
  return (
    <div className="w-40 shrink-0 sm:w-44">
      <div className="aspect-[2/3] animate-pulse rounded-2xl border border-white/10 bg-white/5" />
      <div className="mt-2.5 h-4 w-3/4 animate-pulse rounded bg-white/10" />
      <div className="mt-1.5 h-3 w-1/3 animate-pulse rounded bg-white/5" />
    </div>
  )
}
