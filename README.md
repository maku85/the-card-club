# The Card Club

Archivio di regole di giochi di carte (napoletane, francesi, tedesche e mazzi speciali), in italiano.
Online su [thecardclub.netlify.app](https://thecardclub.netlify.app).

![Home di The Card Club: titolo, ricerca, filtri e prime card dei giochi](docs/preview.webp)

- Catalogo con ricerca, filtri e preferiti
- Regole con tavolo virtuale, stampa e condivisione
- Segnapunti, con la partita salvata nel browser
- Glossario, schede dei mazzi e Combinatore (propone un gioco in base a giocatori, tempo e difficoltà)
- PWA installabile: home e regole sono disponibili offline

## Sviluppo

Next.js (App Router) e React, con export statico. Servono pnpm e Node.js 22.18 o successivo (`pnpm test` esegue TypeScript senza compilarlo).

```bash
pnpm install
pnpm dev       # http://localhost:3000, senza service worker
pnpm build     # export statico in out/
pnpm start     # serve out/ in locale (dopo pnpm build)
pnpm validate:data # controlla catalogo, regolamenti e copertine
pnpm test      # test con node:test
pnpm lint      # Biome; pnpm lint:fix per correggere
```

Per verificare l’export in Chromium, esegui `pnpm exec playwright install chromium`, `pnpm build` e `pnpm test:browser`. GitHub Actions esegue lint, test unitari, build e test in Chromium su ogni pull request.

`dev` e `build` usano webpack (`--webpack`) perché `@ducanh2912/next-pwa` non supporta Turbopack.

Questa versione di Next.js ha cambiamenti incompatibili con le precedenti: prima di scrivere codice leggi [AGENTS.md](AGENTS.md).

## Struttura

| Percorso | Contenuto |
| --- | --- |
| `src/app/` | Pagine, stili globali, sitemap, robots, pagina offline |
| `src/components/` | Catalogo, card, finestre (glossario, mazzi, Combinatore, segnapunti) |
| `src/lib/` | Lettura dei dati, formattazione, salvataggio del segnapunti |
| `src/data/games.json` | Catalogo dei giochi (metadati, filtri, tavolo virtuale, punteggio) |
| `src/data/rules/<id>.md` | Regole di ogni gioco |
| `src/data/glossary.json`, `src/data/mazzi.json` | Glossario e schede dei mazzi |
| `public/images/decks/*.webp` | Copertine dei mazzi, usate anche come immagini Open Graph |

## Aggiungere un gioco

1. Aggiungi una voce a `src/data/games.json`. I campi sono descritti dal tipo `Game` in `src/types/index.ts`.
2. Crea `src/data/rules/<id>.md` con lo stesso `id` e il frontmatter richiesto:

   ```yaml
   id: nome-stabile
   title: Nome del gioco
   variant: Variante precisa descritta, con numero di giocatori
   reviewed: YYYY-MM-DD
   setup: Mazzo, distribuzione e disposizione iniziale
   object: Condizione per vincere
   variants: Varianti coperte dalla scheda, se presenti
   ```

   `setup`, `object` e `variants` sono facoltativi per la pagina; `id`, `title`, `variant` e `reviewed` sono richiesti per una nuova scheda editoriale. Usa la data ISO dell’ultima verifica delle regole.
3. Se vuoi, aggiungi `scoring` alla voce: `categories` crea una riga del segnapunti per ogni categoria, `winTarget` indica i punti per vincere.

### Ordine delle sezioni

Organizza il corpo della scheda in questo ordine, adattandolo al gioco:

1. **Carte e valori** — mazzo, ranghi e valori usati nel gioco.
2. **Preparazione** — distribuzione e disposizione iniziale; indica come risolvere una distribuzione da rifare.
3. **Primo turno** — chi inizia e cosa può fare per primo.
4. **Svolgimento** — azioni legali, catture o prese, obblighi e passaggi tra turni.
5. **Fine della mano** — come si raccolgono le carte residue e quando il conteggio non assegna bonus.
6. **Punteggio** — ogni categoria, i pareggi per categoria e le eventuali eccezioni.
7. **Fine partita** — soglia di vittoria e spareggio se più persone o squadre la raggiungono insieme.
8. **Varianti** — solo le varianti effettivamente spiegate; separale dalla versione principale.
9. **Fonti e revisione** — collegamenti diretti alle sezioni consultate e data `reviewed` del frontmatter.

Se il gioco non usa punti o spareggi, dichiaralo nella sezione pertinente. Le regole devono spiegare una partita completa senza rimandare a un’altra scheda per preparazione, primo turno o conteggio.

Spider Solitaire e Scopa sono le schede di riferimento per questo modello: dichiarano la variante, citano sezioni specifiche delle fonti e riportano l’ultima data di verifica.

Pagina, sitemap e disponibilità offline si generano al build, dopo aver validato i dati del catalogo. Il controllo segnala il nome del gioco e il campo da correggere.

## Offline

Il service worker è generato a ogni build. `next.config.mjs` mette in cache la home, tutte le regole elencate in `games.json`, i file per la navigazione interna e le copertine dei mazzi. `pnpm build` aggiorna le revisioni in `out/sw.js` usando i byte dei file esportati, inclusi i riferimenti agli asset di Next.js. Una copertina identica mantiene la stessa revisione. Anche a sorgenti invariati, il nuovo ID di build di Next.js cambia l’HTML e i file per la navigazione interna.

Dopo `pnpm build`, `pnpm test:browser -- e2e/offline.spec.mjs` verifica l’export con il service worker attivo e la rete disattivata.

In `pnpm dev` il service worker è disattivato: per provarlo in locale usa `pnpm build && pnpm start`.

## Dati salvati nel browser

Non c'è un backend. Tutto resta nel `localStorage` dell'utente:

- `carte.favorites.v1`: preferiti
- `carte.scoreboard.v2.<id>`: partita in corso per gioco (`generic` per il segnapunti della home)
- `carte.scoreboard.v1.<id>`: salvataggio precedente, conservato dopo il passaggio a v2. Scopone e Tressette chiedono di confermare le coppie. Le partite individuali con un numero di giocatori fuori dalle regole attuali si possono consultare sotto «Partita precedente».

## Deploy

Netlify pubblica `out/` secondo `netlify.toml`. I push su `main` vanno in produzione, le pull request generano una deploy preview.

Variabili d'ambiente, tutte opzionali:

- `NEXT_PUBLIC_SITE_URL`: URL pubblico per canonical, sitemap e Open Graph (predefinito `https://thecardclub.netlify.app`)
- `NEXT_PUBLIC_CF_BEACON_TOKEN`: attiva Cloudflare Web Analytics
