import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

function Field({ label, aside, ...props }: ComponentProps<'input'> & { label: string; aside?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-bold text-white/70">
        {label}
        {aside}
      </span>
      <input
        {...props}
        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 outline-none transition placeholder:text-white/30 focus:border-violet-400/70 focus:bg-white/10 focus:ring-4 focus:ring-violet-500/20"
      />
    </label>
  )
}

/** Riquadro di vetro con alone colorato, comune a tutte le pagine di accesso. */
function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-[75vh] place-items-center py-10">
      <div className="relative w-full max-w-md">
        <div className="absolute -inset-1 rounded-[2rem] bg-gradient-to-br from-fuchsia-500/40 via-violet-500/30 to-cyan-400/40 blur-2xl" />
        <div className="relative rounded-[2rem] border border-white/15 bg-zinc-950/60 p-6 shadow-2xl backdrop-blur-2xl sm:p-8">
          <h1 className="text-3xl font-black tracking-tight">{title}</h1>
          <p className="mt-1.5 text-white/55">{subtitle}</p>
          {children}
          {footer && <p className="mt-6 text-center text-sm text-white/55">{footer}</p>}
        </div>
      </div>
    </div>
  )
}

const ErrorMsg = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">{children}</p>
)

const SubmitButton = ({ busy, children }: { busy: boolean; children: ReactNode }) => (
  <button
    disabled={busy}
    className="w-full rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-500 py-3 font-bold shadow-[0_0_30px_-8px] shadow-violet-500 transition hover:brightness-110 disabled:opacity-60"
  >
    {busy ? 'Attendi…' : children}
  </button>
)

const linkCls = 'font-bold text-fuchsia-300 hover:text-fuchsia-200'

function AuthCard({ mode }: { mode: 'login' | 'register' }) {
  const { user, ready, login, register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/profilo'
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)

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
    <AuthShell
      title={isLogin ? 'Bentornato' : 'Crea il tuo account'}
      subtitle={isLogin ? 'Accedi per mettere Mi piace e contare le tue ore di visione.' : 'Metti Mi piace ai titoli che hai visto e scopri quante ore hai passato davanti allo schermo.'}
      footer={
        <>
          {isLogin ? 'Non hai un account? ' : 'Hai già un account? '}
          <Link to={(isLogin ? '/registrati' : '/accedi') + qs} className={linkCls}>
            {isLogin ? 'Registrati' : 'Accedi'}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        {!isLogin && <Field label="Nome" name="name" autoComplete="name" required minLength={2} maxLength={40} placeholder="Mario Rossi" />}
        <Field ref={emailRef} label="Email" name="email" type="email" autoComplete="email" required placeholder="tu@email.it" />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          required
          minLength={isLogin ? undefined : 8}
          placeholder={isLogin ? '••••••••' : 'Almeno 8 caratteri'}
          aside={
            isLogin && (
              // porto con me l'email già scritta, così non va riscritta
              <Link
                to="/password-dimenticata"
                onClick={(e) => {
                  e.preventDefault()
                  navigate('/password-dimenticata', { state: { email: emailRef.current?.value ?? '' } })
                }}
                className="text-xs font-bold text-fuchsia-300 hover:text-fuchsia-200"
              >
                Password dimenticata?
              </Link>
            )
          }
        />
        {!isLogin && <Field label="Conferma password" name="confirm" type="password" autoComplete="new-password" required placeholder="Ripeti la password" />}
        {!isLogin && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/70">
            <input type="checkbox" name="emails" className="mt-0.5 h-4 w-4 shrink-0 accent-violet-500" />
            <span>Voglio ricevere email sui nuovi film in arrivo e promemoria per i titoli nella mia lista “Da vedere”. Puoi disattivarle quando vuoi.</span>
          </label>
        )}
        {error && <ErrorMsg>{error}</ErrorMsg>}
        <SubmitButton busy={busy}>{isLogin ? 'Accedi' : 'Registrati'}</SubmitButton>
      </form>
    </AuthShell>
  )
}

