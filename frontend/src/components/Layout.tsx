import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import gsap from 'gsap'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../lib/auth'
import { api, fmtMinutes, fmtYear, img } from '../lib/api'
import { BookmarkIcon, ClockIcon, FilmIcon, HomeIcon, SearchIcon, TrophyIcon, UserIcon } from './Icons'
import { LiquidGlass } from './LiquidGlass'

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500 via-violet-500 to-cyan-400 font-black text-white ring-2 ring-white/20"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2 text-lg font-black tracking-tight sm:text-xl">
      <img src="/logo.svg" alt="" width={40} height={40} className="h-9 w-9 drop-shadow-[0_0_14px_rgba(179,0,255,.45)] sm:h-10 sm:w-10" />
      <span className="bg-gradient-to-r from-white via-fuchsia-200 to-cyan-200 bg-clip-text text-transparent">FilmInfo</span>
    </Link>
  )
}

type Suggestion = {
  kind: 'movie' | 'tv' | 'person'
  id: number
  title: string
  image: string | null
  date?: string | null
  vote?: number
  subtitle?: string
}

const suggestHref = (s: Suggestion) => (s.kind === 'person' ? `/persona/${s.id}` : s.kind === 'movie' ? `/film/${s.id}` : `/serie/${s.id}`)

/** evidenzia la parte del titolo che corrisponde a quanto scritto */
function Highlight({ text, q }: { text: string; q: string }) {
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (!q || i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <span className="text-fuchsia-200">{text.slice(i, i + q.length)}</span>
      {text.slice(i + q.length)}
    </>
  )
}

function SearchBox() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [result, setResult] = useState<{ q: string; items: Suggestion[] } | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const boxRef = useRef<HTMLFormElement>(null)
  const term = q.trim()

  // debounce + annullo la richiesta precedente se si continua a scrivere
  useEffect(() => {
    if (term.length < 2) return
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      api<Suggestion[]>(`/api/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((items) => {
          setResult({ q: term, items })
          setActive(-1)
        })
        .catch(() => {})
    }, 220)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [term])

  // tengo visibile la voce evidenziata con le frecce
  useEffect(() => {
    if (active >= 0) document.getElementById(`sugg-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  // chiudo cliccando fuori
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])

  const items = term.length >= 2 && result ? result.items : []
  const loading = term.length >= 2 && result?.q !== term
  const show = open && term.length >= 2 && (items.length > 0 || !loading)

  function go(href: string) {
    setOpen(false)
    if (!href.startsWith('/cerca')) setQ('') // aperto un risultato: svuoto il campo
    navigate(href)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (active >= 0 && items[active]) return go(suggestHref(items[active]))
    if (term) go(`/cerca?q=${encodeURIComponent(term)}`)
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') return setOpen(false)
    if (!items.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => (a + 1) % items.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1))
    }
  }

  return (
    <form ref={boxRef} onSubmit={submit} className="relative w-full max-w-md" role="search">
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" width={18} height={18} />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        placeholder="Cerca film e serie TV…"
        aria-label="Cerca"
        role="combobox"
        aria-expanded={show}
        aria-controls="search-suggestions"
        aria-activedescendant={active >= 0 ? `sugg-${active}` : undefined}
        autoComplete="off"
        className="w-full rounded-full border border-white/25 bg-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,.12)] hover:border-white/35 py-2.5 pl-10 pr-10 text-sm outline-none transition placeholder:text-white/40 focus:border-violet-400/70 focus:bg-white/10 focus:ring-4 focus:ring-violet-500/20"
      />
      {loading && open && (
        <span className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-white/20 border-t-violet-300" />
      )}

      {show && (
        <div
          id="search-suggestions"
          role="listbox"
          className="absolute inset-x-0 top-[calc(100%+10px)] z-50 overflow-hidden max-h-[min(70vh,34rem)] overflow-y-auto no-scrollbar rounded-3xl border border-white/15 bg-zinc-950/95 p-1.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,.8),inset_0_1px_0_rgba(255,255,255,.1)] backdrop-blur-2xl backdrop-saturate-150 [animation:chip-drop_.18s_ease-out]"
        >
          {items.length === 0 ? (
            <p className="px-4 py-5 text-center text-sm text-white/50">Nessun risultato per “{term}”</p>
          ) : (
            <>
              {items.map((s, i) => {
                const poster = img(s.image, 'w185')
                return (
                  <Link
                    key={`${s.kind}:${s.id}`}
                    id={`sugg-${i}`}
                    role="option"
                    aria-selected={i === active}
                    to={suggestHref(s)}
                    onClick={() => {
                      setOpen(false)
                      setQ('')
                    }}
                    onMouseEnter={() => setActive(i)}
                    className={`flex items-center gap-3 rounded-2xl px-2.5 py-2 transition ${i === active ? 'bg-white/10' : ''}`}
                  >
                    <span className={`grid h-14 w-10 shrink-0 place-items-center overflow-hidden border border-white/10 bg-white/5 text-white/30 ${s.kind === 'person' ? 'h-10 rounded-full' : 'rounded-lg'}`}>
                      {poster ? <img src={poster} alt="" loading="lazy" className="h-full w-full object-cover" /> : s.kind === 'person' ? <span className="text-sm font-black">{s.title[0]}</span> : <FilmIcon width={16} height={16} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold"><Highlight text={s.title} q={term} /></span>
                      <span className="flex items-center gap-2 text-xs text-white/50">
                        <span className={`rounded-full px-1.5 py-px text-[10px] font-bold uppercase tracking-wider ${s.kind === 'movie' ? 'bg-violet-500/20 text-violet-200' : s.kind === 'tv' ? 'bg-cyan-500/20 text-cyan-200' : 'bg-fuchsia-500/20 text-fuchsia-200'}`}>
                          {s.kind === 'movie' ? 'Film' : s.kind === 'tv' ? 'Serie' : 'Persona'}
                        </span>
                        {s.kind === 'person' ? s.subtitle : s.date ? fmtYear(s.date) : 'In arrivo'}
                        {s.vote ? <span className="text-amber-200/80">★ {s.vote.toFixed(1)}</span> : null}
                      </span>
                    </span>
                  </Link>
                )
              })}
              <button type="submit" onMouseEnter={() => setActive(-1)} className="sticky -bottom-1.5 mt-1 flex w-full items-center justify-center gap-2 rounded-b-2xl border-t border-white/10 bg-zinc-950 px-3 py-2.5 text-sm font-bold text-violet-200 transition hover:bg-zinc-900">
                <SearchIcon width={15} height={15} /> Tutti i risultati per “{term}”
              </button>
            </>
          )}
        </div>
      )}
    </form>
  )
}

