# LovePDFReader: Setup

## 1. Supabase project (one time)

1. Go to https://supabase.com, sign in (GitHub is easiest) and click **New project**. Pick a region close to you and save the database password somewhere safe.
2. **Create the database:** Dashboard → **SQL Editor** → New query → paste all of `supabase/migrations/0001_init.sql` → **Run**.
3. **Turn off public sign-up:** Dashboard → **Authentication → Sign In / Providers** → turn **off** "Allow new users to sign up" → Save.
4. **Create the master user:** Dashboard → **Authentication → Users → Add user → Create new user**. Enter email and password and tick **Auto Confirm User**.
5. **Make them admin:** SQL Editor → run the line from `supabase/migrations/0002_make_admin.sql`, with your email filled in.
6. **Deploy the admin function:** Dashboard → **Edge Functions → Deploy a new function → Via Editor**. Name it exactly `admin-users`, replace the sample code with all of `supabase/functions/admin-users/index.ts`, then **Deploy**.
7. **Connect the app:** Dashboard → **Project Settings → API Keys**. Copy the **Project URL** and the **publishable (or anon) key**.
   Copy `.env.example` to `.env` in the project root and fill in both values.
   ⚠️ Never put the `service_role` / secret key in `.env` or in chat.

## 2. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173, log in as the master user, and open **Admin** to create readers.
