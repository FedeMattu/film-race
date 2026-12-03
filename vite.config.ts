import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// Monta le API (/api/*) direttamente nel dev server di Vite: un solo `npm run dev`.
function apiPlugin(): Plugin {
  return {
    name: 'film-info-api',
    configureServer(server) {
      // job notifiche email (si attiva solo se SMTP è configurato)
      void import('./server/notify.ts').then((m) => m.startNotifier())
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const { handleApi } = await import('./server/api.ts')
        await handleApi(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Chiavi TMDB e SMTP restano solo lato server (niente prefisso VITE_).
  const rootDir = fileURLToPath(new URL('.', import.meta.url))
  const env = loadEnv(mode, rootDir, ['TMDB_', 'SMTP_', 'MAIL_', 'APP_URL'])
  Object.assign(process.env, env)
  return {
    // il frontend vive in frontend/; la build finisce in dist/ alla radice
    root: 'frontend',
    envDir: rootDir,
    build: { outDir: '../dist', emptyOutDir: true },
    plugins: [react(), tailwindcss(), apiPlugin()],
    resolve: { alias: { '@': fileURLToPath(new URL('./frontend/src', import.meta.url)) } },
  }
})
