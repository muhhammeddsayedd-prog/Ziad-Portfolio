# Ziad Karama — portfolio

One-page motion design portfolio: a 3D hero stream, the work grid (every piece), services, about and contact.
Plain HTML/CSS/JS bundled with Vite. Hosted on Vercel; every push to `main` deploys to production.

## Run it
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # → dist/
npm run preview    # serve dist/ on http://localhost:4173
```

## Edit titles, descriptions, order
Edit `src/data/copy.json`:
- `order` sets the order on the site (the first item is the large lead piece).
- Each item has a `title`, an optional `desc` (shown in the video panel) and an optional `category`.
  Filling in at least one `category` turns on the filter tabs above the grid.

## Add or replace a video
1. Put the file in `ziad-karam-hero/LANDING PAGE VIDEOS/` (this folder is not committed, because the masters are too large).
2. Add a line for it in `scripts/media-sources.mjs` with a short URL-safe `slug`.
3. Add the same slug to `order` and `items` in `src/data/copy.json`.
4. Run `npm run media`, which needs `ffmpeg`. It writes the web versions to `public/media/<slug>/`.
5. Commit and push.

The media script refuses to run if the folder contains a file it doesn't know about, so nothing is left out by accident.

## Tests
```bash
npx playwright install          # once
npm test                        # all browsers, against a local production build
BASE_URL=https://… npm test     # against a deployed site
npx html-validate dist/index.html
```
Full-page screenshots from the layout tests land in `tests/.screens/`.
