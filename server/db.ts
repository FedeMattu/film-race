import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

let instance: DatabaseSync | null = null

export function getDb(): DatabaseSync {
  if (instance) return instance
  const dir = path.resolve(process.cwd(), 'data')
  mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(path.join(dir, 'film-info.db'))
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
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
  `)
  instance = db
  return db
}
