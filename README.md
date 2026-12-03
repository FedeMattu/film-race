# FilmInfo

Sito per scoprire film e serie TV con i dati di [TMDB](https://www.themoviedb.org/):
home con **Ultimi trailer**, **Cosa è popolare** e **Visione gratuita**, ricerca, pagine di dettaglio,
account utente con **Mi piace** e **contatore delle ore di visione**.

## Avvio

Requisiti: Node.js 24+ (usa `node:sqlite` integrato e l'esecuzione nativa di TypeScript).

1. Copia `.env.example` in `.env.local` e inserisci la chiave TMDB (API Key v3 **oppure** Read Access Token v4).
2. `npm install`
3. `npm run dev` → http://localhost:5173

Produzione: `npm run build && npm start` (porta `PORT`, default 3000).

## Come funziona

- **Frontend**: React 19 + react-router, Tailwind CSS 4, font Satoshi (Fontshare). Tema scuro con vetro sfocato, bordi e angoli arrotondati.
- **Backend** (`server/`): API JSON montate dentro il dev server di Vite (`vite.config.ts`) e servite da `server/index.ts` in produzione.
  La chiave TMDB resta sul server: il browser parla solo con `/api/*`.
- **Struttura**: `frontend/` (React, Vite), `server/` (API Node), `database/` (schema `db.ts` e file SQLite `film-info.db`, creato automaticamente).
- **Auth**: password con hash `scrypt` + salt, sessione in cookie `HttpOnly` (30 giorni).
- **Ore di visione**: ogni Mi piace equivale a "visto". La durata è calcolata lato server da TMDB:
  - film → `runtime`
  - serie → numero di episodi × durata media dell'episodio (fallback: durata dell'ultimo episodio, poi 45 min)
- **Visione gratuita**: titoli con monetizzazione `free`/`ads` in Italia; se in Italia ce ne sono meno di 8 si usa il catalogo USA (indicato nella sezione).

## API

| Metodo | Percorso | Descrizione |
| --- | --- | --- |
| GET | `/api/home/hero` · `/api/home/totals` | Tendenze del giorno, totale film/serie su TMDB |
| GET | `/api/home/trailers?type=movie\|tv` | Ultimi trailer |
| GET | `/api/home/popular?type=all\|movie\|tv` | Popolari |
| GET | `/api/home/free?type=movie\|tv` | Visione gratuita |
| GET | `/api/media/:type/:id` · `/api/search?q=` | Dettaglio, ricerca |
| POST | `/api/auth/register` · `/login` · `/logout`, GET `/api/auth/me` | Account |
| GET/PATCH | `/api/profile` | Profilo e lista dei Mi piace |
| PUT/DELETE | `/api/likes/:type/:id` | Aggiunge/rimuove un Mi piace (ritorna i minuti totali) |
