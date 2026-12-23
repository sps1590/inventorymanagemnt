# Deployment runbook

Takes the project from a local commit to a live, seeded deployment.
Order matters: Supabase first (the app is useless without it), then GitHub, then Vercel.

Nothing here needs Docker.

---

## 0. Before you start — read this

**The target GitHub repository `sps1590/inventorymanagemnt` is PUBLIC.** Nothing in it unlocks
a running deployment, and it must stay that way.

The seed used to hard-code the Super Admin password, which published a working administrator
credential to every clone. It no longer does: `20260101000009_seed.sql` assigns that account a
random password nobody sees, and you set a real one yourself in step 5. An earlier revision of
this repository did contain the literal `SuperAdmin#2026`, so it is **permanently in the git
history** — harmless only because no live deployment accepts it any more. If you build on an
old checkout, set the password again before exposing the URL.

What is safe to publish, and what is not:

| | |
|---|---|
| **Safe** | The three demo *shop* passwords. They unlock throwaway seeded data in demo tenants, and the spec asks for them to be visible. |
| **Safe** | `NEXT_PUBLIC_SUPABASE_URL` and the publishable key. They are designed for browsers, and RLS is what protects the data. |
| **Never** | `SUPABASE_SERVICE_ROLE_KEY`. It bypasses RLS entirely. Vercel environment variables and `.env.local` only — `.env.local` is gitignored. |
| **Never** | The Super Admin password, and `SUPABASE_DB_URL` (it embeds the database password). |

Making the repository private is still reasonable for a commercial product — GitHub → repo →
Settings → General → Danger Zone → Change visibility — but it is no longer load-bearing for
security.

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

The seed gives `superadmin@invosmart.app` a random password that is never printed, so set one
for yourself first — Supabase Dashboard → SQL Editor, or `psql`:

```sql
update auth.users
   set encrypted_password = extensions.crypt('<A-PASSWORD-FOR-LOCAL-DEV>', extensions.gen_salt('bf')),
       updated_at = now()
 where email = 'superadmin@invosmart.app';
```

Then sign in at <http://localhost:3000/login> and confirm the Super Admin panel lists three
demo tenants. **Do this before deploying** — it is much easier to debug locally than on
Vercel.

> If you reset the local database often, set the password once at the database level and the
> seed will pick it up on every reset:
> `alter database postgres set invosmart.super_admin_password = '<A-PASSWORD-FOR-LOCAL-DEV>';`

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

There is nothing else to set for invoice scanning. It runs in the shopkeeper's browser from
assets on our own origin — no key, no account, no per-scan charge. `OCR_PROVIDER` only needs
setting to run the offline fixture (`mock`) on a demo deployment.

### 3.3 Deploy

```powershell
npx vercel --prod
```

### 3.4 Tell Supabase about the URL

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: your production URL
- **Redirect URLs**: add `https://YOUR-DOMAIN.vercel.app/auth/callback`

Email confirmation links break without this. This is the only place the production URL has to
be registered — the app itself never reads a configured site URL. `app/auth/callback/route.ts`
takes the origin from the incoming request and `app/(auth)/register/page.tsx` uses
`window.location.origin`, so both follow whatever domain the user actually arrived on, and
preview deployments work without extra configuration.

`NEXT_PUBLIC_SITE_URL` is therefore optional. It is listed in `.env.example` for completeness,
but no code path depends on it; if you add a custom domain later, update Supabase's **Site URL**
and **Redirect URLs** and nothing else.

---

## 4. Smoke test

In order, on the live URL:

1. `/` — landing page renders and says every feature is free; no price appears anywhere.
2. `/login` — sign in as `demo.pharmacy@invosmart.app` / `DemoPharma#2026`.
3. `/dashboard` — stat tiles are populated, charts render.
4. `/pos` — search `Napa`; the shelf location and a short-dated badge appear.
5. Add it, complete a cash sale, confirm the receipt prints.
6. `/baki` — ageing buckets are populated; open a customer and record a payment.
7. `/inventory/alerts` — the expired Alatrol batch shows in red.
8. Switch language to **বাংলা** — navigation, POS and amounts all switch, including digits.
9. Sign out, sign in as Super Admin (section 5 sets that password), open `/super-admin`
   — three tenants listed with GMV, and the demo-account list shows the three shops only.

If step 3 is empty but step 2 worked, the migrations applied but the seed did not — re-run
`npx supabase db push --remote --include-all`.

---

## 5. Set the Super Admin password

The seed does not ship a password for `superadmin@invosmart.app`. It assigns a random one that
is never printed or stored anywhere readable, so a fresh deploy of this repository has no known
administrator credential — you have to set one on purpose. Supabase Dashboard → SQL Editor:

```sql
update auth.users
   set encrypted_password = extensions.crypt('<A-STRONG-PASSWORD>', extensions.gen_salt('bf')),
       updated_at = now()
 where email = 'superadmin@invosmart.app';
```

Generate the password with a password manager, paste it into the statement, and store it in
that manager — not in a file in this repository, and not in `demo_accounts`. A check
constraint (`demo_accounts_no_super_admin_chk`, migration 0014) rejects any attempt to put an
administrator row in that table, because it stores passwords in plaintext for the one-click
demo sign-in and the platform owner's credential has no business being there.

Run the same statement whenever you need to rotate. Nothing else has to change: the app reads
nothing but the bcrypt hash in `auth.users`, and sessions already issued stay valid until they
expire, so sign out everywhere afterwards if the old password may be known.

The three demo shop accounts can stay as they are — they hold only seeded data, and their
passwords are published in the README on purpose.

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
3. Consider deleting the three demo tenants once you have real customers:
   `delete from public.tenants where is_demo;` — this cascades to all their data.

There is deliberately **no** step here about configuring SMS / WhatsApp / SMTP gateways. All
three are metered, InvoSmart is free to the shops that use it, and the product ships no gateway
credentials: a reminder renders as a preview the shopkeeper sends from their own phone. See
`FREE-SERVICES.md`.

---

## 7. Staying live on the free tier

Deploying is not the hard part. **Staying up is**, and neither of the two limits below arrives
as a bill or a warning email.

### Supabase Free pauses after ~7 days idle

A paused project's hostname stops resolving altogether. The Vercel deployment stays `Ready` and
the landing page still loads, so it looks like the app is fine — but no one can sign in and every
data page comes up empty.

**Prevention:** open the app and sign in at least once a week. A shop using it daily never hits
this; a quiet development month does.

**Cure:** Supabase dashboard → the project → **Restore project**. A few minutes.

### Only 2 active free projects per account

If two other projects are already active, Supabase **refuses** to restore a third:

> The following organization members have reached their maximum limits for the number of active
> free projects … they will need to either delete, pause or upgrade one or more of these projects.

Pause one you can spare — dashboard → that project → Settings → General → **Pause project**.
Pausing keeps every row; it is reversible. Then restore InvoSmart.

### Vercel Hobby is non-commercial

A licence term, not a meter. It holds while the app is free to its users. Charge a shop anything
and you need Vercel Pro or one of the free alternatives in `FREE-SERVICES.md`.

### If it is already broken

`GUIDELINE.md` → *When the app will not open* is a four-step decision tree that identifies which
of these it is, in order of how often each has actually happened.
