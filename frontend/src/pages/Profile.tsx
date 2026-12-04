import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { api, fmtMinutes, img, mediaHref, type LikedItem, type User } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Avatar } from '../components/Layout'
import { ErrorBox, Tabs } from '../components/Section'
import { LikeButton } from '../components/LikeButton'
import { Pagination } from '../components/Pagination'
import { EmailPrefs } from '../components/EmailPrefs'
import { ClockIcon, FilmIcon, HeartIcon, TvIcon } from '../components/Icons'

const PAGE_SIZE = 18

function Stat({ label, value, hint, icon, gradient }: { label: string; value: string; hint?: string; icon: ReactNode; gradient: string }) {
  return (
    <div className="relative min-w-0 overflow-hidden rounded-3xl border border-white/10 bg-white/[.04] p-4 backdrop-blur-xl sm:p-5">
      <div className={`absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-40 blur-2xl ${gradient}`} />
      <span className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br sm:h-10 sm:w-10 ${gradient}`}>{icon}</span>
      <p className="mt-3 text-xs font-bold text-white/55 sm:mt-4 sm:text-sm">{label}</p>
      <p className="text-2xl font-black tracking-tight sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 line-clamp-2 text-xs text-white/45">{hint}</p>}
    </div>
  )
}

export default function Profile() {
  const { user, ready, likes: likedKeys, minutes, logout, setUser } = useAuth()
  const [items, setItems] = useState<LikedItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'movie' | 'tv'>('all')
  const [editing, setEditing] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  // la pagina torna a 1 quando cambia il filtro
  const [pageState, setPageState] = useState({ key: filter as string, page: 1 })
  const likesRef = useRef<HTMLElement>(null)
  // arrivo dal link "password dimenticata": confermo che la nuova password è attiva
  const passwordChanged = Boolean((useLocation().state as { passwordChanged?: boolean } | null)?.passwordChanged)

  // ricarica l'elenco quando cambiano i like (es. tolto un cuore da questa pagina)
  const likesKey = [...likedKeys].sort().join(',')
  useEffect(() => {
    if (!user) return
    api<{ likes: LikedItem[] }>('/api/profile')
      .then((d) => setItems(d.likes))
      .catch((e: Error) => setError(e.message))
  }, [user, likesKey])

  const stats = useMemo(() => {
    const list = items ?? []
    const movies = list.filter((l) => l.media_type === 'movie')
    const tv = list.filter((l) => l.media_type === 'tv')
    const sum = (a: LikedItem[]) => a.reduce((s, l) => s + l.runtime_minutes, 0)
    return { movies: movies.length, tv: tv.length, movieMin: sum(movies), tvMin: sum(tv) }
  }, [items])

  if (!ready) return <div className="mt-10 h-64 animate-pulse rounded-[2rem] bg-white/5" />
  if (!user) return <Navigate to="/accedi?next=/profilo" replace />

  async function saveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name') ?? '')
    try {
      const res = await api<{ user: User }>('/api/profile', { method: 'PATCH', json: { name } })
      setUser(res.user)
      setEditing(false)
      setNameError(null)
    } catch (err) {
      setNameError((err as Error).message)
    }
  }

  const hours = minutes / 60
  const shown = (items ?? []).filter((l) => filter === 'all' || l.media_type === filter)
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  // Math.min: se togli il cuore all'ultimo titolo dell'ultima pagina, torni alla precedente
  const page = pageState.key === filter ? Math.min(pageState.page, totalPages) : 1
  const pageItems = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  function goToPage(n: number) {
    setPageState({ key: filter, page: n })
    likesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const since = new Date(user.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })

  return (
    <div className="space-y-10 pt-8">
      {passwordChanged && (
        <p role="status" className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-5 py-3 text-sm font-bold text-emerald-200">
          Password aggiornata. Sei dentro, e gli altri dispositivi sono stati disconnessi.
        </p>
      )}
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.04] p-6 backdrop-blur-2xl sm:p-10">
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-fuchsia-500/40 to-cyan-400/30 blur-3xl" />
        {/* telefono: tutto in colonna e centrato; da sm in su: avatar, dati e "Esci" sulla stessa riga */}
        <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:gap-6 sm:text-left">
          <Avatar name={user.name} size={88} />
          <div className="w-full min-w-0 sm:flex-1">
            {editing ? (
              <form onSubmit={saveName} className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <input name="name" defaultValue={user.name} autoFocus minLength={2} maxLength={40} className="w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xl font-bold outline-none focus:border-violet-400/70 sm:w-auto" />
                <button className="rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 px-4 py-2 text-sm font-bold">Salva</button>
                <button type="button" onClick={() => setEditing(false)} className="rounded-full border border-white/15 px-4 py-2 text-sm font-bold text-white/70">Annulla</button>
                {nameError && <p className="w-full text-sm text-rose-300">{nameError}</p>}
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 sm:justify-start">
                <h1 className="break-words text-3xl font-black tracking-tight sm:text-4xl">{user.name}</h1>
                <button onClick={() => setEditing(true)} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-white/70 hover:text-white">Modifica</button>
              </div>
            )}
            <p className="mt-2 truncate text-white/60 sm:mt-1" title={user.email}>{user.email}</p>
            <p className="text-sm text-white/45">Iscritto da {since}</p>
          </div>
          <button onClick={() => logout()} className="w-full rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-bold text-white/80 transition hover:border-rose-400/60 hover:text-rose-200 sm:w-auto">
            Esci
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label="Ore di visione totali"
          value={`${hours.toLocaleString('it-IT', { maximumFractionDigits: 1 })} h`}
          hint={hours >= 24 ? `≈ ${(hours / 24).toLocaleString('it-IT', { maximumFractionDigits: 1 })} giorni di fila` : fmtMinutes(minutes)}
          icon={<ClockIcon />}
          gradient="from-fuchsia-500 to-violet-500"
        />
        <Stat label="Film visti" value={String(stats.movies)} hint={fmtMinutes(stats.movieMin)} icon={<FilmIcon />} gradient="from-violet-500 to-indigo-500" />
        <Stat label="Serie viste" value={String(stats.tv)} hint={fmtMinutes(stats.tvMin)} icon={<TvIcon />} gradient="from-cyan-400 to-blue-500" />
        <Stat label="Mi piace" value={String(likedKeys.size)} hint="Ogni Mi piace conta come visto" icon={<HeartIcon filled />} gradient="from-pink-500 to-rose-500" />
      </section>

      <section ref={likesRef} className="scroll-mt-28">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">I tuoi Mi piace</h2>
            <p className="text-sm text-white/50">
              {items && shown.length > 0 && (
                <>
                  {shown.length} titoli
                  {totalPages > 1 && ` · ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, shown.length)}`}
                  {' · '}
                </>
              )}
              Le ore si calcolano dalla durata del film, o da episodi × durata media per le serie.
            </p>
          </div>
          <Tabs value={filter} onChange={setFilter} tabs={[{ value: 'all', label: 'Tutti' }, { value: 'movie', label: 'Film' }, { value: 'tv', label: 'Serie TV' }]} />
        </div>
        {error ? (
          <ErrorBox message={error} />
        ) : !items ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[2/3] animate-pulse rounded-2xl bg-white/5" />)}
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[.03] p-10 text-center">
            <p className="text-lg font-bold">Nessun titolo ancora</p>
            <p className="mt-1 text-white/55">Metti ♥ ai film e alle serie che hai visto per far salire il contatore.</p>
            <Link to="/" className="mt-5 inline-block rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 px-5 py-2.5 font-bold">Esplora</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {pageItems.map((l) => (
              <Link key={`${l.media_type}${l.id}`} to={mediaHref(l)} className="group block">
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-white/5 transition group-hover:border-pink-400/60">
                  {l.poster_path && <img src={img(l.poster_path)!} alt={l.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                  <div className="absolute right-2 top-2"><LikeButton type={l.media_type} id={l.id} /></div>
                  <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-xs font-bold backdrop-blur-md">
                    <ClockIcon width={13} height={13} /> {fmtMinutes(l.runtime_minutes)}
                  </span>
                </div>
                <p className="mt-2 line-clamp-1 font-bold">{l.title}</p>
              </Link>
            ))}
          </div>
        )}
        <Pagination page={page} total={totalPages} onChange={goToPage} />
      </section>

      <EmailPrefs />
    </div>
  )
}
