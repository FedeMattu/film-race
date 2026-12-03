// Prepara il deploy su Vercel (Build Output API v3) dopo `vite build`:
//   .vercel/output/static/            → il frontend compilato (dist/)
//   .vercel/output/functions/api.func → le API in un unico file JavaScript
//   .vercel/output/config.json        → instradamento (/api/* → funzione, il resto → SPA) e cron giornaliero
// Uso: npm run build:vercel  (è il comando di build impostato in vercel.json)
import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'rolldown'

const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, '.vercel/output')
const fn = path.join(out, 'functions/api.func')

await rm(out, { recursive: true, force: true })
await mkdir(fn, { recursive: true })

// 1. frontend statico
await cp(path.join(root, 'dist'), path.join(out, 'static'), { recursive: true })

// 2. API: un solo file ESM. Il driver SQLite nativo (@libsql/client) resta fuori:
//    online si usa il client HTTP @libsql/client/web (vedi database/db.ts).
await build({
  input: path.join(root, 'server/vercel.ts'),
  platform: 'node',
  external: [/^node:/, '@libsql/client'],
  logLevel: 'warn',
  output: {
    file: path.join(fn, 'index.mjs'),
    format: 'esm',
    // un solo file, anche con gli import dinamici. Il require() usato da nodemailer (CommonJS)
    // lo aggiunge rolldown da solo con platform: 'node'.
    codeSplitting: false,
  },
})
await cp(path.join(root, 'server/logo-email.png'), path.join(fn, 'logo-email.png'))

const nodeMajor = process.versions.node.split('.')[0]
await writeFile(
  path.join(fn, '.vc-config.json'),
  JSON.stringify(
    // regione Londra: accanto al database Supabase (eu-west-2), così ogni query non attraversa l'oceano
    { runtime: `nodejs${nodeMajor}.x`, handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 60, regions: ['lhr1'] },
    null,
    2,
  ),
)

// 3. instradamento + cron (una volta al giorno alle 8:00 italiane: limite del piano gratuito)
await writeFile(
  path.join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { handle: 'filesystem' },
        { src: '^/api(?:/.*)?$', dest: '/api' },
        { src: '^/(.*)$', dest: '/index.html' },
      ],
      crons: [{ path: '/api/cron', schedule: '0 7 * * *' }],
    },
    null,
    2,
  ),
)

console.log(`Vercel: output pronto in .vercel/output (runtime nodejs${nodeMajor}.x)`)
