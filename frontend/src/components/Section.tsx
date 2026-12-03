import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronIcon } from './Icons'
import { LiquidGlass } from './LiquidGlass'

export interface Tab<T extends string> {
  value: T
  label: string
}

/**
 * Selettore a pillola in vetro liquido (stile controllo segmentato Apple):
 * il pannello rifrange ciò che c'è dietro e la pillola colorata della scelta
 * attiva scivola da un'opzione all'altra con un piccolo rimbalzo.
 */
export function Tabs<T extends string>({ tabs, value, onChange, accent = 'from-violet-500 to-fuchsia-500' }: {
  tabs: Tab<T>[]
  value: T
  onChange: (v: T) => void
  accent?: string
}) {
  const buttons = useRef(new Map<T, HTMLButtonElement>())
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null)
  const [moving, setMoving] = useState(false)
  const first = useRef(true)

  const measure = useCallback(() => {
    const el = buttons.current.get(value)
    if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth })
  }, [value])

  useLayoutEffect(() => {
    measure()
    if (first.current) {
      first.current = false
      return
    }
    // durante lo spostamento la pillola si allunga un po', come una goccia
    setMoving(true)
    const t = setTimeout(() => setMoving(false), 260)
    return () => clearTimeout(t)
  }, [measure])

  useEffect(() => {
    const el = buttons.current.get(value)?.parentElement
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    // il font Satoshi può arrivare dopo e cambiare le larghezze
    document.fonts?.ready.then(measure)
    return () => ro.disconnect()
  }, [measure, value])

  return (
    <LiquidGlass className="liquid-glass--sm inline-flex" bezel={14} refraction={14} blur={1.5}>
      <div className="relative flex p-1" role="tablist">
        {thumb && (
          <span
            aria-hidden
            className={`tab-thumb absolute bottom-1 top-1 rounded-full bg-gradient-to-r ${accent} ${moving ? 'tab-thumb--moving' : ''}`}
            style={{ left: thumb.left, width: thumb.width }}
          />
        )}
        {tabs.map((t) => (
          <button
            key={t.value}
            ref={(el) => {
              if (el) buttons.current.set(t.value, el)
              else buttons.current.delete(t.value)
            }}
            role="tab"
            aria-selected={t.value === value}
            onClick={() => onChange(t.value)}
            className={`relative z-10 rounded-full px-4 py-1.5 text-sm font-bold transition-colors duration-200 ${
              t.value === value ? 'text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </LiquidGlass>
  )
}

export function Section({ title, icon, subtitle, actions, children, glow = 'bg-violet-600/20' }: {
  title: string
  icon?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
  glow?: string
}) {
  return (
    <section className="relative">
      <div className={`pointer-events-none absolute -left-20 -top-10 h-48 w-72 rounded-full blur-3xl ${glow}`} />
      <div className="relative mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-3 text-2xl font-black tracking-tight sm:text-3xl">
            {icon}
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-white/50">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

function RailArrow({ dir, visible, onClick }: { dir: 'left' | 'right'; visible: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={dir === 'left' ? 'Scorri a sinistra' : 'Scorri a destra'}
      tabIndex={visible ? 0 : -1}
      className={`absolute top-[38%] z-10 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-zinc-950/70 text-white shadow-xl backdrop-blur-xl transition-all duration-200 hover:scale-110 hover:border-violet-400/70 hover:bg-violet-500/30 sm:grid ${
        dir === 'left' ? '-left-2 sm:-left-5' : '-right-2 sm:-right-5'
      } ${visible ? 'opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100' : 'pointer-events-none opacity-0'}`}
    >
      <ChevronIcon width={22} height={22} className={dir === 'left' ? 'rotate-180' : ''} />
    </button>
  )
}

/** Carosello orizzontale: frecce, scrollbar sottile, trascinamento col mouse e Shift/trackpad. */
export function Rail({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  const drag = useRef({ active: false, moved: false, x: 0, left: 0 })

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 })
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    // i figli arrivano dopo il caricamento: ricontrollo quando cambiano
    const mo = new MutationObserver(update)
    mo.observe(el, { childList: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [update])

  function scrollByPage(dir: 1 | -1) {
    const el = ref.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' })
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    drag.current = { active: true, moved: false, x: e.clientX, left: ref.current!.scrollLeft }
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d.active) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true
      ref.current!.setPointerCapture(e.pointerId)
      ref.current!.style.scrollSnapType = 'none'
    }
    if (d.moved) ref.current!.scrollLeft = d.left - dx
  }
  function onPointerUp() {
    drag.current.active = false
    if (ref.current) ref.current.style.scrollSnapType = ''
  }
  function onClickCapture(e: MouseEvent) {
    // dopo un trascinamento non apro il link sotto il cursore
    if (drag.current.moved) {
      e.preventDefault()
      e.stopPropagation()
      drag.current.moved = false
    }
  }

  return (
    <div className="group/rail relative">
      <RailArrow dir="left" visible={!edges.start} onClick={() => scrollByPage(-1)} />
      {/* pt/-mt: spazio per l'hover (-translate-y) e l'ombra, che overflow-x-auto altrimenti taglia */}
      <div
        ref={ref}
        onScroll={update}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className="rail-scrollbar -mx-4 -mt-3 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-5 pt-3 select-none sm:-mx-8 sm:scroll-px-8 sm:px-8 [&>*]:snap-start"
      >
        {children}
      </div>
      <RailArrow dir="right" visible={!edges.end} onClick={() => scrollByPage(1)} />
    </div>
  )
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-200 backdrop-blur-xl">
      {message}
    </div>
  )
}
