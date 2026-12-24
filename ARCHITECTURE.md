# InvoSmart — Architecture

How the system is put together, and why. Read [README.md](README.md) first for setup and
project status.

---

## 1. Guiding principle: the database is the application

Business rules that must hold regardless of which client wrote the row live in PostgreSQL, not
in TypeScript. A POS terminal, a future mobile app, a careless script and a support engineer
poking at the SQL editor are all subject to the same constraints.

Concretely, these are enforced in the database and cannot be bypassed from the client:

| Rule | Mechanism |
|---|---|
| Tenant isolation | RLS on every table, `FORCE`d, predicate `app.can_access_tenant(tenant_id)` |
| `tenant_id` is never client-supplied | `app.stamp_tenant_id()` BEFORE INSERT trigger |
| Expired stock cannot be sold | `app.sale_item_apply_stock()` raises `EXPIRED_STOCK` |
| FEFO order (pharmacies) | same trigger raises `FEFO_VIOLATION` |
| Cannot oversell | same trigger raises `INSUFFICIENT_STOCK` |
| Credit limits | `app.sale_sync_baki()` raises `CREDIT_LIMIT_EXCEEDED` |
| A dish needs its ingredients | `app.resto_item_guard()` raises `OUT_OF_STOCK_DISH` |
| Baki balance is derived, never written | `app.baki_apply_transaction()` is the only writer |
| A reminder can only leave with a gateway | `baki_reminders_insert` policy + a configured `platform_settings` row |
| No self-promotion to admin | `app.profiles_guard_privileges()` trigger |
| No self-granted plan change | `app.tenants_guard_billing()` trigger |

The UI mirrors these rules for a good experience (disabled buttons, amber warnings), but the UI
is never the enforcement point.

---

## 2. Multi-tenancy

### Identity → tenant

```
auth.users (Supabase Auth)
    └── public.profiles (1:1)   role, locale, tenant_id
            └── public.tenants  business_type, plan, trial, settings
```

`profiles.tenant_id` is the single source of tenancy. Four `SECURITY DEFINER` helpers in the
`app` schema read it and back every policy:

```sql
app.current_tenant_id()        -- tenant of auth.uid(), NULL for super_admin
app.is_super_admin()           -- the platform bypass
app.can_access_tenant(uuid)    -- read predicate
app.can_write_tenant(uuid)     -- write predicate
```

They are `SECURITY DEFINER` with `SET search_path = ''` for two reasons: they must read
`profiles` without triggering `profiles`' own RLS (which would recurse forever), and a
caller-controlled `search_path` must not be able to redirect them.

### Why `FORCE ROW LEVEL SECURITY`

Plain RLS exempts the table owner. With `FORCE`, even a careless `SECURITY DEFINER` function
owned by `postgres` is still subject to policy — except that `postgres` and `service_role` carry
`BYPASSRLS`, which is exactly the intended escape hatch for the Super Admin paths.

### Three ways in, three levels of trust

| Client | Key | RLS | Used by |
|---|---|---|---|
| `lib/supabase/client.ts` | anon | enforced | browser components |
| `lib/supabase/server.ts` → `createClient()` | anon + user cookie | enforced | server components, most routes |
| `lib/supabase/server.ts` → `createAdminClient()` | service_role | **bypassed** | Super Admin + Test Panel only |

Every caller of `createAdminClient()` goes through `requireSuperAdmin()` or `checkSuperAdmin()`
**first**, which verifies the caller's own session against the database. That ordering — verify,
then escalate — is the security property; the service key itself is only ever read server-side.

### The onboarding exception

A new signup has `tenant_id = NULL` until they create their shop. The privilege guard allows
exactly one tenant_id transition and nothing else:

- current tenant is NULL (no hopping between shops), **and**
- they are editing their own row, **and**
- they are the registered `owner_user_id` of the target tenant.

---

## 3. Inventory model

### Batches are the unit of truth

Stock lives in `stock_batches`, not as a quantity column on `products`. Everything else —
expiry, FEFO, valuation, the shelf a POS search shows — follows from that.

```
products ──< stock_batches >── locations (warehouse → store → rack)
                  │
                  └──< stock_movements   (append-only audit)
```

`stock_movements` is the ledger: `sum(qty_delta) == stock_batches.qty_available` at all times.
This invariant is verified (see README → Verification).

