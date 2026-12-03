// Copia i dati del database locale (database/film-info.db) nel database Turso.
// Uso (una volta, prima del primo deploy):
//   1. metti TURSO_DATABASE_URL e TURSO_AUTH_TOKEN in .env.local
//   2. npm run db:push
// Le righe già presenti su Turso non vengono toccate (INSERT OR IGNORE): si può rilanciare senza doppioni.
import { createClient } from '@libsql/client'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

try {
  process.loadEnvFile('.env.local')
} catch {
  /* variabili già nell'ambiente */
}
if (!process.env.TURSO_DATABASE_URL) {
  console.error('Manca TURSO_DATABASE_URL (e TURSO_AUTH_TOKEN) in .env.local')
  process.exit(1)
}

// db.ts con TURSO_DATABASE_URL impostato parla con Turso e crea le tabelle
const { db } = await import('./db.ts')
const local = createClient({ url: pathToFileURL(path.join(import.meta.dirname, 'film-info.db')).href })

// in quest'ordine, per rispettare i riferimenti tra tabelle
const TABLES = ['users', 'sessions', 'likes', 'watchlist', 'email_prefs', 'known_upcoming', 'ranking_snapshots', 'email_log']

for (const table of TABLES) {
  const rs = await local.execute(`SELECT * FROM ${table}`)
  if (!rs.rows.length) {
    console.log(`${table}: vuota`)
    continue
  }
  const cols = rs.columns
  const sql = `INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
  // a blocchi, per non mandare richieste enormi
  for (let i = 0; i < rs.rows.length; i += 200) {
    await db.batch(rs.rows.slice(i, i + 200).map((r) => ({ sql, args: cols.map((_, j) => r[j] ?? null) })))
  }
  console.log(`${table}: ${rs.rows.length} righe copiate`)
}
local.close()
console.log('Fatto: dati copiati su Turso.')
