import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { MediaItem } from '../lib/api'
import { useFetch } from '../lib/useFetch'
import { CardSkeleton, MediaCard } from '../components/MediaCard'
import { ErrorBox } from '../components/Section'
import { SearchIcon } from '../components/Icons'

export default function Search() {
  const [params] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  const navigate = useNavigate()
  const [input, setInput] = useState(q)
  const { data, error, loading } = useFetch<MediaItem[]>(q ? `/api/search?q=${encodeURIComponent(q)}` : null)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (input.trim()) navigate(`/cerca?q=${encodeURIComponent(input.trim())}`)
  }

  return (
    <div className="pt-10">
      <form onSubmit={submit} className="relative mx-auto max-w-2xl">
        <SearchIcon className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-white/40" />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoFocus
          placeholder="Cerca un film o una serie TV…"
          className="w-full rounded-full border border-white/15 bg-white/5 py-4 pl-14 pr-5 text-lg outline-none backdrop-blur-xl focus:border-violet-400/70 focus:ring-4 focus:ring-violet-500/20"
        />
      </form>
      <div className="mt-10">
        {q && <h1 className="mb-6 text-2xl font-black">Risultati per “{q}”</h1>}
        {error ? (
          <ErrorBox message={error} />
        ) : loading ? (
          <div className="flex flex-wrap gap-4">{Array.from({ length: 12 }, (_, i) => <CardSkeleton key={i} />)}</div>
        ) : data && data.length === 0 ? (
          <p className="text-white/55">Nessun risultato. <Link to="/" className="font-bold text-fuchsia-300">Torna alla home</Link></p>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
            {data?.map((m) => <MediaCard key={`${m.media_type}${m.id}`} item={m} className="!w-full" />)}
          </div>
        )}
      </div>
    </div>
  )
}
