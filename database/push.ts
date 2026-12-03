// Copia i dati del database locale (database/film-info.db) nel Postgres di Supabase.
// Uso (una volta, prima del primo deploy):
//   1. metti POSTGRES_URL (stringa di connessione Supabase) in .env.local
//   2. npm run db:push
// Le righe già presenti su Supabase non vengono toccate (ON CONFLICT DO NOTHING): si può rilanciare senza doppioni.
import { createClient } from '@libsql/client'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

try {
  process.loadEnvFile('.env.local')
} catch {
  /* variabili già nell'ambiente */
}

// db.ts con POSTGRES_URL impostato parla con Supabase e crea le tabelle
const { db, postgresUrl, TABLES } = await import('./db.ts')
if (!postgresUrl()) {
  console.error('Manca POSTGRES_URL (o DATABASE_URL) in .env.local')
  process.exit(1)
}
const local = createClient({ url: pathToFileURL(path.join(import.meta.dirname, 'film-info.db')).href })

// TABLES è già nell'ordine giusto per i riferimenti tra tabelle (prima users, poi il resto)
for (const table of TABLES) {
  const rs = await local.execute(`SELECT * FROM ${table}`)
  if (!rs.rows.length) {
    console.log(`${table}: vuota`)
    continue
  }
  const cols = rs.columns
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT DO NOTHING`
  // a blocchi, per non mandare transazioni enormi
  for (let i = 0; i < rs.rows.length; i += 200) {
    await db.batch(
      rs.rows.slice(i, i + 200).map((r) => ({
        sql,
        args: cols.map((_, j) => {
          const v = r[j]
          return v === undefined || v instanceof ArrayBuffer ? null : v
        }),
      })),
    )
  }
  console.log(`${table}: ${rs.rows.length} righe (quelle già presenti vengono saltate)`)
}

// gli id utente sono stati copiati così come sono: il contatore riparte dopo il più alto
await db.run("SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT COALESCE(MAX(id), 1) FROM users))")
local.close()
console.log('Fatto: dati copiati su Supabase.')
process.exit(0)
