// Server di produzione: API + file statici di `dist/`.
// Avvio: npm run build && npm start
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { handleApi } from './api.ts'
import { startNotifier } from './notify.ts'

try {
  process.loadEnvFile('.env.local')
} catch {
  /* nessun .env.local: si usano le variabili d'ambiente */
}

const dist = path.resolve(process.cwd(), 'dist')
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}

const server = createServer(async (req, res) => {
  if (req.url?.startsWith('/api/')) return handleApi(req, res)
  const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
  let file = path.join(dist, path.normalize(urlPath))
  if (!file.startsWith(dist)) {
    res.writeHead(403).end()
    return
  }
  try {
    if (!(await stat(file)).isFile()) throw new Error()
  } catch {
    file = path.join(dist, 'index.html') // fallback SPA
  }
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end('Not found')
  }
})

const port = Number(process.env.PORT ?? 3000)
server.listen(port, () => console.log(`FilmInfo in ascolto su http://localhost:${port}`))
startNotifier()
