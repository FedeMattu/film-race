import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { getDb } from '../database/db.ts'
import { HttpError, parseCookies } from './http.ts'

export const SESSION_COOKIE = 'fi_session'
const SESSION_DAYS = 30

export interface User {
  id: number
  email: string
  name: string
  created_at: string
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, 64)
  return `${salt.toString('hex')}:${hash.toString('hex')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(':')
  if (!saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(expected, actual)
}

export function createSession(userId: number): { token: string; cookie: string } {
  const token = randomBytes(32).toString('base64url')
  const maxAge = SESSION_DAYS * 24 * 3600
  getDb()
    .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, userId, Date.now() + maxAge * 1000)
  return { token, cookie: sessionCookie(token, maxAge) }
}

export function sessionCookie(token: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

export function destroySession(req: IncomingMessage) {
  const token = parseCookies(req)[SESSION_COOKIE]
  if (token) getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token)
}

export function currentUser(req: IncomingMessage): User | null {
  const token = parseCookies(req)[SESSION_COOKIE]
  if (!token) return null
  const row = getDb()
    .prepare(
      `SELECT u.id, u.email, u.name, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    )
    .get(token) as (User & { expires_at: number }) | undefined
  if (!row) return null
  if (row.expires_at < Date.now()) {
    getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token)
    return null
  }
  return { id: row.id, email: row.email, name: row.name, created_at: row.created_at }
}

export function requireUser(req: IncomingMessage): User {
  const user = currentUser(req)
  if (!user) throw new HttpError(401, 'Devi effettuare l’accesso')
  return user
}

export function validateName(v: unknown): string {
  const name = typeof v === 'string' ? v.trim() : ''
  if (name.length < 2 || name.length > 40) throw new HttpError(400, 'Il nome deve avere tra 2 e 40 caratteri')
  return name
}

export function validateEmail(v: unknown): string {
  const email = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw new HttpError(400, 'Email non valida')
  return email
}

export function validatePassword(v: unknown): string {
  const pw = typeof v === 'string' ? v : ''
  if (pw.length < 8) throw new HttpError(400, 'La password deve avere almeno 8 caratteri')
  if (pw.length > 200) throw new HttpError(400, 'Password troppo lunga')
  return pw
}
