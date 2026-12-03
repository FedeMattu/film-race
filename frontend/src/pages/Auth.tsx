import { useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../lib/auth'

function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-white/70">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 outline-none transition placeholder:text-white/30 focus:border-violet-400/70 focus:bg-white/10 focus:ring-4 focus:ring-violet-500/20"
      />
    </label>
  )
}

function AuthCard({ mode }: { mode: 'login' | 'register' }) {
  const { user, ready, login, register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/profilo'
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (ready && user) return <Navigate to={next} replace />

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = String(f.get('email') ?? '')
    const password = String(f.get('password') ?? '')
    setError(null)
    if (mode === 'register' && password !== f.get('confirm')) {
      setError('Le password non coincidono')
      return
    }
    setBusy(true)
    try {
      if (mode === 'login') await login(email, password)
      else await register(String(f.get('name') ?? ''), email, password, f.get('emails') === 'on')
      navigate(next, { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const isLogin = mode === 'login'
  const qs = params.get('next') ? `?next=${encodeURIComponent(next)}` : ''

  return (
    <div className="grid min-h-[75vh] place-items-center py-10">
      <div className="relative w-full max-w-md">
        <div className="absolute -inset-1 rounded-[2rem] bg-gradient-to-br from-fuchsia-500/40 via-violet-500/30 to-cyan-400/40 blur-2xl" />
        <div className="relative rounded-[2rem] border border-white/15 bg-zinc-950/60 p-8 shadow-2xl backdrop-blur-2xl">
          <h1 className="text-3xl font-black tracking-tight">{isLogin ? 'Bentornato' : 'Crea il tuo account'}</h1>
          <p className="mt-1.5 text-white/55">
            {isLogin ? 'Accedi per mettere Mi piace e contare le tue ore di visione.' : 'Metti Mi piace ai titoli che hai visto e scopri quante ore hai passato davanti allo schermo.'}
          </p>
          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            {!isLogin && <Field label="Nome" name="name" autoComplete="name" required minLength={2} maxLength={40} placeholder="Mario Rossi" />}
            <Field label="Email" name="email" type="email" autoComplete="email" required placeholder="tu@email.it" />
            <Field label="Password" name="password" type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} required minLength={isLogin ? undefined : 8} placeholder={isLogin ? '••••••••' : 'Almeno 8 caratteri'} />
            {!isLogin && <Field label="Conferma password" name="confirm" type="password" autoComplete="new-password" required placeholder="Ripeti la password" />}
            {!isLogin && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/70">
                <input type="checkbox" name="emails" className="mt-0.5 h-4 w-4 shrink-0 accent-violet-500" />
                <span>Voglio ricevere email sui nuovi film in arrivo e promemoria per i titoli nella mia lista “Da vedere”. Puoi disattivarle quando vuoi.</span>
              </label>
            )}
            {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">{error}</p>}
            <button
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-500 py-3 font-bold shadow-[0_0_30px_-8px] shadow-violet-500 transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? 'Attendi…' : isLogin ? 'Accedi' : 'Registrati'}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-white/55">
            {isLogin ? 'Non hai un account? ' : 'Hai già un account? '}
            <Link to={(isLogin ? '/registrati' : '/accedi') + qs} className="font-bold text-fuchsia-300 hover:text-fuchsia-200">
              {isLogin ? 'Registrati' : 'Accedi'}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

export const Login = () => <AuthCard mode="login" />
export const Register = () => <AuthCard mode="register" />
