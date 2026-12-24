# FilmInfo

Sito per scoprire film e serie TV con i dati di [TMDB](https://www.themoviedb.org/):
home con **Ultimi trailer**, **Cosa è popolare** e **Visione gratuita**, ricerca, pagine di dettaglio,
account utente con **Mi piace** e **contatore delle ore di visione**.

## Avvio

Requisiti: Node.js 24+ (esecuzione nativa di TypeScript).

1. Copia `.env.example` in `.env.local` e inserisci la chiave TMDB (API Key v3 **oppure** Read Access Token v4).
2. `npm install`
3. `npm run dev` → http://localhost:5173

In locale il database è il file SQLite `database/film-info.db`. Se in `.env.local` metti `POSTGRES_URL`, anche in locale si usa Supabase.

Produzione su un server Node: `npm run build && npm start` (porta `PORT`, default 3000).

## Deploy su Vercel

Su Vercel il frontend è servito come file statici e le API (`server/`) girano in un'unica funzione.
Il database è il **Postgres di Supabase**, perché il disco di Vercel si azzera. Le tabelle vengono create
da sole alla prima richiesta, con RLS attivo: le API pubbliche di Supabase non possono leggerle, solo il server.
`vercel.json` imposta già il comando di build (`npm run build:vercel`, che genera `.vercel/output`).

1. **Database Supabase**: nel progetto Supabase → *Connect* → *Connection string* → **Transaction pooler**
   (porta `6543`), con la password del database al posto di `[YOUR-PASSWORD]`.
   Se hai collegato Supabase a Vercel con l'integrazione, la variabile `POSTGRES_URL` c'è già.
   `SUPABASE_URL` e le chiavi anon/service non servono: il server parla direttamente con Postgres.
2. **Copia i dati locali** (facoltativo, per tenere utenti e like): aggiungi `POSTGRES_URL` a `.env.local`,
   poi `npm run db:push`. Si può rilanciare: le righe già presenti vengono saltate.
3. **Progetto Vercel**: *Add New → Project* → importa il repo. Lascia Framework Preset su *Other*
   e non cambiare Build/Output: li prende da `vercel.json`. In *Settings → General* scegli Node.js **24.x**.
4. **Variabili d'ambiente** (*Settings → Environment Variables*):

   | Variabile | Valore |
   |---|---|
   | `TMDB_API_KEY` o `TMDB_READ_TOKEN` | la chiave TMDB |
   | `POSTGRES_URL` (o `DATABASE_URL`) | la stringa del passo 1 |
   | `CRON_SECRET` | una stringa casuale lunga (protegge `/api/cron`) |
   | `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | per le email: notifiche e link "password dimenticata" (senza, online il reset non funziona) |
   | `APP_URL` | facoltativa: solo se usi un dominio tuo. Senza, i link nelle email (anche "reimposta password") portano sempre a https://film.federicomatturro.it, anche se l'email parte dal PC; un valore localhost viene ignorato |

5. **Deploy** (o *Redeploy* dopo aver cambiato le variabili). Ogni `git push` su `main` ripubblica.

Il job delle email e della classifica giornaliera gira con un **Vercel Cron** alle 8:00 (ora italiana)
invece che ogni ora: il piano gratuito permette una sola esecuzione al giorno.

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
