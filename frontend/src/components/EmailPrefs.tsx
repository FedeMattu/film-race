import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { BookmarkIcon, SparkIcon } from './Icons'

type Prefs = { new_releases: boolean; watchlist_reminders: boolean }

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full border transition ${checked ? 'border-transparent bg-gradient-to-r from-fuchsia-500 to-violet-500' : 'border-white/20 bg-white/10'}`}
    >
      <span className={`absolute top-0.5 h-[22px] w-[22px] rounded-full bg-white shadow transition-all ${checked ? 'left-[23px]' : 'left-0.5'}`} />
    </button>
  )
}

const ROWS = [
  {
    key: 'new_releases' as const,
    icon: <SparkIcon width={18} height={18} />,
    color: 'from-fuchsia-500 to-violet-500',
    title: 'Nuovi film in arrivo',
    text: 'Ti scriviamo ogni volta che viene annunciato un nuovo film in uscita nei cinema italiani.',
  },
  {
    key: 'watchlist_reminders' as const,
    icon: <BookmarkIcon width={18} height={18} />,
    color: 'from-amber-400 to-orange-500',
    title: 'Promemoria “Da vedere”',
    text: 'Se un titolo resta nella tua watchlist per più di una settimana senza che tu lo segni come visto.',
  },
]

export function EmailPrefs() {
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<Prefs>('/api/email/prefs').then(setPrefs, (e: Error) => setError(e.message))
  }, [])

  async function change(key: keyof Prefs, value: boolean) {
    if (!prefs) return
    const prev = prefs
    setPrefs({ ...prefs, [key]: value }) // ottimistico
    try {
      setPrefs(await api<Prefs>('/api/email/prefs', { method: 'PATCH', json: { [key]: value } }))
    } catch (e) {
      setPrefs(prev)
      setError((e as Error).message)
    }
  }

  return (
    <section className="rounded-[2rem] border border-white/10 bg-white/[.04] p-6 backdrop-blur-2xl sm:p-8">
      <h2 className="text-2xl font-black tracking-tight">Notifiche email</h2>
      <p className="mt-1 text-white/55">Scegli quali email ricevere. Puoi disattivarle anche dal link in fondo a ogni email.</p>
      {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
      <div className="mt-5 divide-y divide-white/10">
        {ROWS.map((r) => (
          <div key={r.key} className="flex items-center gap-4 py-4">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${r.color} text-zinc-950`}>{r.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{r.title}</p>
              <p className="text-sm text-white/55">{r.text}</p>
            </div>
            {prefs ? (
              <Toggle checked={prefs[r.key]} onChange={(v) => change(r.key, v)} label={r.title} />
            ) : (
              <span className="h-7 w-12 animate-pulse rounded-full bg-white/10" />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
