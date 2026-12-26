# LovePDFReader

A PDF reader that makes reading a PDF feel like studying a real book: coloured highlighters, sticky notes, chapter summaries and a notebook that collects them all, with reading lighting, ambient sounds and mood presets. It works on laptop, tablet and phone, and can be installed as an app.

The requirements, decisions and change log are in [docs/BRD.md](docs/BRD.md), which is the source of truth for every change.

## Stack

- React + TypeScript + Vite, PDF.js for rendering
- Supabase: sign-in, Postgres with row-level security, private file storage, one Edge Function for admin actions
- Vercel hosting, deployed automatically from `main`
- Installable app (vite-plugin-pwa); ambient sounds are generated with Web Audio

## Run it locally

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the Supabase project URL and the publishable (anon) key.
   Never put the service_role or secret key in `.env`: it must stay server-side.
3. `npm run dev`

`npm run build` checks the types and builds to `dist/`; `npm run lint` runs oxlint.

## Database

Run the files in `supabase/migrations/` in order, once each, in Supabase Dashboard → SQL Editor:

| File | What it does |
|---|---|
| `0001_init.sql` | Tables, row-level security, storage bucket, admin functions |
| `0002_make_admin.sql` | Makes the master account an admin (edit the email first) |
| `0003_document_thumbnail.sql` | Library cover thumbnails |
| `0004_sticky_note_chapter.sql` | Sticky notes remember their chapter |

The admin Edge Function is in `supabase/functions/admin-users` and uses the service key from Supabase's own secrets, never from this repo.

## Release checklist (BR-2.6)

Before calling a version done:

- [ ] Vercel → Project → Settings → Environment Variables has `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- [ ] Supabase → Authentication → URL Configuration: **Site URL** is the live address, and **Redirect URLs** include it
- [ ] Every migration above has been run
- [ ] The `admin-users` Edge Function is deployed
- [ ] On the live site: sign in, open a book, highlight, add a note, Pause, and reopen on another device
- [ ] On a phone: install the app from the Account tab, and open it once with no connection
