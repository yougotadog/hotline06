# Hotline06

Put `index.html`, `app.js`, and your existing `config.js` in the same GitHub Pages folder (usually the repository root).

`config.js` must define `window.APP_CONFIG` with:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `CLOUDINARY_CLOUD`
- `CLOUDINARY_PRESET`

Do not upload service-role keys. The current PIN-based client-side login is a prototype, not secure production authentication. Enable Supabase RLS and proper policies before opening this to the public.

If `app.js` fails to load, check that the file is named exactly `app.js` (lowercase), is in the same folder as `index.html`, and that the GitHub Pages deployment includes it. Open browser DevTools → Network and look for `/app.js` returning 404.
