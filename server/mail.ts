// Invio email via SMTP di Gmail (password per le app) + template HTML.
import { lookup } from 'node:dns/promises'
import path from 'node:path'
import nodemailer, { type Transporter } from 'nodemailer'

let transporter: Transporter | null = null

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)
}

async function getTransporter(): Promise<Transporter> {
  if (!mailConfigured()) throw new Error('Email non configurata: imposta SMTP_USER e SMTP_PASS in .env.local')
  if (transporter) return transporter
  const host = process.env.SMTP_HOST || 'smtp.gmail.com'
  const port = Number(process.env.SMTP_PORT || 465)
  // Nodemailer interroga direttamente i server DNS, che dietro VPN/proxy locali spesso non rispondono:
  // risolvo con il resolver di sistema e mi collego all'IP, verificando comunque il certificato su `host`.
  const { address } = await lookup(host, { family: 4 })
  transporter = nodemailer.createTransport({
    host: address,
    port,
    secure: port === 465,
    tls: { servername: host },
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS!.replace(/\s+/g, '') },
  })
  return transporter
}

const LOGO_CID = 'logo@filminfo'
// accanto a questo modulo: server/ in locale, la cartella della funzione su Vercel
const LOGO_PATH = path.join(import.meta.dirname, 'logo-email.png')

/** Indirizzo del sito in produzione: è quello che finisce nei link delle email inviate online. */
export const PRODUCTION_URL = 'https://film-race.vercel.app'

const isLocal = (u: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(u)

/**
 * Base dei link nelle email (reset password, schede, disiscrizione).
 *  - online (Vercel, anche nelle anteprime): sempre il sito di produzione; APP_URL vale solo se è un dominio
 *    pubblico (es. un dominio tuo), mai un indirizzo localhost copiato da .env.example
 *  - in locale: APP_URL oppure il dev server, dove vive il database locale con i token
 */
export function appUrl(): string {
  const configured = (process.env.APP_URL ?? '').trim()
  const url = process.env.VERCEL
    ? configured && !isLocal(configured) ? configured : PRODUCTION_URL
    : configured || 'http://localhost:5173'
  return url.replace(/\/$/, '')
}

export interface Mail {
  to: string
  subject: string
  html: string
  text: string
  unsubscribeUrl?: string
}

export async function sendMail(m: Mail) {
  return (await getTransporter()).sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: m.to,
    subject: m.subject,
    html: m.html,
    text: m.text,
    ...(m.unsubscribeUrl ? { list: { unsubscribe: m.unsubscribeUrl } } : {}),
    // logo allegato come immagine inline (Gmail non mostra SVG né immagini su localhost)
    attachments: [{ filename: 'filminfo.png', path: LOGO_PATH, cid: LOGO_CID, contentDisposition: 'inline' }],
  })
}

/* ---------------- Template ---------------- */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const poster = (p: string | null) => (p ? `https://image.tmdb.org/t/p/w342${p}` : null)
const FONT = `'Satoshi','Segoe UI',Roboto,Helvetica,Arial,sans-serif`

