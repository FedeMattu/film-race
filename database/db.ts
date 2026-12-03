// Database: libSQL (SQLite compatibile).
//  - online (Vercel): Turso, con TURSO_DATABASE_URL e TURSO_AUTH_TOKEN
//  - in locale: il file database/film-info.db accanto a questo modulo
import type { Client, InValue } from '@libsql/client'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export type Arg = InValue
export interface Stmt {
  sql: string
  args?: Arg[]
}

const SCHEMA = `
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      poster_path TEXT,
      runtime_minutes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, media_type, tmdb_id)
    );
    -- titoli NON ancora visti che l'utente vuole vedere: quando mette Mi piace (= visto) escono da qui
    CREATE TABLE IF NOT EXISTS watchlist (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      poster_path TEXT,
      release_date TEXT,
      runtime_minutes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, media_type, tmdb_id)
    );
    -- consenso alle email (opt-in) + token per disiscriversi dal link nelle email
    CREATE TABLE IF NOT EXISTS email_prefs (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      new_releases INTEGER NOT NULL DEFAULT 0,
      watchlist_reminders INTEGER NOT NULL DEFAULT 0,
      unsubscribe_token TEXT NOT NULL UNIQUE
    );
    -- film in arrivo già visti dal job: serve a capire quali sono "nuovi"
    CREATE TABLE IF NOT EXISTS known_upcoming (
      tmdb_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      release_date TEXT,
      first_seen TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- fotografia giornaliera della classifica attori: serve per le frecce ▲▼ rispetto al giorno prima
    CREATE TABLE IF NOT EXISTS ranking_snapshots (
      day TEXT NOT NULL,
      period TEXT NOT NULL,
      person_id INTEGER NOT NULL,
      rank INTEGER NOT NULL,
      gender INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, period, person_id)
    );
    -- email già inviate, per non mandare doppioni
    CREATE TABLE IF NOT EXISTS email_log (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      media_type TEXT NOT NULL,
      tmdb_id INTEGER NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, kind, media_type, tmdb_id)
    );
`

let ready: Promise<Client> | null = null

export const isRemote = () => Boolean(process.env.TURSO_DATABASE_URL)

async function connect(): Promise<Client> {
  if (isRemote()) {
    // client solo HTTP (JavaScript puro): è quello che finisce nella funzione Vercel
    const { createClient } = await import('@libsql/client/web')
    const c = createClient({ url: process.env.TURSO_DATABASE_URL!, authToken: process.env.TURSO_AUTH_TOKEN })
    await c.executeMultiple(SCHEMA)
    return c
  }
  // su Vercel il disco è di sola lettura e si azzera: serve per forza Turso
  if (process.env.VERCEL) throw new Error('Database non configurato: imposta TURSO_DATABASE_URL e TURSO_AUTH_TOKEN su Vercel')
  // in locale: file SQLite, con il driver nativo
  const { createClient } = await import('@libsql/client')
  const c = createClient({ url: pathToFileURL(path.join(import.meta.dirname, 'film-info.db')).href })
  await c.executeMultiple('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  await c.executeMultiple(SCHEMA)
  return c
}

/** Connessione pronta, con le tabelle create (una volta sola per processo). */
function conn(): Promise<Client> {
  ready ??= connect().catch((e) => {
    ready = null // riprova alla prossima richiesta
    throw e
  })
  return ready
}

type Row = Record<string, unknown>

export const db = {
  /** Tutte le righe, come oggetti semplici { colonna: valore }. */
  async all<T = Row>(sql: string, ...args: Arg[]): Promise<T[]> {
    const rs = await (await conn()).execute({ sql, args })
    return rs.rows.map((r) => Object.fromEntries(rs.columns.map((col, i) => [col, r[i]])) as T)
  },
  async get<T = Row>(sql: string, ...args: Arg[]): Promise<T | undefined> {
    return (await db.all<T>(sql, ...args))[0]
  },
  async run(sql: string, ...args: Arg[]): Promise<{ changes: number; lastInsertRowid: number }> {
    const rs = await (await conn()).execute({ sql, args })
    return { changes: rs.rowsAffected, lastInsertRowid: Number(rs.lastInsertRowid ?? 0) }
  },
  /** Più istruzioni in un'unica transazione: o tutte o nessuna. */
  async batch(stmts: Stmt[]): Promise<void> {
    if (stmts.length) await (await conn()).batch(stmts.map((s) => ({ sql: s.sql, args: s.args ?? [] })), 'write')
  },
}