function Navbar() {
  const { user, minutes, ready, watchlist } = useAuth()
  const { pathname, search } = useLocation()
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3.5 py-2 text-sm font-bold transition ${isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:text-white'}`
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <LiquidGlass className="mx-auto max-w-7xl">
      <nav className="flex items-center gap-3 py-2 pl-3 pr-2 sm:gap-6 sm:pl-4">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          <NavLink to="/classifica" className={link}>Classifica</NavLink>
          {user && (
            <>
              <NavLink to="/profilo" className={link}>Profilo</NavLink>
              <NavLink to="/watchlist" className={(s) => `${link(s)} flex items-center gap-1.5`}>
                Da vedere
                {watchlist.size > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-1.5 text-[11px] font-black text-zinc-950">{watchlist.size}</span>
                )}
              </NavLink>
            </>
          )}
        </div>
        <div className="hidden flex-1 justify-center sm:flex">
          {/* rimonta il campo quando cambia pagina: vuoto fuori da /cerca, con la query dentro /cerca */}
          <SearchBox key={pathname === '/cerca' ? search : 'empty'} />
        </div>
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2 sm:ml-0">
          {!ready ? (
            <div className="h-10 w-24 animate-pulse rounded-full bg-white/5 sm:w-28" />
          ) : user ? (
            <Link to="/profilo" className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-3 pr-1 transition hover:border-violet-400/50">
              <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-bold text-cyan-200" title="Ore di visione">
                <ClockIcon width={16} height={16} />
                {fmtMinutes(minutes)}
              </span>
              <Avatar name={user.name} size={32} />
            </Link>
          ) : (
            <>
              {/* su mobile "Accedi" è nella barra in basso: in alto resta solo Registrati */}
              <Link to="/accedi" className="hidden rounded-full px-4 py-2 text-sm font-bold text-white/80 hover:text-white sm:block">Accedi</Link>
              <Link to="/registrati" className="whitespace-nowrap rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 px-4 py-2 text-sm font-bold shadow-[0_0_24px_-6px] shadow-fuchsia-500 transition hover:brightness-110">
                Registrati
              </Link>
            </>
          )}
        </div>
      </nav>
      </LiquidGlass>
    </header>
  )
}

/**
 * Barra in basso su telefono (sotto md): le voci della navbar sono a portata di pollice.
 * La "pillola" della voce attiva è un unico elemento che GSAP fa scorrere da una voce all'altra.
 */
