# Changelog

Every dated entry below is a group of commits that landed together. Newest first.

This file records **what changed and why it mattered**, not every commit — `git log` already
has those. Where a change was forced by something going wrong in production, the entry says so,
because that is the part worth remembering.

Format loosely follows [Keep a Changelog](https://keepachangelog.com/). There are no version
tags yet; the project deploys from `main`.

---

## Planned next

Nothing outstanding from the 2026-12-23 WhatsApp or user-management requests. The oldest open
item remains real Bangladeshi pharmacy invoices to tune the scanner against — see
`docs/GUIDELINE.md`.

Deliberately **not** built: the manager-sees-only-their-own-team hierarchy. In a two-to-ten
person shop everyone already knows who reports to whom, and "manager sees everything except
the owner's settings" — which works today — says the same thing with no tree to maintain.

---

## 2026-12-25 — Help that knows which screen you are on

A shopkeeper who is stuck is stuck *somewhere* — mid-sale, halfway through a
stock entry, staring at a form. Sending them to a manual and making them find
their own screen in it is the part that fails. So the **?** in the header opens
the help **for the screen they are on**, first thing, with no searching.

It is a dialog, not a link. Pressing help while a cart is half built must not
throw the cart away, and `/help` is a different page. The current section opens
expanded with its picture and numbered steps; everything else is listed below it
behind disclosures, with a search box, for the times they do want something
else. The full manual is still one click further on.

`lib/help/routes.ts` maps a URL prefix to a section, longest prefix first, so
`/inventory/batches` lands on stock and `/stock-in/history` on scan history
rather than both falling back to a generic page. The map holds no words — a
route is not a sentence to translate — so one table serves all six languages.

**Twenty-four screenshots**, twelve of the English app and twelve of the Bangla
one. A Bangla-speaking shopkeeper looking at English buttons has to translate
the picture in their head before it helps at all, which defeats the point of
showing one; `helpShot()` picks the set that matches what they are reading. The
other four languages fall back to English — the same compromise the manual text
already makes, and for the same reason.

Section numbers moved out of the text and into `scripts/build-manual.ts`, which
renders Bangla numerals for the Bangla manual. They had been typed by hand into
every title, so inserting a section meant renumbering the rest and the two
languages had already drifted apart.

Two sections were missing outright and are now written: **the dashboard**, which
is the first screen anybody sees, and **the restaurant** side. The stock section
gained what the request asked for in as many words — how to add a product and
how to file it under a category.

**Found while writing it, and not fixed:** categories are seeded per trade at
setup and there is no way to add one. A grocery gets five. A shop selling
cigarettes, stationery or recharge cards has nowhere to file them. The help says
so plainly rather than pretending otherwise, and advises leaning on the name and
SKU, which search does read. Worth building; not built here.

---

## 2026-12-25 — The customer takes the receipt themselves

The ask was blunt: stop making the shopkeeper press send. We checked whether
WhatsApp could be made to send on its own, for free, and it cannot — worth
writing down so nobody spends another day on it:

- A `wa.me` link **can never** send by itself. That is deliberate on WhatsApp's
  part, and no browser trick changes it.
- The official Cloud API can, but a receipt pushed to a customer is a
  business-initiated *utility* template. Meta's own pricing page records that
  utility messages inside an open customer-service window moved from
  `free_customer_service` to `regular` **on 1 October 2026** — billable from the
  first message. The only free allowance left is 1,000 *service* messages per
  number per month, and a service message requires the customer to have messaged
  the shop first.
- `whatsapp-web.js` / Baileys are free and do send automatically, but they
  breach WhatsApp's terms and get numbers banned. For a shopkeeper the WhatsApp
  number **is** the business line, and they would also need an always-on server,
  which Vercel does not provide and a VPS charges for.

So the tap was removed from the other end instead. **The receipt now carries a
QR code**, on the screen at the till and on the printed slip. The customer
points their own camera at it and the receipt opens on their phone. The
shopkeeper presses nothing, it costs nothing, there is no account to open and no
monthly ceiling.

`components/app/receipt-qr.tsx` generates it in the page from a bundled library
(`qrcode.react`, ISC, no runtime dependencies) rather than calling a QR service.
Two reasons, either of which would rule a service out: the till has to work with
no line at all, and a receipt URL identifies a real purchase — not something to
hand a third party on every sale.

A held offline sale gets no code, for the same reason it gets no link: its row
does not exist on the server yet, so the page would 404 in the customer's hand.
The paper receipt still carries every line in that case. The public receipt page
does not show a QR either, since it would only point at itself.

The WhatsApp button stays exactly where it was, for whoever wants it.

---

## 2026-12-25 — The WhatsApp button now works, or says why not

Reported from the shop floor: pressing **Send on WhatsApp** — on a receipt, or on a new
staff member's password — did nothing at all. No message, no error, no WhatsApp.

The cause was one discarded return value. The app opened WhatsApp with
`window.open(url, '_blank', 'noopener,noreferrer')`. When a browser refuses that — a pop-up
blocker, a browser embedded inside another app, a desktop with no WhatsApp handler — it does
not throw; it returns `null`. All four call sites threw that `null` away, and nothing in the
app could say "it did not open". The shopkeeper pressed a button and watched nothing happen,
with no way to tell whether the receipt had gone.

Three changes, in order of how much they matter:

- **The buttons are real links now.** `components/app/whatsapp-action.tsx` renders an
  `<a href target="_blank" rel="noopener noreferrer">` instead of a button calling
  `window.open`. A link the person clicks is an ordinary navigation, not a scripted pop-up, so
  blockers leave it alone and embedded browsers treat it like any other outbound link.
- **A blocked automatic attempt now says so.** The send straight after a sale still has to go
  through `window.open`, because an `await` has already broken the chain back to the keypress.
  Its `null` is no longer discarded: the receipt shows *"WhatsApp did not open on its own"* and
  points at the link below it.
- **"Copy the message" sits beside it.** For the device that will not open WhatsApp at all,
  the receipt is one paste away rather than a dead end.

Composing the message and opening it were also split apart in the till
(`whatsappMessageFor` / `tryOpenWhatsapp`), so the link and the automatic attempt cannot drift
into sending different text.

Nothing changed about *what* is sent, who it goes to, or the shop's own WhatsApp number — and
nothing is sent until the shopkeeper presses send inside WhatsApp, which is still the right
place for that decision.

---

## 2026-12-25 — Everyone at the till gets their own login

Until now a shop had exactly one login: the owner's. The Employees screen could record who
worked there and could attach permissions to an account, but it could not *create* one, and the
only way an account came into existence was someone registering on the public form — which
gives them a shop of their own, not a job in yours. So in practice the salesman used the
owner's password, and the shop lost the one thing it most wanted to know: who sold what.

**A login is a mobile number.** Supabase needs an email address to make an account, and a
salesman in a Mirpur grocery very often has none. He signs in with the number he does have;
behind it sits a synthetic address at `staff.invosmart.app` that nothing is ever sent to.
The sign-in box now takes either, and tells the two apart by a single `@`.

**Giving someone a login takes one tap.** Employees → the person → Access → *Give a login*.
The number is already filled in from their record and the password starts at `123456789`,
because an owner adding a salesman is not going to invent one, remember it and relay it
accurately. The password is then shown once, with a **Send on WhatsApp** button that writes
the shop's name, the number and the password to that person's own handset. They are asked to
change it the first time they sign in, which is where a password they chose actually comes
from.

**The permission wall is gone from the front.** The Access tab is now a role, one plain
sentence of what that role means — *"Sells and receives stock. Cannot see Baki, reports or
profit."* — and the login row. The nineteen individual switches are still there, behind a
*What they can do* disclosure, for the shop that wants them. Nobody reads nineteen checkboxes.

**Who sold what**, on the Sales tab of Reports: invoices and takings per person over thirty
days, their average sale and when they last served someone. `sales.sold_by` has been filled in
from the very first commit and displayed nowhere. Sales made before anyone had a login appear
as one unnamed row rather than being dropped — the money was taken either way, and a report
that does not add up to the day's takings is worse than one with a blank name.

**Shop setup gained a third step**: who else works here, with a line saying it is only needed
if someone other than the owner uses the till. It links to the Employees page rather than
duplicating the form.

### Found while testing, and fixed

- **A second employee row appeared** beside every person given a login. `trg_profile_employee_record`
  inserts a staff row when a profile gains a tenant — it exists so an owner who signs up is not
  faced with an Employees screen that does not list them. The fix is ordering: link the
  employment record to the new account *before* the profile joins the shop, so the trigger's
  conflict clause sees it and does nothing.
- **Removing a login erased history.** `sales.sold_by` references `auth.users` with
  ON DELETE SET NULL, so deleting the salesman's account quietly took his name off every sale
  he had ever rung up — at exactly the moment a shop most wants to look back. The account is
  now banned rather than deleted: he cannot sign in, and every sale keeps the name on it. The
  row reads *"Login switched off"* and offers to let him back in.
- **The dashboard showed a salesman the day's profit**, the full Baki book and the ageing
  report. That was harmless while only owners had logins and is not any more. Profit, Baki and
  stock tiles, the profit series on both charts, the ageing donut, the customer-wise ageing
  card, the monthly P&L and the *Collect Baki* shortcut are now each gated on the permission
  that governs the page they lead to.
- **Settings was reachable by anyone** who typed the address. Hiding the sidebar entry is not
  enough there, because the page lists every colleague's email address and reading it is the
  harm; the page itself now refuses.

---

## 2026-12-24 — The receipt goes to the customer's phone

Nobody hands out printed invoices any more. The till now takes a mobile number and sends the
receipt on WhatsApp.

### The number is optional, and stays optional

The counter already had two ways to say who is buying — **walk-in** (nobody) and a
**registered customer**. Both are untouched. A third field sits underneath: a mobile number,
blank by default.

- Leave it blank and the sale completes exactly as before. Anonymous selling still works, and
  nothing asks for a number, nags, or blocks the sale. This was the explicit requirement.
- Type a number and WhatsApp opens with the receipt already written the moment the sale is
  recorded. Pick a registered customer and their number fills in by itself — still editable,
  still deletable.
- Nothing else is asked for. No name, no address, no account. The number is stored on the sale
  as a snapshot (`customer_phone_snapshot`) and **does not create a customer record**.

The receipt dialog's primary button is now **Send on WhatsApp**; printing moved to a secondary
button. It is still there — it just stopped being the default.

### Why a `wa.me` link and not the Business API

Automatic server-side sending needs the WhatsApp **Business Cloud API**, which charges per
conversation. This product has no metered services, so it composes the message and opens it in
the shopkeeper's own WhatsApp; they tap send. The customer sees a message from the shop they
just bought from rather than from a platform, which is what the shopkeeper wanted anyway. Full
reasoning in `docs/FREE-SERVICES.md`.

`lib/pos/whatsapp.ts` does the two jobs that matter: turning `01732120360` into the
international form WhatsApp requires, and composing the message. A Bangladeshi number typed
the way everyone types it gets `880` in front; a number already in international form is left
alone; anything too short or too long is refused rather than sent somewhere wrong.

One trap avoided: the message decides whether to print a *Due* line from a boolean, not by
reading digits back out of a formatted amount. In Bangla, ৳৫০০ is five hundred taka, and
parsing it as a number gives nothing — a shop would have been told a debt was settled.

### Keeping a regular customer

A tick sits under the number: **Regular customer**. Tick it, and once the sale is recorded and
the receipt is out of the way, a small popup asks for a name — a name, and nothing else. Save
it and the number is in the shop's book for next time; skip it and the sale still stands with
nothing kept.

Three things the tick deliberately does not do:

- **It does not appear when it has nothing to offer.** No number typed, a registered customer
  already picked, or a number the shop already keeps — in each case there is nothing to save,
  so the tick is not there. A number already in the book says whose it is instead.
- **It does not ask before the sale.** A customer at the counter waits for their change, not
  for a form field, and a sale that fails must not have put anyone in the shop's book.
- **It does not ask for anything else.** Name and number. Everything else takes the shop's own
  defaults, so the entry behaves exactly like one added on the Customers screen.

Matching a number to the book compares the international form, not the typed text: the same
person is `01711000777` at one counter and `+8801711000777` at another, and comparing the
strings would have offered to save someone the shop already has — an offer the database would
then refuse on its unique index.

With no connection the name is held on the device in the same IndexedDB the sales queue uses,
and written when the line returns. It drains **after** the sales do and says nothing while it
works: a name is an address-book entry, not money, and nobody is owed anything if it lands a
minute late. A number the shop turns out to already have is treated as done rather than as a
failure, because the point of the tick was to have that number in the book — and it is.

### Getting back in without an email address

Every account now starts on the same password, `123456789`, so shops can be handed out and
demonstrated without a password reset per person. That is a reasonable way to start and a bad
way to stay, so after sign-in the app offers to change it: one dialog, a *Not now* that is
honoured for the rest of the visit, and nothing in the app withheld either way. A shopkeeper
with a customer at the counter is not the person to hold up over a password they can perfectly
well change tonight. The offer returns next sign-in until the password is actually changed —
`profiles.must_change_password` records that, since a bcrypt hash cannot be read back to find
out. Settings has the same thing as a plain row, for whoever has decided.

**Forgetting it is the harder problem, and email is not the answer.** The login page had
linked to a forgotten-password page since the beginning; the page did not exist, so the link
404'd — the worst possible reply to someone already locked out. The obvious fix, a one-time
link by email, was built and then taken back out: plenty of these owners have no email address
they read, and some have none at all. For them that flow does not end in a new password, it
ends in a lost shop.

So the new password is set on the spot. What stands in for the emailed link is the registered
mobile number: one extra field, one thing an owner knows without being taught, and the whole
difference between *forgot your password?* and *anyone who can read your email address off a
receipt owns your shop*. Last ten digits are compared, so `01711…`, `+8801711…` and `8801711…`
are one number and nobody is locked out over a country code.

A wrong number and an unknown login get the same answer, the same delay and the same status,
so the form never says who has an account here; the login box never reaches a database filter,
so a comma typed into it is a comma and not syntax; and eight failures against one login buys
a fifteen-minute wait. That counter lives in memory on a serverless instance, so it is a speed
bump rather than a lock — enough to make scripted guessing expensive, never enough to lock out
an owner who cannot remember which number they used.

### The shop's own WhatsApp number

This is a SaaS. There is no one platform number that receipts go out from, and there should
not be — a customer should see a message from the shop they just bought from. So every shop
supplies its own number, asked for once during setup and editable in Settings afterwards.

What the number does is narrower than its name suggests, and the help text says so rather
than letting a shopkeeper find out the hard way. **A `wa.me` link cannot choose who sends.**
It opens WhatsApp on the till device and sends from whichever account is signed in there.
No parameter changes that, and no free route exists that would: picking the sending account
needs the WhatsApp Business Cloud API, which bills per conversation and is therefore out.

What it does do is answer two questions a shop with more than one phone actually has:

- **Which account should be on this till?** Once a number is typed at the counter, a line
  appears naming the shop's own number. The page cannot see which WhatsApp is signed in on
  the device — nothing in a browser can — so this is the shop's own answer, there to be
  checked against the phone in the cashier's hand before the message goes.
- **How does the customer reach the shop?** The number goes into the message, so someone who
  got their receipt from a staff member's handset still has the shop's own number to reply to
  rather than a cashier's personal one.

The line only appears once a number has been typed, because that is the moment it matters and
a line that is always on screen is a line nobody reads. A shop that has set no number gets a
one-line nudge toward Settings in the same place, on the same terms.

### A link to the receipt, for carts too long to read in a message

WhatsApp collapses a long message behind *Read more*, so a forty-line grocery run arrived as a
wall of text the customer had to expand to find the one thing they wanted: the total. Sales now
carry a link to their own receipt page at `/i/<sale id>`.

**The totals stay in the message, link or no link.** Only the item lines move. The amount is
what a customer checks while still at the counter, and it must not be behind a tap, a page load
or a connection they may not have. Up to eight lines the message still carries them all; past
that the lines become *"12 items"* and the link does the rest.

**A held sale gets no link.** Its row does not exist on the server yet, so the page would be a
404 in the customer's hand — and the message is then the only receipt there is, which is why a
held sale keeps every line however long the cart was.

**The sale id is the whole of the access control.** It is a v4 UUID: it cannot be guessed or
counted up from another one, so the link is exactly as private as the message that carried it.
Migration `0023` adds `public_receipt(uuid)`, the only function in the schema that answers an
anonymous caller, and it is written to hand back a receipt and nothing else — not
`cogs_amount`, which is the shop's own margin; not the customer's name, id or phone, because a
number given so a receipt could arrive must not come back out on a public page if the link is
ever forwarded; not the shelf location, which is the shop's own geography. The page is
`noindex`, and its title says "Receipt" rather than naming the shop or the invoice, since a
browser preview can be read by whoever is standing next to the customer.

### A dialog that would not go away

Found while testing this, and older than it: **closing any dialog left its backdrop in the
page**. Radix keeps a closing element mounted until its exit animation reports finishing, and
that report never arrived. The invisible full-screen backdrop stayed on top of everything, so
after a cashier closed a receipt, nothing on the screen could be clicked until the page was
reloaded. With a queue at the counter, nobody would have guessed that was the problem.

Exit animations are gone from dialogs, dropdown menus and selects; opening is still animated.
Without an exit animation the element unmounts on the same frame. The cost is 150ms of fade
nobody asked for.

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
