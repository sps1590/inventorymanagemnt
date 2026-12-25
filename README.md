# InvoSmart

**Multi-tenant SaaS Smart Inventory, POS & Digital Baki (Credit Tally Khata) Management System**
for grocery stores (*mudikhana*), small pharmacies and small restaurants.

Next.js 15 (App Router, TypeScript) · Supabase (PostgreSQL + Auth + Storage) · Tailwind CSS ·
shadcn-style UI · Recharts · six languages, including right-to-left.

**Live demo: https://invosmart-steel.vercel.app** — sign in with any of the
[seeded accounts](#seeded-accounts) below.

---

## Build status

The application is **complete and building clean** — 35 routes, 0 TypeScript errors, 0 lint
warnings, a verified database layer, and 22 migrations applied to the live project.

It is deployed: Supabase, GitHub and Vercel are all live. See [Deployment](#deployment).

> **If the live URL is not working, the code is almost certainly not the reason.** Supabase Free
> pauses a project after about 7 days idle, and the landing page keeps loading when it does, so
> the app looks healthy while nobody can sign in. Start at
> **[docs/GUIDELINE.md](docs/GUIDELINE.md) → *When the app will not open***.

| Also read | |
|---|---|
| [CHANGELOG.md](CHANGELOG.md) | What changed, when, and what broke to cause it |
| [docs/GUIDELINE.md](docs/GUIDELINE.md) | Operating the system, keeping it alive, fixing it |
| [docs/FREE-SERVICES.md](docs/FREE-SERVICES.md) | Every service, what it costs, free alternatives |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Putting it live from scratch |
| [docs/manual-en.md](docs/manual-en.md) · [docs/manual-bn.md](docs/manual-bn.md) | The shop owner's manual |

---

## What makes this different

| | |
|---|---|
| **Digital Baki Tally Khata** | An append-only credit ledger that replaces the paper notebook. Credit sales, partial payments (*Joma*), running balance per customer, FIFO-correct ageing buckets, printable statements. |
| **On-device invoice scanning** | Photograph a **printed** supplier invoice; Tesseract reads it **in the shopkeeper's own browser** — free, unlimited, no API key, no per-scan charge — and the server finds the products, pack sizes, batch numbers and expiry dates in the text. Anything it could not read is highlighted **amber** in a review grid, so the shopkeeper only fills the blanks. Handwriting is **not** supported; those cells are typed in. |
| **Selling with no connection** | The till keeps working when the line drops. A sale is written to the device, the receipt says **"Saved on this device"** and carries no invoice number — only the shop's books issue those — and it is sent on its own when the connection returns, carrying the time it actually happened. If the shop refuses it (stock gone while the phone was offline) it moves to a review list with the reason, never to a silent retry loop. Opening the app with no connection serves a working till from `/offline`. |
| **Receipt on WhatsApp** | The till takes the buyer’s mobile number — **optional, and nothing else is asked for**: no name, no address, no account. Complete the sale and WhatsApp opens with the receipt already written, from the shop’s own number. Leave it blank and the sale is anonymous, exactly as before. A **Regular customer** tick keeps the number: once the sale is recorded, a popup asks for a name — a name and nothing else. A long cart sends a link to its own receipt page instead of forty lines of text; the total is always in the message either way. The shop records its own WhatsApp number once, and the till shows it at the counter so the right account is the one sending. Free: a `wa.me` link the shopkeeper taps send on, not the metered Business API. |
| **The customer takes their own receipt** | Every sale ends with a **QR code** on the screen and on the printed slip. The customer points their own camera at it and the receipt opens on their phone — the shopkeeper presses nothing. It is generated on the device, so it works with the line down, and no receipt address is handed to a QR service. There is also a **Send on WhatsApp** button for whoever prefers it; WhatsApp itself will not let a message send without a tap, and the free route around that does not exist. |
| **A login for each person at the till** | The owner gives a salesman, cashier, manager or storekeeper their own way in — from the Employees page, in one tap. The login **is their mobile number**: no email address is needed, because most shop staff do not have one. The starting password is shown once with a **Send on WhatsApp** button that writes it to their handset, and they are asked to change it the first time they sign in. Pick a role and one plain sentence says what it means; the nineteen individual permissions are still there, folded away. Reports then show **who sold what**. Switching a login off keeps the account, so a departing salesman's name stays on the sales he made. |
| **Help on the screen you are stuck on** | The **?** in the header opens the help for the screen you are on — the till’s help at the till, the Baki book’s at the Baki book — with a picture of that screen and numbered steps. It opens over the page, so a half-built cart survives being confused. Everything else is a search box away, and the full manual is one click further. The pictures are captured twice, English and Bangla, so the buttons in the picture read the same as the buttons on the screen. |
| **FEFO expiry control** | First-Expired-First-Out batch allocation enforced in the database. Expired stock cannot be sold. Pharmacies can require strict FEFO, which refuses a sale from any batch other than the earliest-expiring one. |
| **3-tier storage** | Warehouse/Godown → Store/Room → Rack/Shelf/Bin, with the exact pick location shown right in POS search results. |
| **Inventory-linked ordering** | Restaurant dishes map to raw materials through recipes; a dish switches itself off the moment an ingredient runs out, so staff cannot take an order that cannot be fulfilled. |
| **Real multi-tenancy** | PostgreSQL Row-Level Security on every table, forced, with a `super_admin` bypass. Verified by direct testing (see [Verification](#verification)). |

---

## Quick start

```powershell
npm install
```

Create a Supabase project, then copy the example environment file and fill it in:

```powershell
Copy-Item .env.example .env.local
```

Required values (Supabase Dashboard → Project Settings → API):

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key — **server-only**, bypasses RLS |

Apply the schema and seed data:

```powershell
npx supabase link --project-ref YOUR-PROJECT-REF
```

```powershell
npx supabase db push
```

Run it:

```powershell
npm run dev
```

### Seeded accounts

Migration `20260101000009_seed.sql` creates one platform administrator and three demo shops.

| Account | Email | Password | What it demonstrates |
|---|---|---|---|
| Demo Pharmacy | `demo.pharmacy@invosmart.app` | `123456789` | Strict FEFO, batch/expiry, an **expired** batch and short-dated stock |
| Demo Grocery | `demo.grocery@invosmart.app` | `123456789` | Multi-unit stock, a busy Baki Khata with dues across every ageing bucket |
| Demo Restaurant | `demo.restaurant@invosmart.app` | `123456789` | Menu→inventory recipes; Beef Curry is deliberately unorderable |

The spec asked for two demo accounts; three are seeded so all three business modes can be
exercised. These three are also listed in the `demo_accounts` table and surfaced in the Super
Admin and Test Panel UIs, as required. They are deliberately throwaway: the table stores their
passwords in plaintext so the panel can offer one-click sign-in, and they hold nothing but
generated sample data. They share the same starting password every account gets, and the app
offers to change it after sign-in — see **Passwords** below.

**The Super Admin password is not in this repository and never should be.** The administrator
signs in as `superadmin@invosmart.app`, but the seed assigns that account a random password
nobody sees, so you set one deliberately as part of deploying — see
[section 5 of the deployment runbook](docs/DEPLOYMENT.md). A constraint on `demo_accounts`
(`demo_accounts_no_super_admin_chk`) stops the administrator's own credential from ever landing
in the plaintext demo table.

### Invoice scanning — free, on the device

`OCR_PROVIDER=tesseract` (the default) reads the invoice **in the shopkeeper's own
browser**. No API key, no account, no per-scan charge, and the photograph never leaves
the phone to be read. English printed invoices only.

Recognition deliberately does *not* run on the server. A serverless run would fetch ~10 MB
of language data on every cold start and spend function time on work the phone can do —
fragile, and it burns the one resource a free plan actually rations. (Hobby's function
ceiling is 300 s, not the 60 s this paragraph used to claim; the argument never rested on
the timeout.) In the browser it costs nothing, cannot time out, and the model caches in
IndexedDB after the first scan.

Everything is served from `/tesseract/` on our own origin. tesseract.js defaults to
pulling its worker, core and language data from third-party CDNs *at scan time*; for a PWA
used in shops on unreliable connections that is a failure in the middle of the one action
the feature exists for. `scripts/copy-ocr-assets.mjs` copies the worker and cores out of
`node_modules` on every build (they must match the installed version), and
`eng.traineddata.gz` is committed — downloading it at build time would reintroduce exactly
the build-time network dependency that already cost this project a failed deploy.

**What it cannot do: handwriting.** A vision model reads a messy handwritten invoice and
returns structure; Tesseract returns text and `lib/ocr/text-parse.ts` infers structure from
it. Expect clean printed invoices to land product name, quantity and price; expect cramped
or skewed photographs to produce more amber cells.

That is safe because the parser never invents. It accepts a quantity, rate and amount only
when the arithmetic reconciles, and anything it cannot establish stays `null` — which the
review grid already renders as an amber "you fill this in" cell. A wrong expiry date on a
medicine is far worse than a blank one, and a wrong unit cost silently corrupts every
margin the shop reports afterwards. `npm run ocr:check` runs the parser against three
fixtures, including a deliberately messy one.

**There is no paid upgrade.** A cloud vision model would read handwriting, and that path
was removed rather than left switched off: InvoSmart is free for the shops that use it, so
a per-scan charge has nowhere to go, and "off by default" is one stray environment variable
away from a bill. Handwritten invoices are typed in by hand on the review grid, which is
what the amber cells are for.

`OCR_PROVIDER=mock` returns a fixed sample invoice, for demos and tests.

---

## Pricing model

**There isn't one. Every feature is free to every shop, and nothing in the product is
metered.** The original build sold tiers (Starter ৳500 / Pro ৳1,000 / Restaurant ৳1,500 /
Max ৳2,500) and gated Baki notifications behind a ৳300-a-month add-on; migration
`0017_make_everything_free` withdrew all of it — every plan and add-on is priced at zero,
there is no trial countdown, and `public.tenant_features()` grants every feature
unconditionally.

The `plans`, `addons`, `tenant_addons` and `tenant_feature_flags` tables survive on purpose.
Deleting the billing machinery would throw away the Super Admin panel the product is built
around and make charging again a rewrite rather than a decision — so the gate is neutralised
in one SQL function instead. Per-tenant overrides still work, which is how you deal with
abuse or a broken integration. Free does not mean uncontrollable.

Baki reminders therefore cost the platform nothing, because nothing is dispatched: a reminder
renders as a **preview** that the shopkeeper sends from their own phone. No SMS, WhatsApp
Business or hosted-SMTP credentials are read from the environment, and with no gateway
configured in `platform_settings` the route refuses a send outright rather than queueing
something nothing will drain.

---

## Verification

The schema was applied to a real PostgreSQL instance and exercised directly. Findings were fixed
and re-verified from a clean `db reset`:

| Check | Result |
|---|---|
| 10 migrations apply from scratch | pass |
| Stock movement ledger reconciles to `qty_available` | 0 discrepancies |
| `customers.baki_balance` equals its ledger sum | reconciles for every customer |
| Ageing buckets sum to `total_due` | reconciles for every customer |
| Selling an expired batch | refused — `EXPIRED_STOCK` |
| Selling out of FEFO order (strict mode) | refused — `FEFO_VIOLATION` |
| Overselling | refused — `INSUFFICIENT_STOCK` |
| Credit past a customer's limit | refused — `CREDIT_LIMIT_EXCEEDED` |
| Ordering a dish with no ingredients | refused — `OUT_OF_STOCK_DISH` |
| Cross-tenant read | 0 rows visible |
| Cross-tenant write | refused — `Cross-tenant write rejected` |
| Tenant self-promoting to `super_admin` | refused |
| Tenant granting itself a paid plan | refused |
| Queuing a paid notification without the add-on | refused by RLS; preview allowed |
| Every public table RLS-enabled, forced and policed | pass |
| Every reporting view uses `security_invoker` | pass |

Four real defects were found and fixed this way, including one spec violation (the free trial was
granting the paid notification add-on) and a Baki ledger bug where credit sales were never posted
because the trigger ran before the sale total existed.

---

## What is done / what is left

### Complete

- **Database** — 10 migrations: tenancy, catalog/inventory, vendors and purchasing, sales +
  Baki, restaurant, business-logic triggers, RLS, reporting views, seed data, transactional
  POS/stock RPCs. Verified against a live PostgreSQL instance (table above).
- **Library layer** — Supabase clients (browser / server / service-role), session and
  authorisation helpers, six full dictionaries, feature-flag registry, on-device OCR engine
  with an offline-fixture provider.
- **All 35 routes**:

  | Area | Routes |
  |---|---|
  | Public | `/` landing with live pricing, `/login`, `/register` |
  | Onboarding | `/onboarding` two-step wizard |
  | Core | `/dashboard`, `/pos`, `/baki`, `/baki/[customerId]`, `/customers` |
  | Inventory | `/inventory/products`, `/batches`, `/locations`, `/alerts`, `/reorder` |
  | Stock-in | `/stock-in` (OCR upload, gap-filling review grid, manual entry) |
  | Vendors | `/vendors`, `/vendors/orders` (MR/SR order log) |
  | Restaurant | `/restaurant/menu`, `/orders` (KOT board), `/recipes` |
  | Reports | `/reports` — sales, P&L, Baki collection, purchases, inventory valuation |
  | Settings | `/settings`, `/settings/billing` |
  | Platform | `/super-admin`, `/test-panel` |
  | API | onboarding, locale, OCR scan, Baki notifications, super-admin, demo-login, test-panel |

- **Quality gates** — `npm run build` exits 0; `tsc --noEmit` reports 0 errors; `eslint .`
  reports 0 problems.

### Not done

1. **Deployment.** No Supabase project, no GitHub push, no Vercel deploy — all blocked on
   credentials (see below).
2. **No automated test suite.** Verification was direct SQL against a live database, which found
   four real bugs, but it is not a regression suite.
3. **Automatic notification dispatch** is modelled and gated end to end, but nothing is sent
   by a server: reminders record as `queued`. What does work is the shopkeeper’s own phone —
   a Baki reminder, and now a sale receipt, open in their WhatsApp ready to send. A gateway
   that sends by itself is a metered service, which this product does not use.
4. **No payment capture.** Plans and add-ons are priced and gated; bKash/Nagad integration is
   not implemented, so activation is a Super Admin action.
5. **Offline covers selling, not the whole app.** The till works with no connection — sales are
   held on the device and sent when the line returns. Reports, the Baki ledger, settings and
   Super Admin still need the server, and say so rather than showing a broken screen. Mirroring
   every table to the device was rejected deliberately: resolving stock divergence across two
   phones in one shop is a project of its own.

---

## Deployment

**Live: https://invosmart-steel.vercel.app**

| Target | State |
|---|---|
| **Supabase** | Project `rosltxdfnigtilhhroiq` (`Inventory-Management`, LightHouse org, Singapore). All 26 migrations applied, seed data verified, all four accounts sign in, RLS confirmed with real JWTs. **Pauses after ~7 days idle on the free plan** — if the app will not open, check this first. |
| **GitHub** | Pushed — `sps1590/inventorymanagemnt`, branch `main`. |
| **Vercel** | Live — project `invosmart` under `sps-a983`, linked to the repo so every push to `main` redeploys. All 9 environment variables set for Production and Preview. |
| **Auth URLs** | Site URL and both `/auth/callback` redirects (production + localhost) configured in Supabase. |

Step-by-step commands, including how to reproduce this from scratch:
**[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. None of it needs Docker.

### Connecting to this project

Migrations are pushed over the **session pooler**, not the direct connection:

```powershell
npx supabase db push --remote="$env:SUPABASE_DB_URL"
```

The direct host `db.<ref>.supabase.co` is IPv6-only on the free tier. On an
IPv4-only network it hangs and times out, which is why `.env.local` holds the
`aws-1-ap-southeast-1.pooler.supabase.com` string instead.

## Pricing: there isn't any

The product was built with four paid tiers and a ৳300/month add-on gating Baki
notifications. All of it is withdrawn — every feature is free for every shop,
with no trial to run out.

The billing *machinery* is deliberately still there. `plans`, `addons`,
`tenant_addons` and `tenant_feature_flags` survive with everything priced at
zero, and `tenant_features()` (migration 0017) grants every feature
unconditionally. Deleting those tables would have thrown away the Super Admin
panel and made charging again a rewrite instead of a decision; this way the
gate is neutralised in one function. Per-tenant overrides still work, so an
administrator can switch a feature off for a single shop — free does not mean
uncontrollable.

The surfaces are gone, though: no pricing table on the landing page, no trial
countdown in the sidebar, no add-on dialog at registration, and
`/settings/billing` now explains the situation instead of selling. That route
is kept rather than deleted so old links do not 404.

## Employees and expenses

**Employees** (`/employees`) are an HR record, not a login. A person exists in
`employees` whether or not they can sign in — the cleaner, the guard and the
delivery rider have salaries and phone numbers but no account, and the old
model (team = rows in `profiles`) could not describe them. Each record carries
designation, employment type, joining date, salary and cycle, NID, blood group,
address and an emergency contact.

**Permissions** attach to the login, because they only mean anything for
someone who can sign in, but they are edited from the employee screen where an
owner thinks about them. Nineteen capabilities, grouped so the editor reads as
a shop rather than an ACL: can he give discounts, can she write off Baki, can
they see the expenses. Only the differences from the role are stored, so
changing someone's role moves their whole baseline with it.

`app.default_permissions()` in the database is the source of truth and RLS
calls it directly — a cashier cannot write an expense however the UI is
edited. `lib/auth/permissions.ts` mirrors it so the interface can grey out
what would be refused; keep the two in step.

**Expenses** (`/expenses`) close a gap the P&L report used to admit to in a
footnote: "operating expenses are not tracked in this version". Rent,
electricity, water, internet, staff tea, snacks, transport, repairs, licence
fees — twenty categories seeded per shop, and owners can add their own
(generator diesel, mosque donation) or switch off what they never use.

Stock purchases are deliberately *not* expenses here. They already flow through
COGS when the invoice is received, and recording them twice would understate
profit. The screen says so rather than leaving it to be discovered.

## Languages

Six, each a complete translation of all 783 interface strings — not a partial
overlay with English showing through.

| Code | Language | Direction | Digits |
|---|---|---|---|
| `en` | English | left-to-right | Western |
| `bn` | বাংলা | left-to-right | Bangla (১২৩) |
| `hi` | हिन्दी | left-to-right | Western |
| `ur` | اردو | **right-to-left** | Western |
| `ar` | العربية | **right-to-left** | Western |
| `ne` | नेपाली | left-to-right | Western |

Bangla keeps its native digits because the spec asked for it. Arabic and Urdu
deliberately do not: those screens show money beside a ৳ sign and Latin SKUs,
and Eastern Arabic numerals in that mix make a receipt harder to check at a
glance. Arabic also pins the Gregorian calendar — some runtimes default `ar`
to Hijri, and a batch expiry silently changing calendar system is a
stock-safety problem, not a cosmetic one.

**Adding a seventh language** means three edits: an entry in
`lib/i18n/locales.ts`, a dictionary in `lib/i18n/dictionaries/`, and one value
in the `locale` CHECK constraints (migration 0016). Everything else — the
picker, the detection, the `dir` attribute — reads the registry. `en` defines
the key shape and every other dictionary is typed `Dictionary`, so adding an
English string without translating it fails the build in five files rather
than leaking English into a shopkeeper's screen.

### How a language gets chosen

The middleware decides once per request, so every server component in that
render agrees:

1. an explicit choice (cookie) — never second-guessed;
2. the country the request came from (`x-vercel-ip-country`);
3. the browser's `Accept-Language`;
4. English, if the country is known but unmapped — anyone reaching this point
   is a foreign visitor, and the configured Bangla default serves them worse;
5. `NEXT_PUBLIC_DEFAULT_LOCALE`, when there is no geo signal at all.

When the choice was *ours*, a dismissible bar offers a way out in one click. It
contains no translated copy on purpose — only language names and icons — so it
stays readable to someone the guess got badly wrong. India and Pakistan are
multilingual and a Bengali shopkeeper in Dubai gets Arabic, so the guess will
miss regularly; it is an opening offer, not a verdict.

The bar offers up to two alternatives: the language the *device* asked for,
when the country overrode it, and English. The first matters more than it
looks — an expat shopkeeper in the Gulf has usually had their phone set to
their own language for years, and offering only English would make them switch
twice to reach it. Country still outranks `Accept-Language` for the initial
pick, because phones in these markets ship defaulted to English and are rarely
changed, so trusting the header would quietly hand almost everyone English and
defeat the point.

### Right-to-left

Arabic and Urdu set `dir="rtl"` on `<html>`, and the UI uses logical Tailwind
utilities (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`)
rather than physical ones, so margins, padding, icon gaps and table alignment
mirror instead of breaking. Money and quantity columns are `unicode-bidi:
isolate`d so figures and the ৳ sign keep their order inside right-to-left text.

**Bundle cost.** All six dictionaries are bundled rather than fetched per
language, which adds roughly 50 kB of raw JavaScript to first load (far less
over the wire, since the text compresses well). That is a deliberate trade:
bundled means cached once and no loading state on switch, where per-locale
fetching would put the active dictionary in every RSC payload instead. For a
shopkeeper who opens the app daily, paying once beats paying per navigation.
If first paint on a 3G connection becomes the priority, split
`lib/i18n/dictionaries/index.ts` into dynamic imports.

> **Review before selling.** These translations are good enough to ship and
> have consistent terminology, but no native speaker has reviewed them. Have
> one read the POS, the Baki ledger and the reminder templates in
> `lib/notifications/templates.ts` before taking money in those markets — the
> reminder templates are the only strings a *customer* ever sees.

### Done since first deploy

**The Super Admin password has been rotated** on the live project, and the seed
no longer hard-codes one. Verified against the auth API: the old `SuperAdmin#2026`
is rejected, the new password is accepted, and all three demo shop logins still
work. The administrator row was also removed from `demo_accounts`, and migration
0014 adds a constraint so no re-seed can put it back. The old literal remains in
git history — unavoidable, and harmless now that nothing accepts it.

`SUPABASE_SERVICE_ROLE_KEY` is now stored as a Vercel **Secret** rather than a
Config variable, so it is write-only — neither the dashboard nor the CLI can
read it back. Confirmed by a production build that uses it.

### Known fragility: `next/font/google`

`app/layout.tsx` loads Inter and Noto Sans Bengali through `next/font/google`,
which fetches them from Google **at build time**. When that request fails the
build dies with a confusing error:

```
An error occurred in `next/font`.
TypeError: Cannot read properties of null (reading '1')
```

That is the loader failing to parse a response it expected to be font CSS. It
has already taken down one deploy here; the retry succeeded with no code change.
The fonts themselves are fine — they are self-hosted into `/_next/static/media`
and served from the CDN at runtime — so this is purely a build-time dependency
on Google being reachable. Vendoring the `.woff2` files and switching to
`next/font/local` would remove it.

### Outstanding

1. **Turn on email confirmation** for production (Supabase → Authentication →
   Providers → Email). It is off for local convenience.
2. **Set up database backups** (Supabase → Database → Backups). The free tier
   keeps daily backups for 7 days; a paid tier adds point-in-time recovery.
3. **Configure the SMS / WhatsApp / SMTP gateways** in `/super-admin` before
   selling the Baki notification add-on. The gate and the payload previews work
   today, but nothing is actually delivered until a gateway is wired up.

---

## Project layout

```
app/
  (auth)/          login, register
  (app)/           authenticated shell: dashboard, pos, baki, inventory,
                   stock-in, vendors, customers
  api/             onboarding, preferences, ocr, notifications
  onboarding/      post-signup shop setup wizard
components/
  ui/              design-system primitives
  app/             shell, nav, shared presentational pieces
  pos/ baki/ stock-in/
lib/
  supabase/        browser, server and service-role clients
  auth/            session, role and audit helpers
  i18n/            EN + BN dictionaries, provider, server helpers
  ocr/             schema, on-device text parser, offline fixture
  features/        feature-flag registry
  types/           generated Supabase types + domain aliases
supabase/
  migrations/      the full schema, in order
```

---

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:push` | Apply migrations to the linked Supabase project |
| `npm run db:types` | Regenerate `lib/types/supabase.ts` from the schema |

**Regenerate the types after every migration** — `lib/types/supabase.ts` is generated and must not
be hand-edited; `lib/types/database.ts` is the hand-written alias layer on top of it.

---

## Security notes

- `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS. It is used only by the Super Admin and Test Panel
  paths, always behind an independent `requireSuperAdmin()` identity check, and never imported
  into a client component.
- Tenant isolation is enforced by the database, not the application. `tenant_id` is never trusted
  from the client: a trigger stamps it from the JWT and rejects mismatches, and the RLS
  `WITH CHECK` clause is a second, independent gate.
- Ledger tables (`sales`, `sale_items`, `baki_transactions`, `stock_movements`) are append-only for
  tenants. Corrections happen through void/adjustment rows so the Baki Khata stays auditable.
- The seeded demo passwords are published in this README on purpose — they belong to throwaway
  demo shops. Rotate the Super Admin password before exposing the deployment to anyone.
