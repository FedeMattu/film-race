import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronIcon } from './Icons'
import { LiquidGlass } from './LiquidGlass'

/** Pagine da mostrare: prima, ultima, la corrente ±1, con "…" in mezzo. */
function pageList(current: number, total: number): (number | '…')[] {
  const pages = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total))
  const sorted = [...pages].sort((a, b) => a - b)
  const out: (number | '…')[] = []
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1]
    if (prev !== undefined && n - prev === 2) out.push(prev + 1) // un solo buco: mostro il numero
    else if (prev !== undefined && n - prev > 2) out.push('…')
    out.push(n)
  })
  return out
}

export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (p: number) => void }) {
  const listRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [moving, setMoving] = useState(false)
  const first = useRef(true)

  const measure = useCallback(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
    if (el) setThumb({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight })
  }, [])

  // la goccia colorata scivola sulla pagina attiva (stesso effetto dei selettori)
  useLayoutEffect(() => {
    measure()
    if (first.current) {
      first.current = false
      return
    }
    setMoving(true)
    const t = setTimeout(() => setMoving(false), 260)
    return () => clearTimeout(t)
  }, [page, total, measure])

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    document.fonts?.ready.then(measure)
    return () => ro.disconnect()
  }, [measure, total])

  if (total <= 1) return null

  const btn = 'relative z-10 grid h-10 min-w-10 place-items-center rounded-full px-3 text-sm font-bold transition-colors duration-200'
  const arrow = `${btn} glass-chip text-white/80 hover:text-white disabled:pointer-events-none disabled:opacity-30`

  return (
    <nav aria-label="Paginazione" className="mt-10 flex justify-center">
      <LiquidGlass className="liquid-glass--sm" bezel={14} refraction={14} blur={1.5}>
        <div ref={listRef} className="relative flex flex-wrap items-center justify-center gap-1 p-1.5">
          {thumb && (
            <span
              aria-hidden
              className={`tab-thumb absolute rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 ${moving ? 'tab-thumb--moving' : ''}`}
              style={thumb}
            />
          )}
          <button onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Pagina precedente" className={arrow}>
            <ChevronIcon width={18} height={18} className="rotate-180" />
          </button>
          {pageList(page, total).map((n, i) =>
            n === '…' ? (
              <span key={`e${i}`} className="px-1.5 text-white/40">…</span>
            ) : (
              <button
                key={n}
                onClick={() => onChange(n)}
                aria-current={n === page ? 'page' : undefined}
                className={`${btn} ${n === page ? 'text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'}`}
              >
                {n}
              </button>
            ),
          )}
          <button onClick={() => onChange(page + 1)} disabled={page === total} aria-label="Pagina successiva" className={arrow}>
            <ChevronIcon width={18} height={18} />
          </button>
        </div>
      </LiquidGlass>
    </nav>
  )
}