### FEFO

`public.fefo_allocate(product, qty, tenant)` returns batches earliest-expiry-first, skipping
expired ones entirely. It is used in three places:

1. the POS trigger, to auto-pick a batch when the client did not name one;
2. the strict-FEFO check, to confirm the named batch *is* the earliest;
3. recipe consumption, so a restaurant also burns its oldest stock first.

A batch with no expiry date sorts last, then oldest-received-first.

### The 3-tier location tree

`locations` is self-referencing with a `kind` of `warehouse | store | rack`. A trigger enforces
the nesting (rack inside store inside warehouse) and maintains a denormalised `full_path`
(`"Main Godown / Front Shop / Rack A"`) so POS results can show the pick location without a
recursive query on every keystroke.

---

## 4. The Baki Tally Khata

The flagship module, and the one with the subtlest invariants.

### Append-only ledger, derived balance

```
baki_transactions   amount > 0 increases the debt   (credit_sale, opening, adjustment)
                    amount < 0 decreases it         (payment/Joma, write_off, sale_return)
        │
        └── trigger app.baki_apply_transaction()
                 ├── locks the customer row (concurrent payments cannot interleave)
                 ├── computes balance_after
                 └── writes customers.baki_balance
```

The application never writes `baki_balance`. `public.baki_recalculate(customer)` can replay the
whole ledger to repair it, and the Test Panel exposes that.

### Why the sale→Baki trigger fires on UPDATE, not just INSERT

A POS client inserts the sale header first and its lines second. At INSERT time `total` is still
0, so the due is unknowable — an INSERT-only trigger silently posts nothing. This was a real bug
caught in verification.

`app.sale_sync_baki()` therefore fires on `INSERT OR UPDATE OF total, paid_amount, status` and is
**idempotent**: it reconciles the single `credit_sale` row to the sale's current due rather than
appending one row per line. One sale, one ledger entry, correct amount, regardless of the order
the client writes things in.

### Ageing that reconciles

`v_baki_aging` retires payments against the **oldest** dues first (FIFO) and buckets only the
unpaid remainder of each due. Ageing the gross dues instead — the obvious implementation — over-
reports every customer who has ever part-paid, and the buckets stop summing to the balance.

```sql
unpaid_portion = clamp(cumulative_due_up_to_here - total_paid, 0, this_due)
```

---

## 5. Sales are transactional

`public.create_sale(jsonb)` writes the header and every line inside one function call, therefore
one transaction. Any guard that fires — expired batch, FEFO violation, insufficient stock, credit
limit — rolls back the **entire** sale.

Without this, a mid-cart failure would leave a half-written sale that had already deducted stock
for the lines that happened to succeed.

```
create_sale(payload)
  ├── INSERT sales            → trigger allocates invoice_no
  ├── INSERT sale_items × N   → trigger: FEFO pick, guards, decrement, movement row
  │       └── trigger sale_recalc_totals  → UPDATE sales.total, cogs
  │               └── trigger sale_sync_baki → reconcile the Baki row
  └── RETURN the full receipt as jsonb
```

Sibling RPCs follow the same pattern: `record_baki_payment`, `bill_restaurant_order`,
`void_sale`, `commit_purchase_invoice`.

### Selling with no connection

The shops this serves lose the line several times a day. Selling therefore does not depend on
reaching the server, while everything that *reads* the shop's books still does.

```
POS completeSale()
  ├── online  → create_sale(payload)                      ← unchanged
  └── offline → IndexedDB outbox, receipt marked held
                   └── lib/offline/sync drains it on:
                       reconnect · page load · app refocus · 60s heartbeat
                          └── create_sale(payload)  with the SAME client_ref
```

Three decisions carry the whole design:

**Idempotency lives in the database.** `client_ref` is generated once per cart — not per
request — and `create_sale` returns the original receipt with `"replayed": true` if it has seen
that reference before (migration `0022`). Only the database can decide this atomically, and
putting it anywhere else means a lost response becomes a second sale. The same property
protects a cashier who presses Complete twice after an error.

**A failure is classified, not counted.** `lib/offline/sync.ts` separates *the request never
arrived* (retry forever) from *the shop refused it* (stop, show a human). Getting the first
wrong loses a day's takings; getting the second wrong sells stock that is not there. An error
matching neither is retried a few times, then surfaced — never dropped, never looped on.

