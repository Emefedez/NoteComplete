# NoteComplete Apple Pencil Shortcut Relay (Cloudflare Worker)

Stateless, zero-data SSE relay that lets the **standalone NoteComplete Web App / iPad PWA** receive background Apple Pencil Squeeze / Double-Tap Shortcut triggers without leaving the app or opening Safari.

## Deploy in 1 command (Cloudflare Free Tier)

```bash
cd tools/pencil-relay-worker
npx wrangler login
npx wrangler deploy
```

Wrangler prints your worker URL, e.g.:

```text
https://notecomplete-pencil-relay.<your-subdomain>.workers.dev
```

## Connect NoteComplete

1. Either paste that URL into **Apple Pencil Shortcut → Relay URL** in NoteComplete, **or** set `SHORTCUT_RELAY_URL` in `apps/reader/pencil-shortcut.js` so every user gets it automatically.
2. In NoteComplete on iPad, tap **Turn on quick menu** → **Copy URL**.
3. Open the iPad **Shortcuts** app → **+** → **Get Contents of URL** → paste your URL → **Show More** → **Method: POST** → name it **NoteComplete Quick Menu**.
4. Go to **Settings → Apple Pencil → Squeeze → Shortcut** → select **NoteComplete Quick Menu**.