export const Login = () => <AuthCard mode="login" />
export const Register = () => <AuthCard mode="register" />

/** Passo 1: l'utente scrive l'email e riceve il link. */
export function ForgotPassword() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const initialEmail = (useLocation().state as { email?: string } | null)?.email ?? ''

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim()
    setError(null)
    setBusy(true)
    try {
      await api('/api/auth/forgot', { method: 'POST', json: { email } })
      setSentTo(email)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <AuthShell
        title="Controlla la posta"
        subtitle={
          <>
            Se <b className="text-white/85">{sentTo}</b> è registrata su FilmInfo, ti abbiamo appena mandato un link per scegliere una nuova password. Vale 1 ora.
          </>
        }
        footer={<Link to="/accedi" className={linkCls}>Torna all’accesso</Link>}
      >
        <div className="mt-6 space-y-2 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/60">
          <p>Non la trovi? Guarda anche nella cartella Spam o Promozioni.</p>
          <button onClick={() => setSentTo(null)} className="font-bold text-fuchsia-300 hover:text-fuchsia-200">
            Usa un’altra email o invia di nuovo
          </button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Password dimenticata?"
      subtitle="Scrivi l’email con cui ti sei registrato: ti mandiamo un link per sceglierne una nuova."
      footer={
        <>
          Te la sei ricordata? <Link to="/accedi" className={linkCls}>Accedi</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required autoFocus defaultValue={initialEmail} placeholder="tu@email.it" />
        {error && <ErrorMsg>{error}</ErrorMsg>}
        <SubmitButton busy={busy}>Inviami il link</SubmitButton>
      </form>
    </AuthShell>
  )
}

/** Passo 2: dal link nell'email, si sceglie la nuova password (e si entra subito). */
export function ResetPassword() {
  const { resetPassword } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // il token resta in memoria; lo tolgo dalla barra degli indirizzi (cronologia, condivisione dello schermo…)
  const [token] = useState(() => params.get('token') ?? '')
  const [valid, setValid] = useState<boolean | null>(token ? null : false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (params.has('token')) history.replaceState(history.state, '', location.pathname)
    if (!token) return
    api<{ valid: boolean }>('/api/auth/reset/check', { method: 'POST', json: { token } })
      .then((r) => setValid(r.valid))
      .catch(() => setValid(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const password = String(f.get('password') ?? '')
    setError(null)
    if (password !== f.get('confirm')) {
      setError('Le password non coincidono')
      return
    }
    setBusy(true)
    try {
      await resetPassword(token, password)
      navigate('/profilo', { replace: true, state: { passwordChanged: true } })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  if (valid === null) {
    return (
      <AuthShell title="Un attimo…" subtitle="Sto controllando il link.">
        <div className="mt-6 h-12 animate-pulse rounded-xl bg-white/5" />
      </AuthShell>
    )
  }

  if (!valid) {
    return (
      <AuthShell
        title="Link non valido"
        subtitle="Il link è scaduto o è già stato usato. Per sicurezza vale 1 ora e una volta sola."
        footer={<Link to="/accedi" className={linkCls}>Torna all’accesso</Link>}
      >
        <Link
          to="/password-dimenticata"
          className="mt-7 block w-full rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-500 py-3 text-center font-bold shadow-[0_0_30px_-8px] shadow-violet-500 transition hover:brightness-110"
        >
          Richiedi un nuovo link
        </Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Nuova password" subtitle="Sceglila e sei dentro. Per sicurezza chiudiamo l’accesso su tutti gli altri dispositivi.">
      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        <Field label="Nuova password" name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus placeholder="Almeno 8 caratteri" />
        <Field label="Conferma password" name="confirm" type="password" autoComplete="new-password" required minLength={8} placeholder="Ripeti la password" />
        {error && <ErrorMsg>{error}</ErrorMsg>}
        <SubmitButton busy={busy}>Salva e accedi</SubmitButton>
      </form>
    </AuthShell>
  )
}
