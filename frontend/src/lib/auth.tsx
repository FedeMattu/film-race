import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type MediaType, type Session, type User } from './api'

interface AuthState {
  user: User | null
  likes: Set<string>
  watchlist: Set<string>
  minutes: number
  ready: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string, emails?: boolean) => Promise<void>
  logout: () => Promise<void>
  /** nuova password dal link ricevuto via email: poi l'utente è già dentro */
  resetPassword: (token: string, password: string) => Promise<void>
  isLiked: (type: MediaType, id: number) => boolean
  toggleLike: (type: MediaType, id: number) => Promise<void>
  isInWatchlist: (type: MediaType, id: number) => boolean
  toggleWatchlist: (type: MediaType, id: number) => Promise<void>
  setUser: (u: User) => void
}

type Summary = Pick<Session, 'likes' | 'minutes' | 'watchlist'>

const EMPTY: Session = { user: null, likes: [], minutes: 0, watchlist: [] }
const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(EMPTY)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    api<Session>('/api/auth/me')
      .then(setSession)
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])

  const likes = useMemo(() => new Set(session.likes), [session.likes])
  const watchlist = useMemo(() => new Set(session.watchlist), [session.watchlist])

  const login = useCallback(async (email: string, password: string) => {
    setSession(await api<Session>('/api/auth/login', { method: 'POST', json: { email, password } }))
  }, [])

  const register = useCallback(async (name: string, email: string, password: string, emails = false) => {
    setSession(await api<Session>('/api/auth/register', { method: 'POST', json: { name, email, password, emails } }))
  }, [])

  const resetPassword = useCallback(async (token: string, password: string) => {
    setSession(await api<Session>('/api/auth/reset', { method: 'POST', json: { token, password } }))
  }, [])

  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' })
    setSession(EMPTY)
  }, [])

  const isLiked = useCallback((type: MediaType, id: number) => likes.has(`${type}:${id}`), [likes])
  const isInWatchlist = useCallback((type: MediaType, id: number) => watchlist.has(`${type}:${id}`), [watchlist])

  const toggleLike = useCallback(
    async (type: MediaType, id: number) => {
      const key = `${type}:${id}`
      const wasLiked = likes.has(key)
      const snapshot = session
      // aggiornamento ottimistico; minuti e watchlist arrivano dal server
      // (mettere Mi piace = visto, quindi il titolo esce dalla watchlist)
      setSession((s) => ({
        ...s,
        likes: wasLiked ? s.likes.filter((k) => k !== key) : [...s.likes, key],
        watchlist: wasLiked ? s.watchlist : s.watchlist.filter((k) => k !== key),
      }))
      try {
        const res = await api<Summary>(`/api/likes/${type}/${id}`, { method: wasLiked ? 'DELETE' : 'PUT' })
        setSession((s) => ({ ...s, ...res }))
      } catch (e) {
        setSession((s) => ({ ...s, likes: snapshot.likes, watchlist: snapshot.watchlist }))
        throw e
      }
    },
    [likes, session],
  )

  const toggleWatchlist = useCallback(
    async (type: MediaType, id: number) => {
      const key = `${type}:${id}`
      const was = watchlist.has(key)
      setSession((s) => ({ ...s, watchlist: was ? s.watchlist.filter((k) => k !== key) : [...s.watchlist, key] }))
      try {
        const res = await api<Summary>(`/api/watchlist/${type}/${id}`, { method: was ? 'DELETE' : 'PUT' })
        setSession((s) => ({ ...s, ...res }))
      } catch (e) {
        setSession((s) => ({ ...s, watchlist: was ? [...s.watchlist, key] : s.watchlist.filter((k) => k !== key) }))
        throw e
      }
    },
    [watchlist],
  )

  const setUser = useCallback((user: User) => setSession((s) => ({ ...s, user })), [])

  const value = useMemo<AuthState>(
    () => ({
      user: session.user,
      likes,
      watchlist,
      minutes: session.minutes,
      ready,
      login,
      register,
      logout,
      resetPassword,
      isLiked,
      toggleLike,
      isInWatchlist,
      toggleWatchlist,
      setUser,
    }),
    [session, likes, watchlist, ready, login, register, logout, resetPassword, isLiked, toggleLike, isInWatchlist, toggleWatchlist, setUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuori da AuthProvider')
  return ctx
}
