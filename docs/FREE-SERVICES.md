# Paid services: where they were, and what replaced them

InvoSmart is given free to the shops that use it, so nothing in it may be metered. A per-scan or
per-message cost would have to be passed on, and these shops will not pay it.

This file is the audit. **Part 1** is what the project uses today and what it costs. **Part 2**
is every paid service that was once wired in, with the free replacement on the same line.

Last verified: **2026-12-23**. Free-tier limits move — re-check the linked docs before you
design around a number here.

---

## Part 1 — What the project runs on today

| Service | What for | Plan | Costs today | Free alternatives, if you want to move |
|---|---|---|---|---|
| **Vercel** | Hosting the Next.js app | Hobby | **৳0** — but the licence is **non-commercial only** | **Cloudflare Workers** (free tier, Next.js via OpenNext) · **Netlify** free · **Render** free web service (sleeps when idle) · any VPS you already pay for |
| **Supabase** | Postgres, Auth, Storage, RLS | Free | **৳0** — **pauses after ~7 days idle**, and **only 2 active free projects per account** | **Neon** free Postgres (auto-suspends but wakes itself, no project cap) · **self-hosted Supabase** on a VPS (Docker, no pause, no cap) · **PocketBase** single binary, needs an auth/RLS rewrite |
| **GitHub** | Source, and the push that triggers a deploy | Free | **৳0** — unlimited public and private repositories | **GitLab** free · **Codeberg** · a bare remote on your own server |
| **Google Fonts** | The one web font, via `next/font/google` | Free | **৳0**, fetched at **build time** only — never by your users | **Self-host the font files** with `next/font/local` — also removes the build flake noted in the README |
| **Tesseract.js** | Invoice OCR, in the shopkeeper's browser | Open source | **৳0** — runs on the phone, assets self-hosted from `/public/tesseract` | Already the free option; nothing to replace |

### The two limits that are real

Neither of these shows up as a bill. Both can stop the product.

1. **Vercel Hobby is licensed for non-commercial use.** This is a licence term, not a meter —
   there is no warning email and no throttle. It holds while InvoSmart stays free to the shops.
   The day you charge a shop anything, Hobby no longer covers it and you need Vercel Pro ($20/mo)
   or one of the alternatives above.
2. **Supabase Free pauses a project after about 7 days without activity, and an account may
   keep only 2 free projects active at once.** This is what took the app down in December 2026:
   the project paused, and the two slots were already taken by other projects, so it could not
   be resumed. See `GUIDELINE.md` → *When the app will not open*.

### Figures worth not re-guessing

Checked against Vercel's own documentation on 2026-12-07, because older numbers nearly caused a
pointless rewrite:

- **Function duration** — Hobby default **300 s**, maximum **300 s**. (The widely repeated
  "10 s" and "60 s" figures are obsolete.)
- **Cron jobs** — Hobby gets **100 per project**, minimum interval **once per day**, with
  per-hour precision. Pro buys per-minute scheduling, not more jobs.

---

## Part 2 — Paid services that were removed

Each of these was once wired into the codebase. All are gone from the code, not merely switched
off: "off by default" is one stray environment variable away from a bill.

