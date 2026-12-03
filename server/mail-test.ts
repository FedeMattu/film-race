// Invia le due email di esempio, con dati reali da TMDB, per verificare SMTP e template.
// Uso: npm run mail:test            → all'indirizzo MAIL_TEST_TO, altrimenti a SMTP_USER
//      npm run mail:test -- altro@indirizzo.it
try {
  process.loadEnvFile('.env.local')
} catch {
  /* variabili d'ambiente già impostate */
}

const { newReleasesMail, sendMail, watchlistMail, appUrl } = await import('./mail.ts')
const { fetchUpcoming, releaseItem, watchlistNote } = await import('./notify.ts')
const { tmdb } = await import('./tmdb.ts')

const to = process.argv[2] || process.env.MAIL_TEST_TO || process.env.SMTP_USER
if (!to) throw new Error('Nessun destinatario: imposta SMTP_USER o passa un indirizzo')
const unsub = `${appUrl()}/profilo`

// 1) "Sta per uscire": il film in arrivo più atteso
const upcoming = await fetchUpcoming()
const r1 = await sendMail(newReleasesMail(to, 'Test', upcoming.slice(0, 1).map(releaseItem), unsub))
console.log('✔ "Sta per uscire" inviata:', r1.messageId, '→', (r1.accepted ?? []).join(', '))

// 2) Promemoria watchlist: due titoli "in lista da 8 giorni"
const added = new Date(Date.now() - 8 * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')
const [m, t] = await Promise.all([tmdb('/movie/157336'), tmdb('/tv/1399')])
const r2 = await sendMail(
  watchlistMail(
    to,
    'Test',
    [
      { media_type: 'movie', id: m.id, title: m.title, poster_path: m.poster_path, overview: m.overview, note: watchlistNote(added, m.release_date) },
      { media_type: 'tv', id: t.id, title: t.name, poster_path: t.poster_path, overview: t.overview, note: watchlistNote(added, null) },
    ],
    unsub,
  ),
)
console.log('✔ Promemoria watchlist inviato:', r2.messageId, '→', (r2.accepted ?? []).join(', '))