function TabBar() {
  const { user, watchlist } = useAuth()
  const { pathname } = useLocation()
  const barRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const shown = useRef(false) // la pillola è già visibile? (se no, compare sul posto senza scorrere)

  useLayoutEffect(() => {
    const bar = barRef.current
    const pill = pillRef.current
    if (!bar || !pill) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const place = (animate: boolean) => {
      const active = bar.querySelector<HTMLElement>('[aria-current="page"]')
      if (!active) {
        // pagina senza voce (es. un film): la pillola sparisce
        gsap.to(pill, { autoAlpha: 0, scale: 0.85, duration: 0.2, overwrite: true })
        shown.current = false
        return
      }
      const to = { x: active.offsetLeft, width: active.offsetWidth }
      if (!animate || reduce || !shown.current) {
        gsap.set(pill, { ...to, scale: 1 })
        gsap.to(pill, { autoAlpha: 1, duration: reduce ? 0 : 0.25, overwrite: 'auto' })
      } else {
        // stesso movimento dei selettori (Oggi / Settimana / Di sempre, vedi .tab-thumb in index.css):
        // molla che supera di poco il punto d'arrivo e torna indietro, e la pillola che si allunga come una goccia
        gsap.to(pill, { ...to, autoAlpha: 1, duration: 0.45, ease: 'back.out(1.7)', overwrite: 'auto' })
        gsap.killTweensOf(pill, 'scaleX,scaleY') // tocchi rapidi: niente allungamenti sovrapposti
        gsap
          .timeline()
          .to(pill, { scaleX: 1.08, scaleY: 0.92, duration: 0.15, ease: 'power1.out' })
          .to(pill, { scaleX: 1, scaleY: 1, duration: 0.3, ease: 'power1.inOut' }, 0.26)
      }
      shown.current = true
    }

    place(true)
    // larghezza dello schermo cambiata (rotazione): riposiziono senza animare
    const ro = new ResizeObserver(() => place(false))
    ro.observe(bar)
    return () => ro.disconnect()
  }, [pathname, user])

  const tab = ({ isActive }: { isActive: boolean }) =>
    `relative z-10 flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-bold transition-colors duration-300 ${
      isActive ? 'text-white' : 'text-white/55 active:text-white/80'
    }`
  return (
    <nav
      aria-label="Navigazione principale"
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {/* stesso vetro liquido della navbar in alto. Barra e pillola sono entrambe a pillola piena:
          raggio interno = raggio esterno − margine, così le curve restano parallele */}
      <LiquidGlass className="mx-auto max-w-md">
      <div ref={barRef} className="relative flex gap-1 p-1.5">
        <span
          ref={pillRef}
          data-tab-pill
          aria-hidden
          className="invisible absolute bottom-1.5 left-0 top-1.5 rounded-full border border-white/15 bg-white/12 opacity-0 shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_6px_18px_-6px_rgba(0,0,0,.6)]"
        />
        <NavLink to="/" end className={tab}>
          <HomeIcon width={20} height={20} /> Home
        </NavLink>
        <NavLink to="/cerca" className={tab}>
          <SearchIcon width={20} height={20} /> Cerca
        </NavLink>
        <NavLink to="/classifica" className={tab}>
          <TrophyIcon width={20} height={20} /> Classifica
        </NavLink>
        {user ? (
          <>
            <NavLink to="/watchlist" className={tab}>
              <BookmarkIcon width={20} height={20} /> Da vedere
              {watchlist.size > 0 && (
                <span className="absolute right-[calc(50%-1.4rem)] top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-1 text-[10px] font-black text-zinc-950">
                  {watchlist.size}
                </span>
              )}
            </NavLink>
            <NavLink to="/profilo" className={tab}>
              <UserIcon width={20} height={20} /> Profilo
            </NavLink>
          </>
        ) : (
          <NavLink to="/accedi" className={tab}>
            <UserIcon width={20} height={20} /> Accedi
          </NavLink>
        )}
      </div>
      </LiquidGlass>
    </nav>
  )
}

/** Indirizzo per richieste di aiuto, mostrato nel footer. */
const SUPPORT_EMAIL = 'fedeck97@gmail.com'

function Backdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-fuchsia-600/25 blur-[120px]" />
      <div className="absolute -right-40 top-1/4 h-[30rem] w-[30rem] rounded-full bg-cyan-500/20 blur-[120px]" />
      <div className="absolute bottom-[-10rem] left-1/3 h-[30rem] w-[30rem] rounded-full bg-violet-600/25 blur-[120px]" />
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,.06)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
    </div>
  )
}

export function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <div className="min-h-dvh">
      <Backdrop />
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-8">
        <Outlet />
      </main>
      {/* sotto md lascio spazio alla barra in basso */}
      <footer className="mx-auto max-w-7xl px-4 pb-28 text-sm text-white/40 sm:px-8 md:pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6">
          <span>FilmInfo · dati e immagini forniti da TMDB</span>
          <span>
            Supporto:{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-white/70 underline decoration-white/25 underline-offset-4 transition hover:text-fuchsia-200 hover:decoration-fuchsia-300/60">
              {SUPPORT_EMAIL}
            </a>
          </span>
          <span className="text-xs">Questo prodotto usa l’API TMDB.</span>
        </div>
      </footer>
      <TabBar />
    </div>
  )
}
