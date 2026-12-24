# InvoSmart — operating guideline

How to run this system, keep it alive on free infrastructure, and fix it when it stops.

Three other documents cover the rest, and this one does not repeat them:

| For | Read |
|---|---|
| Putting it live from scratch | `DEPLOYMENT.md` |
| Using the app as a shop owner | `manual-en.md` / `manual-bn.md`, or `/help` inside the app |
| What every service costs | `FREE-SERVICES.md` |
| What changed and when | `../CHANGELOG.md` |

---

## 1. What this is, in one paragraph

A multi-tenant inventory, POS and **Digital Baki Khata** (credit ledger) for Bangladeshi grocery
shops, pharmacies and restaurants. Next.js 15 App Router on Vercel, Supabase Postgres with row
level security, six languages with right-to-left support, invoice OCR that runs in the
shopkeeper's own browser. Every feature is free to every shop and nothing in it is metered.

---

## 2. When the app will not open

Work down this list in order. Each step tells you what you would see and what to do.

### Step 1 — Does the landing page load?

Open `https://invosmart-steel.vercel.app`.

- **Nothing loads, browser error** → Vercel is the problem. Go to step 2.
- **The landing page loads but you cannot sign in, or pages are blank after login** → the
  database is the problem. **This is by far the most likely case.** Skip to step 3.

The landing page is mostly static and does not need the database, so it keeps working even when
everything behind it is dead. *A loading landing page does not mean the app is fine.*

### Step 2 — Is the deployment healthy?

```powershell
npx vercel ls
```

Look at the newest `invosmart` row. `● Ready` means Vercel has done its job and the fault is
elsewhere — go to step 3. `● Error` means the build failed: read it with

```powershell
npx vercel inspect <the-deployment-url> --logs
```

A build failure here is most often `next/font/google` failing to reach Google Fonts at build
time. It is a known flake, documented in the README: **redeploy and it passes.** It does not
affect users, only builds.

### Step 3 — Is the Supabase project awake?

This is the one that bites. **Supabase Free pauses a project after about 7 days without
activity.** A paused project's hostname stops resolving entirely, so the app cannot even fail
gracefully — logins hang or error, and every page that reads data comes up empty.

Check it in the dashboard (`supabase.com/dashboard` → the project card shows **Paused**), or:

```powershell
curl -s -o /dev/null -w "%{http_code}" https://YOUR-PROJECT-REF.supabase.co/auth/v1/health
```

- `200` → the database is awake; the fault is elsewhere. Go to step 4.
- `000` or a timeout → **the project is paused.** Restore it: dashboard → the project →
  **Restore project**. It takes a few minutes.

**If Restore is refused**, read the message carefully. The free plan allows **only 2 active
projects per account**. If two others are already running, Supabase will not resume this one
until you pause one of them — dashboard → the project you can spare → Settings → General →
**Pause project**. Pausing keeps all data; it is reversible.

> This is exactly what happened on 2026-12-23. The code was fine, the deployment was `Ready`,
> and the app was unusable because the database had paused and both free slots were taken by
> other projects.

### Step 4 — Database awake, deployment Ready, still broken?

Now it is worth reading logs.

```powershell
npx vercel inspect <the-deployment-url> --logs
```

and Supabase dashboard → **Logs** → *API* / *Postgres*. The usual causes, in order of how often
they have actually occurred here:

1. **Environment variables missing or wrong on Vercel** — especially after creating a *new*
   Supabase project, which changes the URL and both keys. Vercel → Project → Settings →
   Environment Variables, then **redeploy** (changing a variable does not redeploy by itself).
2. **Supabase does not know the site URL** — Authentication → URL Configuration must list the
   Vercel domain, or sign-in redirects fail.
3. **A migration was never pushed**, so the app queries a table that is not there.

---

## 3. Keeping it alive

| Risk | What happens | What to do |
|---|---|---|
| **Supabase pauses after ~7 days idle** | App dies completely | Open the app, or run any query, at least **once a week**. A real shop using it daily never hits this. During quiet development, a weekly visit is enough. |
| **Only 2 active free Supabase projects** | A paused project cannot be restored | Keep InvoSmart as one of the two. Pause projects you are not using. |
| **Vercel Hobby is non-commercial** | A licence term, not a meter — no warning | Fine while the app is free to shops. The day you charge, move to Vercel Pro or Cloudflare Workers. |
| **The database holds the only copy of real shop data** | Data loss is permanent | Turn on backups: Supabase → Database → **Backups**. Do this before any real shop relies on it. |
| **Email confirmation is off** | Anyone can register with any address | Supabase → Authentication → Providers → Email → enable confirmations before real customers. |

### The weekly habit, in one line

Open the app once a week and sign in. That alone prevents the failure that has taken this
system down.

### When the shop's own internet goes down

This one needs no fixing. Keep selling.

| What you see | What it means | What to do |
|---|---|---|
| Grey **Offline** pill in the corner, and a notice on the POS screen | The device has no connection. The till still works. | Nothing. Carry on selling. |
| The receipt says **"Saved on this device"** and the invoice number is a dash | The sale is on the phone, not yet in the shop's books. It will be sent on its own. | Hand it over as usual, or send the invoice when the line returns. |
| Amber pill with a number, e.g. **3 waiting to send** | Three sales are still on the device. | Nothing. Tap it if you want to try now. |
| Red pill, **Needs your attention** | The shop could not accept a sale when it was sent — nearly always because the stock had gone while the phone was offline. **Nothing was recorded.** | Open it, read the reason. If the sale is still right, **Try again**. If it never should have happened, **Discard**. |

