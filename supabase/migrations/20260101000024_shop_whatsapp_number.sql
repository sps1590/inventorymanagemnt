-- ---------------------------------------------------------------------------
-- 0024 — the shop's own WhatsApp number
--
-- This is a SaaS: there is no one platform number that receipts go out from,
-- and there should not be. The customer should see a message from the shop
-- they just bought from, which means every shop supplies its own number.
--
-- What this column does and does not do is worth writing down, because the
-- name invites a wrong assumption. A `wa.me` link opens WhatsApp on whatever
-- device the till is running on and sends from whatever account is signed in
-- there — the link cannot name a sender, and no free route can. Choosing the
-- sending account by itself would need the WhatsApp Business Cloud API, which
-- bills per conversation and is therefore out (docs/FREE-SERVICES.md).
--
-- So this is the number the shop *says* it sends from. The till shows it at
-- the counter, so whoever is on the till can see which account should be
-- signed in on that phone, and it goes into the message so a customer who got
-- the receipt from a staff member's handset still has the shop's own number to
-- reply to. Both are real problems in a shop with more than one phone.
-- ---------------------------------------------------------------------------

alter table public.tenant_settings
  add column if not exists whatsapp_number text;

comment on column public.tenant_settings.whatsapp_number is
  'The shop''s own WhatsApp number, shown at the till and written into the '
  'receipt message. Does not and cannot choose the sending account: a wa.me '
  'link always sends from the account signed in on the device.';
