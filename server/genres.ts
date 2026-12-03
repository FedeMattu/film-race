import { HttpError } from './http.ts'

/**
 * Generi unificati film + serie. TMDB usa ID diversi per film e serie
 * (es. "Azione" = 28 per i film, "Action & Adventure" = 10759 per le serie),
 * quindi ogni genere della home mappa a uno o nessun ID per tipo.
 */
export interface Genre {
  slug: string
  label: string
  movie: number | null
  tv: number | null
}

export const GENRES: Genre[] = [
  { slug: 'azione', label: 'Azione', movie: 28, tv: 10759 },
  { slug: 'avventura', label: 'Avventura', movie: 12, tv: 10759 },
  { slug: 'animazione', label: 'Animazione', movie: 16, tv: 16 },
  { slug: 'commedia', label: 'Commedia', movie: 35, tv: 35 },
  { slug: 'crime', label: 'Crime', movie: 80, tv: 80 },
  { slug: 'documentario', label: 'Documentario', movie: 99, tv: 99 },
  { slug: 'dramma', label: 'Dramma', movie: 18, tv: 18 },
  { slug: 'famiglia', label: 'Famiglia', movie: 10751, tv: 10751 },
  { slug: 'fantasy', label: 'Fantasy', movie: 14, tv: 10765 },
  { slug: 'fantascienza', label: 'Fantascienza', movie: 878, tv: 10765 },
  { slug: 'horror', label: 'Horror', movie: 27, tv: null },
  { slug: 'mistero', label: 'Mistero', movie: 9648, tv: 9648 },
  { slug: 'romantico', label: 'Romantico', movie: 10749, tv: null },
  { slug: 'thriller', label: 'Thriller', movie: 53, tv: null },
  { slug: 'guerra', label: 'Guerra', movie: 10752, tv: 10768 },
  { slug: 'western', label: 'Western', movie: 37, tv: 37 },
  { slug: 'storia', label: 'Storia', movie: 36, tv: null },
  { slug: 'musica', label: 'Musica', movie: 10402, tv: null },
]

/** null = nessun filtro; altrimenti il genere (errore 400 se lo slug non esiste). */
export function parseGenre(slug: string | null): Genre | null {
  if (!slug) return null
  const g = GENRES.find((x) => x.slug === slug)
  if (!g) throw new HttpError(400, 'Genere non valido')
  return g
}