**A queued sale is an intent, not a fact.** The device cannot know whether the stock still
exists. The receipt for a held sale carries no invoice number and says so, and refused sales go
to a review list with the reason rather than a cheerful "all synced".

The service worker (`public/sw.js`) exists for one moment: opening the app with no line. It
serves `/offline` for any navigation it cannot reach, and that page renders the *same*
`<PosTerminal>` the server renders, from a `PosData` copy in IndexedDB — a reduced offline till
would quietly drop the rules that block expired stock. Signed-in HTML is never cached; one
shop's figures must not survive a sign-out on a shared phone.

### Sending the receipt instead of printing it

The till takes an optional mobile number and, when the sale is recorded, opens
`https://wa.me/<number>?text=<message>` with the receipt already written. Both paths do it: a
sale held on the device sends its held receipt straight away, so the customer has the amount in
writing before the shop's books have even seen the sale.

Three decisions worth keeping:

**The sender is the shop, not a platform.** Automatic delivery needs the WhatsApp Business
Cloud API, which bills per conversation; this product has no metered services (`docs/FREE-SERVICES.md`).
A deep link opens the message in whatever WhatsApp is signed in on the device at the counter —
which is the shop's own number — and the shopkeeper taps send. The customer sees a message from
the shop they just bought from.

**The number is a snapshot, not a relationship.** It lands in `sales.customer_phone_snapshot`
and creates no customer record. The shop asked for a phone number and nothing else — no name,
no address — so storing anything more would be taking data nobody agreed to give.

**Formatting decisions never read a number back out of text.** `lib/pos/whatsapp.ts` is handed
the amounts already formatted *and* a boolean for whether anything is owed. Parsing digits out
of a localised amount works in English and silently fails in Bangla, where ৳৫০০ contains no
ASCII digit at all — and the failure mode is telling a customer their debt is settled.

### The regular-customer tick

The one way a number at the till becomes a customer record, and it takes two steps on purpose:

```
tick on, sale recorded          →  nameOwedFor = <phone>
receipt dialog closed           →  popup asks for a name, and only a name
  ├── online  → insert into customers, then router.refresh()
  └── offline → IndexedDB `regulars`, drained after the sales queue
```

**Asking after the sale is the whole design.** The number is enough to record the sale and send
the receipt; the name is not needed for either. Asking for it first would hold up a customer
waiting for change, and a sale that then failed would have put someone in the shop's book for
a sale that never happened.

**The tick hides itself when it can do nothing.** No number, a registered customer already
picked, or a number already in the book — each means there is nothing to save. The last case
matters most: `customers` is unique on `(tenant_id, phone)`, so offering it would end in a
constraint violation the shopkeeper did not cause. Matching compares `toWhatsappNumber()` of
both sides, because `01711000777` and `+8801711000777` are one person.

### Passwords, for people who may not have an email address

Two flows, and the second is the one that needed thought.

**Changing a password you still know** is `/reset-password`: the session is the proof, so it
asks for nothing but the new password. `profiles.must_change_password` drives a one-per-visit
offer after sign-in for anyone still on the password they were handed — a flag, because the
app cannot read a bcrypt hash to work it out. It prompts and never blocks.

**Recovering one you have forgotten** is `/forgot-password`, and it sends nothing. The standard
answer — a one-time link by email — assumes an inbox the owner reads. A good share of these
shopkeepers have no such thing, and for them that flow ends in a lost account rather than a new
password. SMS and the WhatsApp Business API would both work and both bill per message, which
rules them out (see `docs/FREE-SERVICES.md`).

So `POST /api/auth/reset-password` sets the password there and then, under the service role,
after matching the login against `profiles.phone`. The registered number is not a secret and
this does not pretend otherwise: it is one fact the owner knows by heart and a passer-by does
not, and without it the login ID alone would be the whole of the lock. Three things keep it
from being guessed: identical answers for a wrong login and a wrong number, a delay on every
failure, and eight tries per login per quarter hour. The attempt counter is per-instance and
in-memory — deliberately a speed bump, since a durable lockout table would hand an attacker a
way to lock a shop out of its own account.

The real answer for someone with neither an email nor their registered number is a person: the
shop owner for their staff, the platform owner for a shop. That path needs user management,
which does not exist yet.

### Which WhatsApp the receipt goes from