| Was | Used for | What it cost | Replaced by — free |
|---|---|---|---|
| **Anthropic Claude vision** (`@anthropic-ai/sdk`, `OCR_PROVIDER=anthropic`) | Reading messy and handwritten invoices | Per scan, per page | **Tesseract.js in the browser** — free, unlimited, English printed invoices; handwriting is typed into the review grid, which is what the amber cells are for |
| **Google Gemini vision** (`GOOGLE_GENERATIVE_AI_API_KEY`) | Same, alternative provider | Per scan | Same as above — the env var is gone; no provider was ever wired to it |
| **OpenAI vision** (`OPENAI_API_KEY`) | Same, alternative provider | Per scan | Same as above |
| **SMS gateway** (`SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`) | Sending Baki reminders | ~৳0.30–0.50 per SMS in Bangladesh | **Preview + the owner's own phone.** InvoSmart writes the message; the shopkeeper sends it from their handset on their existing SMS plan. Costs the platform nothing |
| **WhatsApp Business API** (`WHATSAPP_PROVIDER`, `WHATSAPP_API_KEY`, `WHATSAPP_PHONE_ID`) | Sending Baki reminders | Per conversation window | **`wa.me` click-to-chat link** — opens WhatsApp on the owner's phone with the message pre-filled. No API, no account, no charge |
| **Hosted SMTP / email** (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, …) | Emailing Baki reminders | Free only to a low cap, then per 1,000 | **`mailto:` link** from the owner's own mail app. If automated email is ever genuinely needed, Brevo's free tier allows 300/day |
| **Paid plans** — Starter ৳500, Pro ৳1,000, Restaurant ৳1,500, Max ৳2,500 | Charging the shops | Revenue, not cost | **Withdrawn.** Migration `0017_make_everything_free` prices every plan at zero and grants every feature unconditionally |
| **Baki notification add-on, ৳300/month** | Charging for reminders | Revenue, not cost | **Withdrawn** by the same migration; every pending request was switched to active |

### Sending the sale invoice on WhatsApp — built 2026-12-24

Asked for on 2026-12-23. The decision it forced is the same one as above.

Automatic, server-side sending needs the **WhatsApp Business Cloud API**: a Meta business
account, a verified sender number, approved message templates, and a charge for every utility
conversation. That is a metered service, and this product has none.

The free route is the one the Baki reminders already take, with one difference that makes it
better rather than worse here: **the message goes from the shop's own WhatsApp**, which is what
the shopkeeper wants anyway — the customer sees a message from the shop they just bought from,
not from a platform. Worth being exact about how: the link cannot name a sender, so what makes
it the shop's number is that the shop's phone is the one sending. The shop records its number
in Settings, and the till shows it at the counter so whoever is on the till can check that the
right account is signed in; the number also goes into the message so a customer can reply to
the shop rather than to a cashier's handset. InvoSmart composes the message (amount, and the invoice or a link to it)
and opens it in the shopkeeper's WhatsApp with a `wa.me` / `api.whatsapp.com/send` link; they
tap send. One tap, no account, no bill, and it works from the phone they are already holding.

What that costs: it is not automatic. If a shop ever wants hands-off sending, that is a
deliberate decision to take on a metered service, and it would be theirs to pay for — not the
platform's.

**What shipped.** `lib/pos/whatsapp.ts` normalises the number and composes the message; the
till opens `https://wa.me/<number>?text=<message>` when a sale completes with a number in the
optional field, and the receipt dialog keeps a **Send on WhatsApp** button for a second try.
No account, no key, no bill — the link is a public URL scheme. Nothing was added to
`package.json` for it. A cart longer than eight lines sends a link to `/i/<sale id>` instead of
the lines, which costs nothing either: it is a page this app already serves.

**The one thing the free route cannot do** is choose which account sends. That is the whole of
what the Cloud API would buy, and it is not worth a per-conversation bill on a product that is
free to the shops.

### Why the billing tables still exist

Migration `0017` did **not** drop `plans`, `addons`, `tenant_addons` or `tenant_feature_flags`.
Everything is priced at zero and `public.tenant_features()` grants every feature, so the gate is
neutralised in **one SQL function**. Charging again would mean restoring that function — a
decision. Dropping the tables would make it a rewrite. Per-tenant overrides survive on purpose:
a Super Admin can still switch one feature off for one shop, which is how you handle abuse.

`/settings/billing` is kept for the same reason — it explains that there is nothing to bill,
because an old bookmark landing on a 404 is a worse answer than a straight explanation.

---

## If you want to move off Vercel and Supabase entirely

The cheapest genuinely-commercial setup, if InvoSmart ever stops being free to its users:

- **One VPS** (Hetzner CX22 ≈ €4/mo, Contabo similar) running **self-hosted Supabase** via
  Docker and the Next.js app behind Caddy. No pause, no project cap, no non-commercial clause.
- Or keep Supabase and move only the app to **Cloudflare Workers**, whose free tier carries no
  non-commercial restriction.

Both are a deliberate move, not a drift. Nothing in the current setup bills you by surprise.
