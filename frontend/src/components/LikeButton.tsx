import { useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'
import type { MediaType } from '../lib/api'
import { HeartIcon } from './Icons'

interface Props {
  type: MediaType
  id: number
  variant?: 'icon' | 'pill'
  className?: string
}

export function LikeButton({ type, id, variant = 'icon', className = '' }: Props) {
  const { user, isLiked, toggleLike } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [pop, setPop] = useState(false)
  const liked = isLiked(type, id)

  async function onClick(e: MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!user) {
      navigate(`/accedi?next=${encodeURIComponent(location.pathname)}`)
      return
    }
    if (!liked) {
      setPop(true)
      setTimeout(() => setPop(false), 450)
    }
    try {
      await toggleLike(type, id)
    } catch {
      /* lo stato viene ripristinato dal contesto */
    }
  }

  if (variant === 'pill') {
    return (
      <button
        onClick={onClick}
        aria-pressed={liked}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-bold transition-all sm:px-5 sm:py-3 sm:text-base ${
          liked
            ? 'border-pink-400/60 bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-[0_0_30px_-6px] shadow-pink-500'
            : 'border-white/15 bg-white/5 text-white backdrop-blur-md hover:border-pink-400/60 hover:bg-pink-500/10'
        } ${className}`}
      >
        <HeartIcon filled={liked} className={pop ? 'animate-[pop_.45s_ease]' : ''} />
        {liked ? 'Visto · Mi piace' : 'Mi piace'}
      </button>
    )
  }

  return (
    <button
      onClick={onClick}
      aria-pressed={liked}
      aria-label={liked ? 'Rimuovi Mi piace' : 'Mi piace'}
      className={`grid h-9 w-9 place-items-center rounded-full border backdrop-blur-md transition-all ${
        liked
          ? 'border-pink-400/70 bg-pink-500/90 text-white shadow-[0_0_20px_-4px] shadow-pink-500'
          : 'border-white/20 bg-black/40 text-white/90 hover:border-pink-400/70 hover:text-pink-300'
      } ${className}`}
    >
      <HeartIcon filled={liked} width={17} height={17} className={pop ? 'animate-[pop_.45s_ease]' : ''} />
    </button>
  )
}
