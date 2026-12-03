import { useEffect, useState } from 'react'
import { api } from './api'

export function useFetch<T>(url: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean; url: string | null }>({
    data: null,
    error: null,
    loading: Boolean(url),
    url,
  })

  // reset sincrono quando cambia l'URL (evita di mostrare dati vecchi)
  if (state.url !== url) setState({ data: null, error: null, loading: Boolean(url), url })

  useEffect(() => {
    if (!url) return
    let alive = true
    api<T>(url)
      .then((data) => alive && setState({ data, error: null, loading: false, url }))
      .catch((e: Error) => alive && setState({ data: null, error: e.message, loading: false, url }))
    return () => {
      alive = false
    }
  }, [url])

  return state
}