`tenant_settings.whatsapp_number` holds the shop's own number, asked for at setup and editable
in Settings. It is worth writing down what it cannot do, because the column name promises more
than it delivers: **a `wa.me` link does not choose a sender.** It hands the message to WhatsApp
on the till device, and WhatsApp sends from the account signed in there. There is no parameter
for it, and the only thing that would choose a sender — the Business Cloud API — bills per
conversation, which this product cannot take on.

So the column is the shop's own statement of which number that should be, and it is used in
the two places where that statement does work. At the counter, once a phone number is typed,
the till names it, so a shop running several handsets can catch the wrong one before the
message goes. And it rides in the message itself, so a customer whose receipt arrived from a
cashier's personal handset still has the shop's number to reply to.

A shop that has set nothing gets the honest version instead — *goes from whichever WhatsApp is
signed in on this device* — rather than silence, because silence reads as a promise.

### The receipt page a customer can open

`/i/<sale id>` renders the same `<Receipt>` the till prints, for someone who does not work in
the shop and will never sign in. It is the only public data route in the app, so it is worth
being explicit about what makes it safe:

**The id is the secret.** A v4 UUID cannot be guessed or derived from a neighbouring one, so
the link is as private as the WhatsApp message that carried it. Nothing else in a sale would
be — `invoice_no` runs in sequence, and a phone number is worse.

**`public_receipt(uuid)` is a projection, not a table read.** It is the one `security definer`
function callable by `anon`, and it builds its own JSON rather than reusing `app.sale_receipt`,
which carries `cogs_amount` and `customer_id`. The exclusions are deliberate: cost price is the
shop's margin; the customer's name, id and phone must not come back out of a page reachable by
anyone holding the link, because the number was given so a receipt could arrive, not to be
published; and the shelf location is the shop's own geography. Adding a field to that function
adds it to a public page.

**The route is public in the middleware and nowhere else.** `/i` sits in `PUBLIC_PREFIXES`, the
page is `noindex`, and its `<title>` is just "Receipt" — a browser or chat preview can be read
over the customer's shoulder, and what they bought is theirs.

**A held sale has no page.** Its row is still on the phone, so the till sends the full text
instead of a link that would 404 in the customer's hand.

**A queued name is quieter than a queued sale.** `regulars` has no badge, no review screen and
no toast while draining, and it runs only once the outbox is empty. A name landing a minute
late costs nobody anything; it is capped at a few attempts rather than retried forever,
because unlike a sale it has no screen on which to surface itself. A number the shop already
has counts as done, not as an error.

---

## 6. AI/OCR stock-in

```
upload → Supabase Storage (invoices/<tenant_id>/<uuid>.jpg)
   │
   ├── ocr_documents row (status: processing)
   │
   ├── lib/ocr → parse the text the browser already read, OR offline fixture
   │
   ├── vendor matched or created
   ├── MR/SR order number matched against vendor_orders
   ├── each line fuzzy-matched to a catalogue product
   │
   └── purchase_invoices (status: DRAFT) + items carrying `missing_fields[]`
                │
                │   ← the user fills the amber cells in the review grid
                ▼
        commit_purchase_invoice(invoice, lines)
                └── post_purchase_invoice() → stock_batches + movements
```

Two deliberate choices:

**The model is told to return `null`, not to guess.** A hallucinated expiry date on a medicine is
materially worse than a blank one. Every null becomes an amber cell. `sell_price` and
`location_id` are *always* marked missing, because an invoice states what the shop paid — never
what it will charge or which shelf the stock goes on.

**Nothing touches stock until the user commits.** Parsing produces a draft. That separation is
what makes an imperfect OCR pass safe to run.

With no API key the provider falls back to a deterministic fixture so the whole flow is
demonstrable offline. The UI labels it as a fixture wherever it appears — it never pretends to
have read the user's file.

---

## 7. Restaurant: inventory-linked ordering

```
products (product_kind = 'menu_item')
    └── recipes
            └── recipe_ingredients ──> products (product_kind = 'raw_material')
```

`public.menu_item_max_servings(dish)` takes the tightest non-optional ingredient constraint. It
drives three things from one definition:

- `v_menu_availability.is_orderable` — the dish greys out in POS and the KOT screen;
- `app.resto_item_guard()` — the database refuses the order line anyway;
- `limiting_ingredient` — the UI can say *why* ("short on Beef").

