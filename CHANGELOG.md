# Changelog

Every dated entry below is a group of commits that landed together. Newest first.

This file records **what changed and why it mattered**, not every commit — `git log` already
has those. Where a change was forced by something going wrong in production, the entry says so,
because that is the part worth remembering.

Format loosely follows [Keep a Changelog](https://keepachangelog.com/). There are no version
tags yet; the project deploys from `main`.

---

## Planned next

### WhatsApp instead of a printed receipt

Asked for on 2026-12-23, to be built after the offline work above. Nobody hands out printed
invoices any more; the receipt should arrive on the customer's phone.

- Each shop supplies **its own** WhatsApp number as the sender, at setup — business or
  personal. This is a SaaS, so there is no single platform number. (The owner's demo number
  for testing is on file.)
- At the counter, the till asks for **the buyer's phone number and nothing else**. No name, no
  address, no account.
- A **"regular customer"** tick sits under the number. Tick it and the number is kept; only
  *after* the sale is recorded does a small popup ask for a name — and only a name.
- The message carries the amount and either the invoice itself or a link that opens it.

Cost note to settle before building: the WhatsApp **Business API** charges per conversation,
and this product does not use paid services. The free route is a `wa.me` / `api.whatsapp.com`
deep link that opens the message, already written, in the shopkeeper's own WhatsApp for them to
send — the same approach the Baki reminders already take. See `docs/FREE-SERVICES.md`.

---

## 2026-12-23 — Selling when the line goes down

The shops this is for lose their connection several times a day, and a till that stops taking
money when the wifi blinks is a till they stop using. Selling now works with no connection at
all, and the sales catch up on their own.

### Added

- **An outbox, not a fake success.** A sale made offline is written to IndexedDB and the
  receipt says **"Saved on this device"** with no invoice number, because only the shop's books
  issue those. It is a queued intent, not a completed fact, and the screen never pretends
  otherwise.
- **`lib/offline/sync.ts`** — drains the outbox on reconnect, on returning to the app, on page
  load and on a slow heartbeat while anything is queued. Every attempt re-sends the same
  `client_ref`, so the database returns the original receipt instead of selling twice.
- **Failures are told apart.** A request that never arrived is retried forever; a sale the shop
  *refused* (no stock, expired batch, over the credit limit) stops at the first answer and
  waits for a human, with the reason in the shopkeeper's language. An unrecognised error is
  retried a few times and then shown rather than looped on. Nothing is ever deleted without
  either a receipt or someone deciding.
- **`public/sw.js`** — a service worker, so the app opens with no connection instead of showing
  the browser's error page. It caches the build's static files, the icons and the 11 MB OCR
  runtime (on first use, not on install), and serves `/offline` for any navigation it cannot
  reach.
- **`/offline`** — the till rendered from the device's own copy of the shop. It runs the same
  `<PosTerminal>` the server renders, not a reduced version, so the rules that block expired
  stock still apply. It also lists what the device is still carrying, with **Try again** and
  **Discard** for refused sales.
- **Header badge** — refused sales in red, sales waiting to send in amber, a grey "Offline"
  pill. Silent when there is nothing to say.

### Changed

- **A cart now has one identity.** `client_ref` is generated once per cart, not once per
  request. A cashier who sees an error and presses Complete again can no longer create a second
  sale — the database recognises the retry.
- **An offline sale carries the time it happened**, not the time it synced, so a day's takings
  land on the right day. Clamped to the send time if the device's clock is ahead.
- **Signing out wipes the shop's catalogue from the device** — prices, stock and customers have
  no business surviving on a shared phone. The outbox is deliberately kept: those are real
  sales the shop has not been paid for in its books yet.
- The discard confirmation uses the app's own dialog, not `window.confirm`, which on a phone
  lands at the top of the screen where a thumb is not.

### Fixed

- **A cached offline page could ask for a deleted build's JavaScript.** Next names chunks by
  content, so every release renames them; the service worker now reads the offline page's own
  script URLs out of its HTML and stores them *with* it, as one set. Found while testing: after
  a rebuild the cached page failed with `ChunkLoadError` — and it would only ever have failed
  while the shop was offline.
- **Bangla had two buttons reading "cancel".** `common.cancel` is *বাতিল* and `offline.discard`
  was *বাতিল করুন*, side by side in the same dialog. Discard is now *মুছে ফেলুন*; Urdu and
  Arabic were sharpened the same way.
- The root layout's description still advertised *"AI/OCR invoice scanning"*. There is no AI in
  it; it reads on the device.

### Verified

Against the live database, from a production build:

- A sale made with the server **completely stopped** was held, then landed as `GRC-2612-00011`
  when the server came back — `sold_at` 17:48:30, `created_at` 17:49:49. The gap is the point.
- A deliberately impossible sale (99,999 bottles) came back `INSUFFICIENT_STOCK`, moved to
  *needs your attention* on the first answer, and showed *"Not enough stock to complete this
  sale."* in Bangla.
- With the server stopped, `/baki` — a signed-in, server-rendered page — served the working
  offline till.

---

## 2026-12-23 — Everything metered is gone

### Removed

- **Cloud-vision OCR deleted, not disabled.** `@anthropic-ai/sdk` and the `anthropic` provider
  path are gone from `lib/ocr/index.ts`, `package.json` and `.env.example`. Previously the paid
  reader was unreachable unless you set *both* `OCR_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`
  — safe, but one stray environment variable away from a per-scan bill. Tesseract in the
  browser is now the only reader.
- **Gateway credentials no longer read from the environment.** `SMS_*`, `WHATSAPP_*` and
  `SMTP_*` are out of `.env.example`. SMS, WhatsApp Business and hosted SMTP are all metered,
  so the platform ships none of them. A Baki reminder renders as a **preview** that the
  shopkeeper sends from their own phone.
- `ANTHROPIC_MODEL`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GOOGLE_OCR_MODEL`, `OPENAI_API_KEY`,
  `OPENAI_OCR_MODEL` — removed from `.env.example`. None were wired to anything after this
  change; leaving them would have implied a provider existed.

### Fixed

- **The landing page was advertising a trial that does not exist.** `heroBadge` still read
  *"Free for your first month — every feature"* in all six languages and renders on both `/`
  and `/register`, so production had been promising a first month free of a product with no
  second month to pay for. Now *"Free forever — every feature"*.
- **A dead string still quoted ৳300/month.** `addonPricingNote` renders nowhere today, which
  made it more dangerous rather than less: one `{t.landing.addonPricingNote}` would have
  brought the price back. Rewritten in all six languages to describe how reminders actually
  work.
- `isPaidAddon` is `false` for every feature and `BAKI_ADDON_DEFAULT_PRICE_BDT` is `0`, so no
  UI can flash a charge while the Super Admin's stored value loads.

### Documentation

- `CHANGELOG.md` — this file.
- `docs/GUIDELINE.md` — how to operate the system, and what to do when it will not open.
- `docs/FREE-SERVICES.md` — every service the project touches, what it costs, and the free
  replacement for each.
- `docs/DEPLOYMENT.md` — new section on the free-tier limits that actually take the app down.

### Known issue found while checking this release

The live app could not be opened. The cause was **not** the code: the Supabase project had been
**paused**, and could not be resumed because the account's two free-project slots were occupied
by other projects. See `docs/GUIDELINE.md` → *When the app will not open*.

---

## 2026-11-29 — Phone-first, keyboard-fast, and an owner's manual

### Added

- **Owner's manual, in English and Bangla.** `lib/help/{types,en,bn}.ts` hold it as data;
  `/help` renders it (no permission gate — a cashier who can open nothing else can still read
  it), and `npm run manual` generates `docs/manual-en.md` and `docs/manual-bn.md` from the same
  source. 14 sections and a 25-row *"where do I find this?"* table that comes first.
  English and Bangla only, deliberately: a half-translated instruction about Baki or expiry
  dates does real damage.
- **Sell with the keyboard.** Ranked product search (exact name → prefix → generic or brand →
  contains, with recency breaking ties). Enter adds the top match and jumps to its quantity;
  Enter there returns to search. `F2` search, `F4` amount paid, `F9` complete — never plain
  Enter, which would complete a sale by accident. Barcode-burst detection adds an exact SKU
  match without needing a terminator.

### Changed

- **The screens are built for a phone now.** Below `lg` the POS splits into Products / Cart
  panes with a fixed thumb bar carrying the running total and the single next action. 44px
  steppers, payment buttons and quantity boxes.
- **Tables become cards on a phone** (`.table-stacked` + `<Table stacked>`), with each cell
  labelled from `data-label`. Applied across Baki, customers, employees, expenses, products,
  batches, alerts, reorder, scan history, vendor orders and the customer ledger.
  This also **ended column hiding on phones** — ageing buckets, selling price, stock value,
  expiry and shelf had been dropped entirely below `sm`/`md`/`lg`, so phone users were missing
  data rather than scrolling to it.
- Dialogs are bottom sheets below `sm`, centred from `sm` up.

### Fixed

- **Every page scrolled sideways on a 360px phone.** `TabsList` was `inline-flex`, so it sized
  to its content — six report tabs measured 626px — and its own `overflow-x-auto` had nothing
  to clip. Now `flex w-full max-w-full` with `shrink-0` triggers.
- **Stacked table rows had no bottom border.** `TableBody` carries
  `[&_tr:last-child]:border-0`, which compiles to the *same* specificity as the component rule
  but sits in Tailwind's utilities layer, so it won. Fixed by making the component rule one
  step more specific.
- **The scanner read 3 rows of a 24-row invoice and reported confidence 1.00.** "Total Care
  Shampoo" matched the totals regex, so the parser stopped at the first line containing the
  word *total*. `looksLikeTotalsLine()` now tests the text *before* the numeric tail, and a
  completeness check compares extracted line totals against the invoice's own subtotal,
  emitting `rows_missing` and dropping confidence when they disagree.
- **A sale sent twice created two sales.** Migration `0022` adds `sales.client_ref`, unique per
  tenant; `create_sale` now returns the original receipt with `"replayed": true` instead of
  selling again. Verified against production with a real double-send.

### Infrastructure

- OCR preprocessing: adaptive threshold via integral image, upscale to ~300 DPI, PSM 4, all PDF
  pages. `npm run ocr:check` gates the build on parser regressions (5/5 fixtures).

---

## 2026-11-28 — Free, multilingual, and staffed

### Added

- **Six languages** (English, Bangla, Hindi, Urdu, Arabic, Nepali) with geo detection and
  full right-to-left support via CSS logical properties. When geo picks a language the device
  disagrees with, the app offers the device's own instead of silently overriding it.
- **Employees** with type, access permissions and HR information (`0018`), and a guard against
  removing your own last permission (`0021`).
- **Expenses** — food, electricity, water, internet, tea, coffee, snacks and the rest (`0019`),
  folded into the P&L (`0020`).
- **Scan history**, so a previously scanned invoice can be reviewed and corrected.

### Changed

- **The product became free** (`0017_make_everything_free`). The original build sold Starter
  ৳500 / Pro ৳1,000 / Restaurant ৳1,500 / Max ৳2,500 and gated Baki notifications behind a
  ৳300-a-month add-on. All of it is withdrawn: every plan and add-on is priced at zero, no shop
  is on a countdown, and `public.tenant_features()` grants every feature unconditionally.
  The billing tables were deliberately **kept** — neutralising one SQL function makes charging
  again a decision, while dropping the tables would make it a rewrite.

### Fixed

- **A new owner could not see the shop they had just created.** The RLS policy on `tenants`
  did not cover the row during provisioning, so registration completed and then showed an empty
  app (`0015`).
- **Stopped shipping a known Super Admin password.** The seed hard-coded `SuperAdmin#2026`,
  publishing a working administrator credential to every clone of a public repository. The seed
  now assigns a random password nobody sees. That literal remains **permanently in the git
  history** — harmless only because no live deployment accepts it any more.

---

## 2026-11-27 — First deployment

### Added

- Multi-tenant inventory, POS and Digital Baki Khata for grocery shops, pharmacies and
  restaurants: core tenancy, catalogue and inventory, vendors and purchasing, sales/POS/Baki,
  restaurant menu and recipes, functions and triggers, RLS policies, reporting views, seed data
  and POS RPCs (migrations `0001`–`0010`).
- Deployment runbook and Vercel configuration.

### Fixed

- Authentication against hosted Supabase: schema grants (`0011`) and null auth-token columns
  (`0012`, `0013`), which rejected every login on a fresh hosted project.
