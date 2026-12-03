import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/**
 * Pannello "Liquid Glass" in stile Apple: il contenuto della pagina che passa sotto
 * viene rifratto lungo il bordo curvo (bezel), leggermente sfocato e saturato, con un
 * riflesso speculare sul bordo.
 *
 * Tecnica: `backdrop-filter: url(#filtro)` con un filtro SVG `feDisplacementMap` la cui
 * mappa di spostamento è calcolata su misura per la forma del pannello. Il backdrop-filter
 * con filtri SVG funziona solo nei browser Chromium (Chrome, Edge, Opera, Arc…): altrove
 * si ripiega su blur + saturazione, mantenendo bordo e riflessi.
 */

interface Props {
  children: ReactNode
  className?: string
  style?: CSSProperties
  /** raggio degli angoli in px; di default pillola (metà altezza) */
  radius?: number
  /** spessore della zona curva che rifrange, in px */
  bezel?: number
  /** spostamento massimo dei pixel sul bordo, in px */
  refraction?: number
  /** sfocatura del contenuto dietro, in px */
  blur?: number
  saturation?: number
}

function supportsSvgBackdrop(): boolean {
  if (typeof navigator === 'undefined') return false
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands
  if (brands) return brands.some((b) => /Chromium/i.test(b.brand))
  // Safari e i browser iOS (WebKit) non contengono "Chrome/" nello user agent
  return /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent)
}

/**
 * Mappa di spostamento: R = spostamento X, G = spostamento Y (128 = nessuno).
 * Dentro la bezel i pixel campionano verso l'interno, con un profilo convesso
 * (massimo sul bordo, zero dopo `bezel` px): è ciò che dà l'effetto lente sul bordo.
 */
/** quanto la direzione sul bordo tende verso il centro invece che perpendicolare al bordo (0–1) */
const RADIAL_MIX = 0.55
/** intensità dell'effetto lente su tutta la superficie (frazione dello spostamento massimo) */
const LENS_X = 0.35
const LENS_Y = 0.12

function buildDisplacementMap(w: number, h: number, radius: number, bezel: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const data = img.data
  const cx = w / 2
  const cy = h / 2
  const r = Math.min(radius, cx, cy)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const fx = x + 0.5 - cx
      const fy = y + 0.5 - cy
      const px = Math.abs(fx) - (cx - r)
      const py = Math.abs(fy) - (cy - r)
      let depth: number // distanza dal bordo verso l'interno
      let nx: number
      let ny: number
      if (px > 0 && py > 0) {
        const len = Math.hypot(px, py) || 1
        depth = r - len
        nx = (px / len) * Math.sign(fx)
        ny = (py / len) * Math.sign(fy)
      } else if (px > py) {
        depth = r - px
        nx = Math.sign(fx)
        ny = 0
      } else {
        depth = r - py
        nx = 0
        ny = Math.sign(fy)
      }
      let dx = 0
      let dy = 0
      if (depth >= 0) {
        // direzione "radiale" verso il centro, normalizzata sulle proporzioni del pannello:
        // sui lati lunghi cambia lungo l'asse X, quindi la rifrazione non è una semplice copia traslata
        const ux = fx / cx
        const uy = fy / cy
        const ul = Math.hypot(ux, uy) || 1
        if (depth < bezel) {
          const t = 1 - depth / bezel
          const mag = t * t // profilo convesso: la curva è più ripida sul bordo
          let dirx = nx * (1 - RADIAL_MIX) + (ux / ul) * RADIAL_MIX
          let diry = ny * (1 - RADIAL_MIX) + (uy / ul) * RADIAL_MIX
          const dl = Math.hypot(dirx, diry) || 1
          dirx /= dl
          diry /= dl
          dx = -dirx * mag
          dy = -diry * mag
        }
        // leggero effetto lente su tutta la superficie: ingrandisce verso il centro,
        // più forte orizzontalmente (smooth: zero al centro, massimo verso i lati)
        dx -= ux * Math.abs(ux) * LENS_X
        dy -= uy * Math.abs(uy) * LENS_Y
      }
      const i = (y * w + x) * 4
      data[i] = 128 + Math.max(-1, Math.min(1, dx)) * 127
      data[i + 1] = 128 + Math.max(-1, Math.min(1, dy)) * 127
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL()
}

export function LiquidGlass({ children, className = '', style, radius, bezel = 24, refraction = 34, blur = 2, saturation = 1.7 }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const filterId = `lg${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [svgMode] = useState(supportsSvgBackdrop)
  const [map, setMap] = useState<{ w: number; h: number; href: string } | null>(null)

  useEffect(() => {
    if (!svgMode) return
    const el = ref.current
    if (!el) return
    let frame = 0
    const rebuild = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const w = Math.round(el.offsetWidth)
        const h = Math.round(el.offsetHeight)
        if (!w || !h) return
        setMap((prev) =>
          prev && prev.w === w && prev.h === h ? prev : { w, h, href: buildDisplacementMap(w, h, radius ?? h / 2, Math.min(bezel, h / 2)) },
        )
      })
    }
    rebuild()
    const ro = new ResizeObserver(rebuild)
    ro.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
    }
  }, [svgMode, radius, bezel])

  const backdrop = svgMode && map ? `url(#${filterId})` : `blur(${Math.max(blur * 6, 12)}px) saturate(${saturation})`

  return (
    <div
      ref={ref}
      className={`liquid-glass relative isolate ${className}`}
      style={{ ...style, borderRadius: radius ?? 9999, backdropFilter: backdrop, WebkitBackdropFilter: backdrop }}
    >
      {svgMode && map && (
        <svg width="0" height="0" aria-hidden className="pointer-events-none absolute">
          <filter
            id={filterId}
            x="0"
            y="0"
            width={map.w}
            height={map.h}
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={map.href} x="0" y="0" width={map.w} height={map.h} preserveAspectRatio="none" result="map" />
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="soft" />
            <feDisplacementMap in="soft" in2="map" scale={refraction * 2} xChannelSelector="R" yChannelSelector="G" result="bent" />
            <feColorMatrix in="bent" type="saturate" values={String(saturation)} />
          </filter>
        </svg>
      )}
      <span aria-hidden className="liquid-glass__tint" />
      <span aria-hidden className="liquid-glass__rim" />
      <span aria-hidden className="liquid-glass__sheen" />
      {children}
    </div>
  )
}
