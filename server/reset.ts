// "Password dimenticata": link monouso via email per scegliere una nuova password.
//  - il token (32 byte casuali) viaggia solo nell'email; nel database finisce la sua impronta SHA-256
//  - vale 1 ora e una volta sola; usarlo chiude tutte le sessioni aperte dell'account
//  - la risposta è sempre la stessa, che l'email esista o no: non si può scoprire chi è iscritto
import { createHash, randomBytes } from 'node:crypto'
import { db } from '../database/db.ts'
import { hashPassword, validateEmail, validatePassword } from './auth.ts'
import { HttpError } from './http.ts'
import { appUrl, mailConfigured, resetPasswordMail, sendMail } from './mail.ts'

const TTL_MS = 60 * 60_000 // 1 ora
const COOLDOWN_MS = 60_000 // al massimo un'email al minuto per account

const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export async function requestPasswordReset(rawEmail: unknown): Promise<void> {
  const email = validateEmail(rawEmail)
  // in locale senza SMTP il link finisce nel terminale; online serve per forza l'email
  const devLog = !mailConfigured() && !process.env.VERCEL && process.env.NODE_ENV !== 'production'
  if (!mailConfigured() && !devLog) throw new HttpError(503, 'Invio email non configurato: contatta l’amministratore del sito')

  const user = await db.get<{ id: number; name: string; email: string }>('SELECT id, name, email FROM users WHERE email = ?', email)
  if (!user) return

  const now = Date.now()
  const recent = await db.get('SELECT 1 FROM password_resets WHERE user_id = ? AND created_ms > ? LIMIT 1', user.id, now - COOLDOWN_MS)
  if (recent) return // richiesta ripetuta a pochi secondi: il link precedente è ancora buono

  const token = randomBytes(32).toString('base64url')
  await db.batch([
    // un solo link valido per volta: quelli vecchi non funzionano più
    { sql: 'DELETE FROM password_resets WHERE user_id = ? OR expires_ms < ?', args: [user.id, now] },
    { sql: 'INSERT INTO password_resets (token_hash, user_id, created_ms, expires_ms) VALUES (?, ?, ?, ?)', args: [digest(token), user.id, now, now + TTL_MS] },
  ])

  const path = `/reimposta-password?token=${token}`
  if (devLog) {
    // nessuna email: il link nel terminale punta al dev server, dove vive il database locale con il token
    console.log(`[reset] SMTP non configurato. Link per ${user.email}: http://localhost:5173${path}`)
    return
  }
  const url = appUrl() + path
  try {
    await sendMail(resetPasswordMail(user.email, user.name, url))
  } catch (e) {
    console.error('[reset] invio email fallito:', (e as Error).message)
    throw new HttpError(502, 'Non siamo riusciti a inviare l’email, riprova tra poco')
  }
}

/** Imposta la nuova password e restituisce l'id dell'utente (il chiamante apre una nuova sessione). */
export async function resetPassword(rawToken: unknown, rawPassword: unknown): Promise<number> {
  const token = typeof rawToken === 'string' ? rawToken : ''
  const password = validatePassword(rawPassword)
  const row = token ? await db.get<{ user_id: number; expires_ms: number }>('SELECT user_id, expires_ms FROM password_resets WHERE token_hash = ?', digest(token)) : undefined
  if (!row || row.expires_ms < Date.now()) {
    throw new HttpError(400, 'Il link non è valido o è scaduto: richiedine uno nuovo')
  }
  await db.batch([
    { sql: 'UPDATE users SET password_hash = ? WHERE id = ?', args: [hashPassword(password), row.user_id] },
    { sql: 'DELETE FROM password_resets WHERE user_id = ?', args: [row.user_id] },
    // chi conosceva la vecchia password viene disconnesso ovunque
    { sql: 'DELETE FROM sessions WHERE user_id = ?', args: [row.user_id] },
  ])
  return row.user_id
}

/** Il link è ancora buono? (la pagina lo controlla prima di mostrare il modulo) */
export async function resetTokenValid(rawToken: unknown): Promise<boolean> {
  const token = typeof rawToken === 'string' ? rawToken : ''
  if (!token) return false
  const row = await db.get<{ expires_ms: number }>('SELECT expires_ms FROM password_resets WHERE token_hash = ?', digest(token))
  return Boolean(row && row.expires_ms >= Date.now())
}
