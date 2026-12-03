// Punto d'ingresso della funzione Vercel: tutte le richieste /api/* arrivano qui.
// Viene impacchettato da server/vercel-build.ts in .vercel/output/functions/api.func/index.mjs
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleApi } from './api.ts'

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleApi(req, res)
}
