# Deployment runbook

Takes the project from a local commit to a live, seeded deployment.
Order matters: Supabase first (the app is useless without it), then GitHub, then Vercel.

Nothing here needs Docker.

---

## 0. Before you start — read this

**The target GitHub repository `sps1590/inventorymanagemnt` is PUBLIC.**

Migration `20260101000009_seed.sql` contains the seeded Super Admin password in plain text
(`SuperAdmin#2026`). Pushing to a public repository publishes it. Anyone who then finds your
deployed URL can sign in as the platform administrator and see every tenant's sales, Baki
ledgers and gateway credentials.

Pick one before you push:

| Option | What to do |
|---|---|
| **Make the repo private** (recommended) | This is a commercial product, not a library. GitHub → repo → Settings → General → Danger Zone → Change visibility. |
| **Keep it public, rotate immediately** | Push, deploy, then run the rotation SQL in step 5 **before** sharing the URL with anyone. |

The three *demo shop* passwords are fine either way — they unlock throwaway seeded data. Only
the Super Admin account is a real exposure.

---

## 1. Supabase

### 1.1 Create the project

1. <https://supabase.com/dashboard> → **New project**
2. Region: **Singapore (ap-southeast-1)** — closest to Bangladesh.
3. Set a database password and save it; you need it in 1.3.
4. Wait for provisioning (~2 minutes).

### 1.2 Sign the CLI in

Opens a browser, then asks you to paste a verification code back:

```powershell
npx supabase login
```

### 1.3 Link and push the schema

The project ref is the 20-character string in your dashboard URL
(`https://supabase.com/dashboard/project/<ref>`).

```powershell
npx supabase link --project-ref YOUR-PROJECT-REF
```

```powershell
npx supabase db push --remote
```

This applies all 10 migrations in order, including the seed. Expect to see each migration
listed. It connects directly to the remote database — no local stack, no Docker.

Verify (should print 10):

```powershell
npx supabase migration list --remote
```

### 1.4 Collect the keys

Dashboard → **Project Settings → API**:

| Value | Used as |
|---|---|
| Project URL | `NEXT_PUBLIC_SUPABASE_URL` |
| `anon` / publishable key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` key | `SUPABASE_SERVICE_ROLE_KEY` — **server-only, never exposed** |

### 1.5 Point your local app at it

Fill the same three values into `.env.local`, then:

```powershell
npm run dev
```

Sign in at <http://localhost:3000/login> as `superadmin@invosmart.app` / `SuperAdmin#2026`
and confirm the Super Admin panel lists three demo tenants. **Do this before deploying** — it
is much easier to debug locally than on Vercel.

---

## 2. GitHub

The repository already exists and is empty, so this is a clean first push.

```powershell
git remote add origin https://github.com/sps1590/inventorymanagemnt.git
```

```powershell
git push -u origin main
```

Git Credential Manager is installed, so the first push opens a browser for GitHub sign-in.
No personal access token needed.

---

## 3. Vercel

### 3.1 Sign in and link

```powershell
npx vercel login
```

Run this from the project root. It will ask which scope to deploy under and whether to link to
an existing project — **choose "create new project"**, do not link to `farm-manager`.

```powershell
npx vercel link
```

> The URL in the original brief pointed at a Vercel project called `farm-manager`, which is a
> different application. Deploying this into it would overwrite that project's deployments.
> Create `invosmart` (or similar) instead.

### 3.2 Set environment variables

Each command prompts for the value and asks which environments it applies to — select
**Production, Preview and Development** for all of them.

```powershell
npx vercel env add NEXT_PUBLIC_SUPABASE_URL
```

```powershell
npx vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
```

```powershell
npx vercel env add SUPABASE_SERVICE_ROLE_KEY
```

```powershell
npx vercel env add SUPER_ADMIN_EMAILS
```

```powershell
npx vercel env add NEXT_PUBLIC_ENABLE_TEST_PANEL
```

Values for the last two: `superadmin@invosmart.app` and `false`.

> Set `NEXT_PUBLIC_ENABLE_TEST_PANEL=false` in production. The QA Test Panel is super-admin
> gated, but there is no reason to expose it on a live deployment.

Optional, only if you want real AI invoice scanning rather than the offline fixture:

```powershell
npx vercel env add OCR_PROVIDER
```

```powershell
npx vercel env add ANTHROPIC_API_KEY
```

(`OCR_PROVIDER` = `anthropic`.)

### 3.3 Deploy

```powershell
npx vercel --prod
```

### 3.4 Tell Supabase about the URL

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: your production URL
- **Redirect URLs**: add `https://YOUR-DOMAIN.vercel.app/auth/callback`

Email confirmation links break without this.

Then set `NEXT_PUBLIC_SITE_URL` to the same production URL and redeploy:

```powershell
npx vercel env add NEXT_PUBLIC_SITE_URL
```

```powershell
npx vercel --prod
```

---

## 4. Smoke test

In order, on the live URL:

1. `/` — landing page renders, pricing shows the free plan and the ৳300 add-on.
2. `/login` — sign in as `demo.pharmacy@invosmart.app` / `DemoPharma#2026`.
3. `/dashboard` — stat tiles are populated, charts render.
4. `/pos` — search `Napa`; the shelf location and a short-dated badge appear.
5. Add it, complete a cash sale, confirm the receipt prints.
6. `/baki` — ageing buckets are populated; open a customer and record a payment.
7. `/inventory/alerts` — the expired Alatrol batch shows in red.
8. Switch language to **বাংলা** — navigation, POS and amounts all switch, including digits.
9. Sign out, sign in as Super Admin, open `/super-admin` — three tenants listed with GMV.

If step 3 is empty but step 2 worked, the migrations applied but the seed did not — re-run
`npx supabase db push --remote --include-all`.

---

## 5. Rotate the Super Admin password

**Do this immediately if the repository is public.** Supabase Dashboard → SQL Editor:

```sql
-- 1. Set a new password for the platform administrator
update auth.users
   set encrypted_password = extensions.crypt('<A-STRONG-NEW-PASSWORD>', extensions.gen_salt('bf'))
 where email = 'superadmin@invosmart.app';

-- 2. Remove the Super Admin row from the demo credential list.
--    That table exists to display throwaway demo logins in the UI; the
--    platform owner's own password does not belong in it.
delete from public.demo_accounts
 where email = 'superadmin@invosmart.app';
```

The three demo shop accounts can stay as they are — they hold only seeded data.

---

## 6. Afterwards

**Redeploys.** Vercel builds on every push to `main` once the GitHub integration is connected
(Vercel dashboard → Project → Settings → Git). Until then, deploy with `npx vercel --prod`.

**Schema changes.** Add a new file under `supabase/migrations/`, then:

```powershell
npx supabase db push --remote
```

```powershell
npx supabase gen types typescript --project-id YOUR-PROJECT-REF > lib/types/supabase.ts
```

Never edit an applied migration — add a new one. Never hand-edit `lib/types/supabase.ts`.

**Production hardening**, in rough priority order:

1. Turn on email confirmation — `supabase/config.toml` has
   `auth.email.enable_confirmations = false` for local convenience. The hosted project controls
   this in Dashboard → Authentication → Providers → Email.
2. Set up database backups (Supabase → Database → Backups).
3. Configure the SMS / WhatsApp / SMTP gateways in `/super-admin → Gateways` before selling the
   notification add-on. Until then reminders record as `queued` and nothing is dispatched.
4. Consider deleting the three demo tenants once you have real customers:
   `delete from public.tenants where is_demo;` — this cascades to all their data.