Ingredients are consumed when an item is marked **served**, not when it is ordered, and
`consumed_at` makes that idempotent so a double status change cannot double-deduct.

---

## 8. Plans, add-ons and feature flags

Effective features are computed in SQL by `public.tenant_features()`:

```
1. the tenant's plan features
2. + every CORE feature, if inside the free trial
3. + features of ACTIVE add-ons
4. ± per-tenant overrides from tenant_feature_flags   (Super Admin, wins outright)
```

Migration `0017_make_everything_free` replaced that computation. There is no trial step and no
add-on step left to exclude: `tenant_features()` now grants every feature any plan or add-on
defines, and only a per-tenant override switches one back off.

What survives is not a paywall but a **cost gate**. SMS, WhatsApp Business and hosted SMTP are
all metered, and InvoSmart is free for the shops that use it, so no gateway credentials are read
from the environment and none ship with the product:

1. `/api/notifications/baki` reads `platform_settings` and refuses a send outright when no
   gateway is both enabled and carrying the field that actually dispatches — an honest failure
   beats a queue nothing drains;
2. the `baki_reminders_insert` RLS policy still rejects a non-preview status without the
   feature, so a tampered client cannot write one;
3. nothing in the codebase dispatches to a paid gateway at all.

Preview always works for everyone — and preview is the product: the shopkeeper sends the
rendered reminder from their own phone, which costs the platform nothing.

---

## 9. Internationalisation

Not a routing concern — there is no `/en/...` prefix. The locale is a cookie plus a column on
`profiles`, so a user's language follows them across devices and the URL stays stable.

```
lib/i18n/dictionaries.ts   en (source of truth, `as const`) + bn
lib/i18n/index.ts          server: cookie → locale → dictionary
lib/i18n/provider.tsx      client context: t, locale, n(), money(), pick()
```

`Dictionary` is `Widen<typeof en>`, which strips the literal types `as const` produces. The key
*structure* stays enforced — a missing or misspelled Bangla key is a compile error — while any
translated string is accepted. Without the widen, `bn` would have to equal the English text.

Numbers and dates render through `Intl` with `bn-BD`, so Bangla users see Bangla digits
(৳১,২৫০) throughout, including on receipts.

---

## 10. Reporting

Eleven views do the aggregation in SQL. **Every one is declared
`WITH (security_invoker = true)`** — without it a view runs with its owner's privileges and
cheerfully leaks across tenants. This is the single most dangerous line to forget in a
multi-tenant Postgres schema, and the Test Panel's RLS probe checks it.

| View | Answers |
|---|---|
| `v_product_stock` | live stock, value, nearest expiry, FEFO pick location |
| `v_expiry_watch` | expiry buckets + colour codes (90/60/30/expired) |
| `v_reorder_list` | the auto-built To-Buy list |
| `v_dead_stock` | unsold ≥90 days **and** held ≥90 days |
| `v_baki_aging` | FIFO-correct receivables ageing |
| `v_baki_collection_daily` | daily Joma vs new credit |
| `v_sales_daily` / `v_pnl_monthly` | revenue, COGS, gross profit, margin |
| `v_top_products` / `v_purchase_summary` | best sellers, vendor spend |
| `v_menu_availability` | dish orderability + bottleneck ingredient |

`dashboard_summary()` rolls the headline numbers into one jsonb round-trip, so the dashboard
makes a single RPC rather than a dozen queries.

Cross-tenant aggregates (`platform_metrics`, `platform_tenants`, `rls_isolation_report`) are
`SECURITY DEFINER` with an explicit `is_super_admin()` guard as their first statement.

---

## 11. Request lifecycle

```
Request
  └── middleware.ts → updateSession()
        ├── refreshes the Supabase session (getUser, not getSession — it revalidates the JWT)
        └── coarse gate: signed in or not
  └── Server Component
        └── requireTenant() / requireSuperAdmin()   ← the real authorisation
              └── Supabase query under RLS           ← the real enforcement
```

Middleware decides only "signed in or not". Role and tenant checks happen in the page and,
decisively, in the database. Middleware alone is never an authorisation boundary — it runs before
the request reaches the code that knows what the data is.

---

## 12. Type safety

