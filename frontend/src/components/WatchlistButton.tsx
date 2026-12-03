import { useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'
import type { MediaType } from '../lib/api'
import { BookmarkIcon, CheckIcon } from './Icons'

interface Props {
  type: MediaType
  id: number
  variant?: 'icon' | 'pill'
  className?: string
}

/**
 * Aggiunge/toglie un titolo dalla watchlist ("da vedere").
 * Se l'utente l'ha già visto (Mi piace) non ha senso metterlo in watchlist:
 * l'icona sparisce e la pillola mostra "Già visto".
 */
export function WatchlistButton({ type, id, variant = 'icon', className = '' }: Props) {
  const { user, isInWatchlist, isLiked, toggleWatchlist } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [pop, setPop] = useState(false)
  const saved = isInWatchlist(type, id)
  const seen = isLiked(type, id)

  async function onClick(e: MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!user) {
      navigate(`/accedi?next=${encodeURIComponent(location.pathname)}`)
      return
    }
    if (!saved) {
      setPop(true)
      setTimeout(() => setPop(false), 450)
    }
    try {
      await toggleWatchlist(type, id)
    } catch {
      /* lo stato viene ripristinato dal contesto */
    }
  }

  if (variant === 'pill') {
    if (seen) {
      return (
        <span className={`inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-bold sm:px-5 sm:py-3 sm:text-base text-emerald-200 ${className}`}>
          <CheckIcon width={18} height={18} /> Già visto
        </span>
      )
    }
    return (
      <button
        onClick={onClick}
        aria-pressed={saved}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-bold transition-all sm:px-5 sm:py-3 sm:text-base ${
          saved
            ? 'border-amber-300/60 bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 shadow-[0_0_30px_-6px] shadow-amber-400'
            : 'border-white/15 bg-white/5 text-white backdrop-blur-md hover:border-amber-300/60 hover:bg-amber-400/10'
        } ${className}`}
      >
        <BookmarkIcon filled={saved} className={pop ? 'animate-[pop_.45s_ease]' : ''} />
        {saved ? 'Nella watchlist' : 'Da vedere'}
      </button>
    )
  }

  if (seen) return null
  return (
    <button
      onClick={onClick}
      aria-pressed={saved}
      aria-label={saved ? 'Togli dalla watchlist' : 'Aggiungi alla watchlist'}
      title={saved ? 'Togli dalla watchlist' : 'Da vedere'}
      className={`grid h-9 w-9 place-items-center rounded-full border backdrop-blur-md transition-all ${
        saved
          ? 'border-amber-300/70 bg-amber-400/90 text-zinc-950 shadow-[0_0_20px_-4px] shadow-amber-400'
          : 'border-white/20 bg-black/40 text-white/90 hover:border-amber-300/70 hover:text-amber-200'
      } ${className}`}
    >
      <BookmarkIcon filled={saved} width={16} height={16} className={pop ? 'animate-[pop_.45s_ease]' : ''} />
    </button>
  )
}
