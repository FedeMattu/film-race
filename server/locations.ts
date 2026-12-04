// Luoghi delle riprese e dell'ambientazione da Wikidata (TMDB non li ha).
// Il film si trova con il suo codice Wikidata, che TMDB fornisce negli external_ids: nessun abbinamento per titolo.
//   P915 = luogo delle riprese, P840 = luogo dell'ambientazione, P17 = paese del luogo
// Wikidata è compilato da volontari: per molti titoli non c'è niente, e allora la sezione non compare.

export interface Place {
  name: string
  /** paese, se il luogo non è già un paese (es. "Wadi Rum" → "Giordania") */
  country: string | null
}
export interface Locations {
  filmed: Place[]
  setting: Place[]
}

const EMPTY: Locations = { filmed: [], setting: [] }
const MAX = 8
const TTL_MS = 24 * 60 * 60_000 // cambiano di rado: un giorno di cache
const cache = new Map<string, { exp: number; data: Locations }>()

const isQid = (s: string) => /^Q\d+$/.test(s)

export async function filmLocations(wikidataId: string | null | undefined): Promise<Locations> {
  if (!wikidataId || !isQid(wikidataId)) return EMPTY
  const hit = cache.get(wikidataId)
  if (hit && hit.exp > Date.now()) return hit.data

  // una sola query: luoghi (riprese e ambientazione), con il paese e i nomi in italiano (o inglese)
  const query = `
    SELECT ?kind ?place ?placeLabel ?country ?countryLabel WHERE {
      { wd:${wikidataId} wdt:P915 ?place . BIND("filmed" AS ?kind) }
      UNION
      { wd:${wikidataId} wdt:P840 ?place . BIND("setting" AS ?kind) }
      OPTIONAL { ?place wdt:P17 ?country . }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
    }`
  let rows: Record<string, { value: string }>[]
  try {
    const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, {
      headers: { accept: 'application/sparql-results+json', 'user-agent': 'FilmInfoApp/1.0 (TMDB + Wikidata)' },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    rows = ((await res.json()) as { results: { bindings: typeof rows } }).results.bindings
  } catch (e) {
    // Wikidata lento o giù: la scheda si apre lo stesso, senza luoghi (e riprovo alla prossima visita)
    console.warn('[wikidata]', wikidataId, (e as Error).message)
    return EMPTY
  }

  const out: Locations = { filmed: [], setting: [] }
  const seen = { filmed: new Map<string, Place>(), setting: new Map<string, Place>() }
  for (const r of rows) {
    const kind = r.kind?.value as keyof Locations
    const name = r.placeLabel?.value ?? ''
    if (!(kind in seen) || !name || isQid(name)) continue // senza nome in it/en Wikidata restituisce il codice
    const placeId = r.place!.value
    const countryName = r.countryLabel?.value ?? null
    // un luogo che è esso stesso un paese ha come paese sé stesso: non lo ripeto
    const country = countryName && !isQid(countryName) && r.country?.value !== placeId && countryName !== name ? countryName : null
    const prev = seen[kind].get(placeId)
    if (prev) {
      if (!prev.country && country) prev.country = country // più paesi (es. confini contesi): tengo il primo
      continue
    }
    const place = { name, country }
    seen[kind].set(placeId, place)
    if (out[kind].length < MAX) out[kind].push(place)
  }

  cache.set(wikidataId, { exp: Date.now() + TTL_MS, data: out })
  if (cache.size > 2000) cache.delete(cache.keys().next().value!)
  return out
}