```
supabase/migrations/*.sql
        │  npx supabase gen types typescript
        ▼
lib/types/supabase.ts     GENERATED — never hand-edited
        │
        ▼
lib/types/database.ts     hand-written aliases (Product, Sale, VBakiAging…)
                          + the jsonb RPC shapes the generator can only see as `Json`
```

Regenerate after every migration. Hand-maintaining the generated file drifts from reality, and
a drifted type is worse than no type.

---

## 13. Decisions worth knowing

**Hand-written UI primitives instead of the shadcn CLI.** Same API and conventions, but no
interactive codegen step, so the build is reproducible offline.

**Tailwind v3, not v4.** The CSS-first v4 config is still settling; v3 with a classic
`tailwind.config.ts` is the better-trodden path for a design system with semantic domain colours.

**Ledger tables are append-only for tenants.** `sales`, `sale_items`, `baki_transactions` and
`stock_movements` have no tenant DELETE policy. Corrections happen through void and adjustment
rows, so a Baki dispute can always be reconstructed.

**Audit logging never fails an action.** `audit()` swallows its own errors — a logging problem
must not block a shopkeeper mid-sale.

**A staff login is a mobile number.** Supabase needs an email address to create an account, and
most shop staff in Bangladesh have none. `lib/auth/staff-login.ts` derives a synthetic address
— `8801955443322@staff.invosmart.app` — from the normalised number, and the sign-in page maps
whatever was typed through `signInEmailFor()`: anything containing `@` is used as-is, anything
else is treated as a number. The address is never shown to anyone and nothing is ever sent to
it, so it can only be derived from the number, never from the shop or the role — otherwise a
person's login would change when their job did.

**Staff logins are created by the owner, through the service role.**
`app/api/team/login/route.ts` is the only place that mints an account for somebody else. It
reads the caller's session first and takes the tenant from there, loads the employee row through
the *caller's* client so RLS decides whether that row is theirs, and will only create
`manager`, `cashier` or `staff` — an owner cannot mint a second owner, and `super_admin` is not
reachable from it at all. Order matters inside it: the employment record is linked to the new
account **before** the profile is given a tenant, because `trg_profile_employee_record` fires on
that update and would otherwise insert a duplicate staff row.

**A login is switched off, not deleted.** `sales.sold_by` references `auth.users` with
ON DELETE SET NULL, so deleting a departing salesman's account would erase his name from every
sale he ever made. The DELETE handler bans the account instead (`ban_duration`, a hundred years)
and sets `profiles.is_active = false` so the Employees screen can show the state without asking
the auth service about every row. Setting a password lifts the ban, which is why "let them back
in" and "they forgot their password" are one button rather than two.

**The dashboard is gated in the page, not only by RLS.** Everywhere else the rule is that the
database refuses what a role may not do and the UI simply does not offer it. The dashboard is
different because the harm is in the *reading*: profit, the Baki book and the ageing report are
exactly what a cashier's role withholds elsewhere. `DashboardView` takes the caller's effective
permissions and hides each tile, series and card behind the permission that governs the page it
links to. `/settings` goes further and redirects, because it lists every colleague's email.

**Secrets live in `platform_settings`, not only in env.** SMS, WhatsApp and SMTP credentials are
rotatable by the Super Admin at runtime without a redeploy. They are super-admin-only by RLS, and
the audit log records *which key* changed, never the value.

---

## 14. Known gaps

- **No automated test suite.** Verification was done by direct SQL against a live database
  (README → Verification). That found four real bugs, but it is not a regression suite.
- **No billing integration.** Plans and add-ons are modelled, priced and gated; payment capture
  (bKash/Nagad) is not implemented. Activation is a Super Admin action.
- **Notification dispatch is modelled, not wired.** Templates render, the paid gate is enforced
  end to end, reminders are recorded with status `queued` — the actual gateway POST is the
  remaining piece.
- **P&L omits operating expenses.** There is no expense ledger, so net profit equals gross profit
  less discounts. The UI states this rather than implying otherwise.
- **Offline is scoped to selling.** The service worker (`public/sw.js`) serves `/offline` for any
  navigation it cannot reach, and the till renders from a copy of the shop kept in IndexedDB, so
  a sale can be made and queued with no connection. Everything else — reports, the Baki ledger,
  settings, Super Admin — still needs the server. Mirroring ~15 tables to the device and
  reconciling stock divergence between two phones in one shop is a separate project, and was
  rejected rather than half-built.