Two things worth knowing:

- **The app opens with no connection.** You get the till and the queue. Reports, the Baki
  ledger, settings and Super Admin need the line — the app says so instead of showing a broken
  screen.
- **Open the app once while connected before you rely on this.** The device learns the shop's
  products, prices and customers from that visit. A phone that has never been online with the
  app signed in has nothing to sell from.

Sales are sent in the order they were made, and a sale can never be recorded twice no matter how
many times it is retried — the shop's database recognises it.

### Sending the receipt on WhatsApp

| What you see | What it means | What to do |
|---|---|---|
| A **mobile number** box under the walk-in / registered customer buttons | Optional. It is how the receipt reaches the customer's phone. | Leave it empty for an anonymous sale, or type the number. Nothing else is asked for. |
| WhatsApp opens by itself after the sale, message already written | The receipt is ready to go from **your own** WhatsApp number. | Tap send. |
| Nothing opened | The browser blocked the new window, or there is no WhatsApp on the device. | Tap **Send on WhatsApp** on the receipt. If the browser asks about pop-ups, allow them for this site. |
| A sale held on the device | The message is sent straight away even though the sale has not reached the shop's books. | Nothing. The customer gets the amount in writing; the invoice number follows when the line returns. |
| A **Regular customer** tick under the number | Only shown when the number is new to the shop. | Tick it to keep the number. After the sale, a popup asks for a name — only a name. Skipping it is fine; the sale still stands. |
| *“This number is already …”* under the box | The shop already keeps that number, so there is nothing to add. | Nothing. Sell as usual. |
| The message says *“12 items”* instead of listing them | The cart was longer than eight lines, so the message carries the total and a link to the full receipt. | Nothing. The customer taps the link to see every line. |
| *“Change your password?”* after signing in | You are still on the password you were given. | Change it, or tap **Not now** — it will not ask again this visit, and nothing is withheld. |
| Forgotten the password | No email is involved. | **Forgot your password?** on the sign-in page: your login, your registered mobile number, and the new password twice. |
| *“That login and mobile number do not match”* | One of the two is wrong, or the shop registered a different number. | Try the other number the shop uses. If neither works, the platform owner can set the password. |
| *“Goes from whichever WhatsApp is signed in…”* under the box | The shop has not recorded its own number yet. | Settings → Inventory rules → Receipt → **Shop WhatsApp number**. |
| A customer says the link does not open | The sale may still be waiting on the device (held sales have no page yet), or they have no data. | Check the header for a waiting count. Once it has been sent, send the receipt again from the sale. |

The message is composed by the app and opened in WhatsApp; nothing is sent by a server, and
nothing is charged. A number typed the local way (`01732120360`) is converted to the form
WhatsApp needs (`8801732120360`) automatically.

---

## 4. Day-to-day operating order

For a shop owner, the order that avoids the most confusion:

1. **Register the business** → the onboarding wizard asks the business type (grocery / pharmacy
   / restaurant) and sets the app up for it.
2. **Settings first, before any selling.** Inventory locations, shelf locations, employees with
   their access permissions, expense categories. `/settings` is the hub; everything is editable
   later.
3. **Products** — add them, or scan a vendor invoice at `/stock-in` and let the scanner fill
   them in. Always check the amber cells: those are the fields the scanner was unsure about.
4. **Stock in** — every delivery, with batch and expiry where it matters (it matters in a
   pharmacy).
5. **Sell** at `/pos`. Type a name, press Enter, type the quantity, press Enter. `F9` completes
   the sale. A barcode scanner works without any setup.
6. **Baki** for credit customers. A reminder renders as a message you send from your own phone —
   the system never sends anything itself, which is why it costs nothing.
7. **Reports** weekly; **expenses** as they happen, or the profit figure is fiction.

The in-app manual at **`/help`** opens with a *"where do I find this?"* table — 25 rows mapping a
task to the tab that does it. That page is not permission-gated, so a cashier who can open
nothing else can still read it.

---

## 5. Changing the system safely

**Schema.** Never edit an applied migration — add a new file under `supabase/migrations/`, then:

```powershell
npx supabase db push --remote
```

```powershell
npx supabase gen types typescript --project-id YOUR-PROJECT-REF > lib/types/supabase.ts
```

Never hand-edit `lib/types/supabase.ts`.

**Before any push to `main`** (Vercel deploys on push):

```powershell
npx tsc --noEmit
```

```powershell
npm run ocr:check
```

```powershell
npm run build
```

`ocr:check` must stay at 5/5 — it gates the build against scanner regressions, which is how the
"reads only 3 rows of 24" bug was caught. Stop the dev server before `npm run build`; running
both at once corrupts `.next`.

**Never add a dependency or service without checking what it costs at scale.** The rule is in
`FREE-SERVICES.md` and it is not negotiable: this product is free to the shops, so a metered
path has nowhere to pass its cost. Remove paid code paths rather than switching them off — "off
by default" is one environment variable away from a bill.

---

## 6. Security, briefly

- `SUPABASE_SERVICE_ROLE_KEY` bypasses row level security entirely. Vercel environment variables
  (type **Secret**) and `.env.local` only. Never in the repository.
- `.env.local` and `SUPER_ADMIN_PASSWORD.txt` are gitignored. Keep it that way.
- The publishable Supabase key and URL are **designed** to be public; RLS is what protects data.
- The three demo shop passwords are published on purpose — they unlock throwaway seeded tenants.
- An old revision of this public repository contained a real Super Admin password. It is
  permanently in the git history and harmless only because no live deployment accepts it. If you
  ever build from an old checkout, set the password again before exposing the URL.