export function fmtDate(d: string | null) {
  if (!d) return 'Data da annunciare'
  return new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export interface MailItem {
  media_type: 'movie' | 'tv'
  id: number
  title: string
  poster_path: string | null
  overview?: string
  /** riga sotto il titolo, es. "Esce venerdì 12 dicembre" */
  note: string
}

function itemRow(it: MailItem, accent: string, cta: string) {
  const href = `${appUrl()}/${it.media_type === 'movie' ? 'film' : 'serie'}/${it.id}`
  const img = poster(it.poster_path)
  const overview = it.overview ? (it.overview.length > 180 ? it.overview.slice(0, 177).trimEnd() + '…' : it.overview) : ''
  return `
  <tr><td style="padding:0 0 14px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#18181b;border:1px solid #2e2e35;border-radius:20px">
      <tr>
        <td width="96" valign="top" style="padding:14px 0 14px 14px">
          <a href="${href}">${
            img
              ? `<img src="${img}" width="82" alt="${esc(it.title)}" style="display:block;width:82px;border-radius:12px;border:1px solid #3a3a42">`
              : `<div style="width:82px;height:123px;border-radius:12px;background:#27272a"></div>`
          }</a>
        </td>
        <td valign="top" style="padding:16px 18px 16px 16px;font-family:${FONT}">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${accent}">${it.media_type === 'movie' ? 'Film' : 'Serie TV'}</div>
          <a href="${href}" style="display:block;margin-top:4px;font-size:18px;font-weight:800;color:#fafafa;text-decoration:none">${esc(it.title)}</a>
          <div style="margin-top:4px;font-size:13px;font-weight:700;color:#fcd34d">${esc(it.note)}</div>
          ${overview ? `<div style="margin-top:8px;font-size:13px;line-height:1.5;color:#a1a1aa">${esc(overview)}</div>` : ''}
          <a href="${href}" style="display:inline-block;margin-top:12px;padding:9px 16px;border-radius:999px;border:1px solid #52525b;background:#27272a;color:#fafafa;font-size:13px;font-weight:700;text-decoration:none">${cta} &rarr;</a>
        </td>
      </tr>
    </table>
  </td></tr>`
}

function layout(opts: { preheader: string; badge: string; gradient: string; title: string; intro: string; rows: string; footer: string; unsubscribeUrl?: string }) {
  return `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#09090b">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#09090b">
<tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
    <tr><td style="padding:0 4px 18px;font-family:${FONT}">
      <a href="${appUrl()}" style="text-decoration:none;color:#fafafa;font-size:20px;font-weight:900">
        <img src="cid:${LOGO_CID}" width="36" height="36" alt="" style="display:inline-block;width:36px;height:36px;border:0;vertical-align:middle">
        <span style="vertical-align:middle;margin-left:8px">FilmInfo</span>
      </a>
    </td></tr>
    <tr><td style="border-radius:28px;border:1px solid #2e2e35;background:#111114;background-image:radial-gradient(circle at 100% 0%,rgba(217,70,239,.22),transparent 55%),radial-gradient(circle at 0% 100%,rgba(34,211,238,.14),transparent 50%);padding:28px 22px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="font-family:${FONT};padding:0 0 22px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${opts.gradient};color:#09090b;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase">${esc(opts.badge)}</span>
          <h1 style="margin:14px 0 6px;font-size:26px;line-height:1.2;font-weight:900;color:#fafafa">${esc(opts.title)}</h1>
          <p style="margin:0;font-size:15px;line-height:1.55;color:#a1a1aa">${opts.intro}</p>
        </td></tr>
        ${opts.rows}
      </table>
    </td></tr>
    <tr><td style="padding:18px 8px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#71717a;text-align:center">
      ${opts.footer}<br>
      ${
        // le email di servizio (es. reset password) non hanno link per disiscriversi
        opts.unsubscribeUrl
          ? `<a href="${opts.unsubscribeUrl}" style="color:#a1a1aa">Non voglio più ricevere queste email</a> &middot; <a href="${appUrl()}/profilo" style="color:#a1a1aa">Gestisci le notifiche</a><br>`
          : ''
      }
      Dati e immagini forniti da TMDB.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`
}

export function newReleasesMail(to: string, name: string, items: MailItem[], unsubscribeUrl: string): Mail {
  const first = items[0]!
  const subject = items.length === 1 ? `Sta per uscire: ${first.title}` : `${items.length} nuovi film in arrivo, tra cui ${first.title}`
  const html = layout({
    preheader: `${first.title} — ${first.note}`,
    badge: 'In arrivo',
    gradient: 'linear-gradient(90deg,#e879f9,#a78bfa)',
    title: items.length === 1 ? `Sta per uscire “${first.title}”` : 'Nuovi film in arrivo',
    intro: `Ciao ${esc(name)}, ${items.length === 1 ? 'è appena stato annunciato un nuovo film in uscita nelle sale italiane' : 'sono appena stati annunciati nuovi film in uscita nelle sale italiane'}. Salvalo nella tua watchlist per non perdertelo.`,
    rows: items.map((it) => itemRow(it, '#e879f9', 'Scopri di più')).join(''),
    footer: 'Ricevi questa email perché hai attivato gli avvisi sui nuovi film in arrivo.',
    unsubscribeUrl,
  })
  const text = [`Ciao ${name},`, '', 'Nuovi film in arrivo:', ...items.map((i) => `- ${i.title} (${i.note}): ${appUrl()}/film/${i.id}`), '', `Disiscriviti: ${unsubscribeUrl}`].join('\n')
  return { to, subject, html, text, unsubscribeUrl }
}

export function watchlistMail(to: string, name: string, items: MailItem[], unsubscribeUrl: string): Mail {
  const first = items[0]!
  const subject =
    items.length === 1 ? `“${first.title}” è nella tua lista: non l'hai ancora visto?` : `Hai ${items.length} titoli in lista che non hai ancora visto`
  const html = layout({
    preheader: `${first.title} ti aspetta nella lista Da vedere.`,
    badge: 'Da vedere',
    gradient: 'linear-gradient(90deg,#fbbf24,#f97316)',
    title: items.length === 1 ? `“${first.title}” ti aspetta` : 'Questi titoli ti aspettano',
    intro: `Ciao ${esc(name)}, ${items.length === 1 ? 'questo titolo è' : 'questi titoli sono'} nella tua lista <b style="color:#fafafa">Da vedere</b> da un po'. ${items.length === 1 ? "Non l'hai ancora visto? Quando lo guardi, segnalo" : 'Non li hai ancora visti? Quando li guardi, segnali'} come “Visto”: le ore finiscono nel tuo contatore.`,
    rows: items.map((it) => itemRow(it, '#fbbf24', 'Vai alla scheda')).join(''),
    footer: 'Ricevi questa email perché hai attivato i promemoria della watchlist.',
    unsubscribeUrl,
  })
  const text = [
    `Ciao ${name},`,
    '',
    'Questi titoli sono nella tua lista Da vedere:',
    ...items.map((i) => `- ${i.title} (${i.note}): ${appUrl()}/${i.media_type === 'movie' ? 'film' : 'serie'}/${i.id}`),
    '',
    `Disiscriviti: ${unsubscribeUrl}`,
  ].join('\n')
  return { to, subject, html, text, unsubscribeUrl }
}

/** Email con il link per scegliere una nuova password (valido 1 ora, una sola volta). */
export function resetPasswordMail(to: string, name: string, url: string): Mail {
  const html = layout({
    preheader: 'Il link per scegliere una nuova password vale 1 ora.',
    badge: 'Sicurezza',
    gradient: 'linear-gradient(90deg,#22d3ee,#a78bfa)',
    title: 'Reimposta la password',
    intro: `Ciao ${esc(name)}, abbiamo ricevuto una richiesta per cambiare la password del tuo account FilmInfo. Premi il pulsante per sceglierne una nuova: il link vale <b style="color:#fafafa">1 ora</b> e si può usare una volta sola.`,
    rows: `
  <tr><td style="padding:0 0 22px;font-family:${FONT}">
    <a href="${esc(url)}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:linear-gradient(90deg,#d946ef,#8b5cf6,#06b6d4);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none">Scegli una nuova password</a>
    <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#71717a">Se il pulsante non funziona, copia questo indirizzo nel browser:<br><a href="${esc(url)}" style="color:#a1a1aa;word-break:break-all">${esc(url)}</a></p>
  </td></tr>`,
    footer: 'Non sei stato tu? Ignora questa email: la tua password resta quella di prima.',
  })
  const text = [
    `Ciao ${name},`,
    '',
    'Per scegliere una nuova password del tuo account FilmInfo apri questo link (vale 1 ora, una sola volta):',
    url,
    '',
    'Non sei stato tu? Ignora questa email: la tua password resta quella di prima.',
  ].join('\n')
  return { to, subject: 'Reimposta la password di FilmInfo', html, text }
}
