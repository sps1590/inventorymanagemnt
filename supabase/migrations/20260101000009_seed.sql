-- =============================================================================
-- InvoSmart :: 0009 :: Seed data
-- -----------------------------------------------------------------------------
-- Idempotent. Creates:
--   * global units + notification templates (EN/BN)
--   * the plan catalogue (Free public; paid plans ready but HIDDEN)
--   * the paid Baki-notifications add-on (BDT 300/mo default)
--   * platform settings placeholders for SMS / WhatsApp / SMTP
--   * 1 Super Admin account
--   * 3 demo tenants with realistic data: Pharmacy, Grocery, Restaurant
--
-- THESE ARE THROWAWAY TEST CREDENTIALS for a system that has no real users yet.
-- Change the Super Admin password immediately after the first login, and see
-- README.md -> "First run" for how.
-- =============================================================================

-- =============================================================================
-- Seed helper: create (or reuse) a confirmed email/password auth user.
-- =============================================================================
create or replace function app.seed_user(
  p_id       uuid,
  p_email    text,
  p_password text,
  p_name     text,
  p_phone    text default null,
  p_locale   text default 'bn'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_has_provider_id boolean;
begin
  select id into v_id from auth.users where email = p_email;
  if v_id is not null then
    return v_id;
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
    is_super_admin, is_sso_user, is_anonymous
  ) values (
    '00000000-0000-0000-0000-000000000000',
    p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(), now(), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('full_name', p_name, 'phone', p_phone, 'locale', p_locale),
    false, false, false
  );

  -- auth.identities gained provider_id in later Supabase releases; detect it so
  -- this seed works on both old and new projects.
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'auth' and table_name = 'identities'
      and column_name = 'provider_id'
  ) into v_has_provider_id;

  if v_has_provider_id then
    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      extensions.gen_random_uuid(), p_id, p_id::text,
      jsonb_build_object(
        'sub', p_id::text, 'email', p_email,
        'email_verified', true, 'phone_verified', false
      ),
      'email', now(), now(), now()
    );
  else
    insert into auth.identities (
      id, user_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      extensions.gen_random_uuid(), p_id,
      jsonb_build_object(
        'sub', p_id::text, 'email', p_email,
        'email_verified', true, 'phone_verified', false
      ),
      'email', now(), now(), now()
    );
  end if;

  return p_id;
end$$;

-- =============================================================================
-- GLOBAL UNITS
-- =============================================================================
insert into public.units (tenant_id, code, name_en, name_bn, base_code, factor, allow_fraction, sort_order)
values
  (null, 'pcs',     'Piece',      'পিস',        null,  1,     false, 1),
  (null, 'kg',      'Kilogram',   'কেজি',       null,  1,     true,  2),
  (null, 'gm',      'Gram',       'গ্রাম',       'kg',  0.001, true,  3),
  (null, 'liter',   'Litre',      'লিটার',       null,  1,     true,  4),
  (null, 'ml',      'Millilitre', 'মিলিলিটার',   'liter', 0.001, true, 5),
  (null, 'carton',  'Carton',     'কার্টন',      null,  1,     false, 6),
  (null, 'dozen',   'Dozen',      'ডজন',        'pcs', 12,    false, 7),
  (null, 'packet',  'Packet',     'প্যাকেট',     null,  1,     false, 8),
  (null, 'bottle',  'Bottle',     'বোতল',       null,  1,     false, 9),
  (null, 'strip',   'Strip',      'স্ট্রিপ',      null,  1,     false, 10),
  (null, 'box',     'Box',        'বক্স',        null,  1,     false, 11),
  (null, 'plate',   'Plate',      'প্লেট',       null,  1,     false, 12),
  (null, 'cup',     'Cup',        'কাপ',        null,  1,     false, 13),
  (null, 'bowl',    'Bowl',       'বাটি',       null,  1,     false, 14),
  (null, 'sack',    'Sack',       'বস্তা',       null,  1,     false, 15)
on conflict do nothing;

-- =============================================================================
-- NOTIFICATION TEMPLATES (global defaults, EN + BN)
-- =============================================================================
insert into public.notification_templates
  (tenant_id, key, channel, subject_en, subject_bn, body_en, body_bn)
values
  (null, 'baki_due_reminder', 'sms', null, null,
   'Dear {{customer_name}}, your outstanding balance at {{shop_name}} is BDT {{amount_due}}. Please settle at your convenience. Thank you.',
   'প্রিয় {{customer_name}}, {{shop_name}} এ আপনার বাকি আছে {{amount_due}} টাকা। অনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ।'),
  (null, 'baki_due_reminder', 'whatsapp', null, null,
   '*{{shop_name}}* — Baki Reminder%0A%0ADear {{customer_name}},%0AOutstanding: *BDT {{amount_due}}*%0ALast payment: {{last_payment_date}}%0A%0APlease settle at your convenience. Thank you!',
   '*{{shop_name}}* — বাকি স্মরণিকা%0A%0Aপ্রিয় {{customer_name}},%0Aবাকি: *{{amount_due}} টাকা*%0Aসর্বশেষ পরিশোধ: {{last_payment_date}}%0A%0Aঅনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ!'),
  (null, 'baki_due_reminder', 'email',
   'Payment reminder from {{shop_name}}',
   '{{shop_name}} থেকে পরিশোধের স্মরণিকা',
   'Dear {{customer_name}},

This is a friendly reminder that your outstanding balance at {{shop_name}} is BDT {{amount_due}}.

Last payment received: {{last_payment_date}}

You can settle the amount at the shop or via mobile banking. Please contact us at {{shop_phone}} with any questions.

Thank you for your continued trust.
{{shop_name}}',
   'প্রিয় {{customer_name}},

{{shop_name}} এ আপনার বাকির পরিমাণ {{amount_due}} টাকা।

সর্বশেষ পরিশোধ: {{last_payment_date}}

আপনি দোকানে এসে অথবা মোবাইল ব্যাংকিং এর মাধ্যমে পরিশোধ করতে পারেন। কোনো প্রশ্ন থাকলে {{shop_phone}} নম্বরে যোগাযোগ করুন।

আপনার আস্থার জন্য ধন্যবাদ।
{{shop_name}}'),
  (null, 'sale_receipt', 'sms', null, null,
   '{{shop_name}}: Invoice {{invoice_no}} — Total BDT {{total}}, Paid BDT {{paid}}, Due BDT {{due}}. Thank you!',
   '{{shop_name}}: ইনভয়েস {{invoice_no}} — মোট {{total}} টাকা, জমা {{paid}} টাকা, বাকি {{due}} টাকা। ধন্যবাদ!'),
  (null, 'payment_received', 'sms', null, null,
   '{{shop_name}}: Received BDT {{amount}} from you. Remaining balance BDT {{amount_due}}. Thank you!',
   '{{shop_name}}: আপনার কাছ থেকে {{amount}} টাকা জমা নেওয়া হয়েছে। অবশিষ্ট বাকি {{amount_due}} টাকা। ধন্যবাদ!')
on conflict do nothing;

-- =============================================================================
-- PLANS
-- -----------------------------------------------------------------------------
-- `free_trial` is the ONLY public plan at launch: the core SaaS is 100% free
-- with a 1-month full-feature trial. Paid plans exist, fully configured, with
-- is_public = false so the Super Admin can reveal them whenever they choose.
-- =============================================================================
insert into public.plans (
  code, name_en, name_bn, description_en, description_bn,
  price_bdt, billing_period, trial_days, features, limits,
  is_active, is_public, is_default, sort_order
) values
  (
    'free_trial',
    'Free (All Features, 1 Month)',
    'ফ্রি (সব ফিচার, ১ মাস)',
    'Every core feature free for 30 days: inventory, POS, OCR invoice scanning and the Baki Tally Khata. No card required.',
    '৩০ দিনের জন্য সব কোর ফিচার ফ্রি: ইনভেন্টরি, পস, ওসিআর ইনভয়েস স্ক্যান এবং বাকি খাতা। কার্ড লাগবে না।',
    0, 'monthly', 30,
    '["inventory","pos","baki_khata","ocr_scan","multi_location","alerts",
      "vendor_management","reports_basic","reports_pnl","restaurant_mode",
      "recipe_mapping","dead_stock","export_csv"]'::jsonb,
    '{"max_users":5,"max_products":2000,"max_branches":1}'::jsonb,
    true, true, true, 0
  ),
  (
    'starter',
    'Starter', 'স্টার্টার',
    'Manual stock entry, fast POS, low-stock and expiry alerts, and the Baki Tally Khata.',
    'ম্যানুয়াল স্টক এন্ট্রি, দ্রুত পস, স্টক ও এক্সপায়ারি অ্যালার্ট এবং বাকি খাতা।',
    500, 'monthly', 0,
    '["inventory","pos","baki_khata","alerts","multi_location","reports_basic"]'::jsonb,
    '{"max_users":2,"max_products":500,"max_branches":1}'::jsonb,
    true, false, false, 1
  ),
  (
    'pro',
    'Pro', 'প্রো',
    'Everything in Starter plus AI invoice OCR, multi-godown tracking, full Baki management and P&L analytics.',
    'স্টার্টারের সব কিছু এবং এআই ইনভয়েস ওসিআর, মাল্টি-গুদাম ট্র্যাকিং, সম্পূর্ণ বাকি ব্যবস্থাপনা ও লাভ-ক্ষতি বিশ্লেষণ।',
    1000, 'monthly', 0,
    '["inventory","pos","baki_khata","ocr_scan","multi_location","alerts",
      "vendor_management","reports_basic","reports_pnl","dead_stock","export_csv"]'::jsonb,
    '{"max_users":5,"max_products":5000,"max_branches":2}'::jsonb,
    true, false, false, 2
  ),
  (
    'restaurant',
    'Restaurant / Multi-Branch', 'রেস্টুরেন্ট / মাল্টি-ব্রাঞ্চ',
    'Everything in Pro plus menu-to-inventory recipe mapping, KOT order taking and multi-branch support.',
    'প্রো-এর সব কিছু এবং মেনু-টু-ইনভেন্টরি রেসিপি ম্যাপিং, কেওটি অর্ডার এবং মাল্টি-ব্রাঞ্চ সাপোর্ট।',
    1500, 'monthly', 0,
    '["inventory","pos","baki_khata","ocr_scan","multi_location","alerts",
      "vendor_management","reports_basic","reports_pnl","restaurant_mode",
      "recipe_mapping","dead_stock","export_csv","multi_branch"]'::jsonb,
    '{"max_users":15,"max_products":10000,"max_branches":10}'::jsonb,
    true, false, false, 3
  ),
  (
    'max',
    'Max', 'ম্যাক্স',
    'Everything unlocked, including built-in bulk SMS and WhatsApp automation for Baki reminders.',
    'সব কিছু আনলকড, বাকি স্মরণিকার জন্য বিল্ট-ইন বাল্ক এসএমএস ও হোয়াটসঅ্যাপ অটোমেশন সহ।',
    2500, 'monthly', 0,
    '["inventory","pos","baki_khata","ocr_scan","multi_location","alerts",
      "vendor_management","reports_basic","reports_pnl","restaurant_mode",
      "recipe_mapping","dead_stock","export_csv","multi_branch",
      "baki_notifications","bulk_sms","bulk_whatsapp","api_access","priority_support"]'::jsonb,
    '{"max_users":50,"max_products":50000,"max_branches":50}'::jsonb,
    true, false, false, 4
  )
on conflict (code) do update set
  name_en        = excluded.name_en,
  name_bn        = excluded.name_bn,
  description_en = excluded.description_en,
  description_bn = excluded.description_bn,
  features       = excluded.features,
  limits         = excluded.limits,
  sort_order     = excluded.sort_order;

-- =============================================================================
-- PAID ADD-ON: Baki Notifications
-- -----------------------------------------------------------------------------
-- Paid from day one, never included in the free tier or granted by the trial.
-- Price is editable by the Super Admin at any time.
-- =============================================================================
insert into public.addons (
  code, name_en, name_bn, description_en, description_bn,
  price_bdt, billing_period, features, is_active, requires_manual_approval, sort_order
) values
  (
    'baki_notifications',
    'Automated Baki Notifications (SMS / WhatsApp / Email)',
    'অটোমেটেড বাকি নোটিফিকেশন (এসএমএস / হোয়াটসঅ্যাপ / ইমেইল)',
    'Send automated or 1-click Baki payment reminders and transaction receipts to customers over SMS, WhatsApp and Email. This is a paid add-on and is NOT included in the free plan.',
    'গ্রাহকদের কাছে এসএমএস, হোয়াটসঅ্যাপ ও ইমেইলে অটোমেটিক বা ১-ক্লিকে বাকি পরিশোধের স্মরণিকা ও লেনদেনের রসিদ পাঠান। এটি একটি পেইড অ্যাড-অন এবং ফ্রি প্ল্যানে অন্তর্ভুক্ত নয়।',
    300, 'monthly',
    '["baki_notifications","sms_reminders","whatsapp_reminders","email_reminders"]'::jsonb,
    true, true, 1
  )
on conflict (code) do update set
  name_en        = excluded.name_en,
  name_bn        = excluded.name_bn,
  description_en = excluded.description_en,
  description_bn = excluded.description_bn,
  features       = excluded.features;

-- =============================================================================
-- PLATFORM SETTINGS (gateway placeholders — filled in by the Super Admin UI)
-- =============================================================================
insert into public.platform_settings (key, value, is_secret, label_en, label_bn)
values
  ('sms_gateway',
   '{"provider":"","api_url":"","api_key":"","sender_id":"","enabled":false}'::jsonb,
   true, 'SMS Gateway', 'এসএমএস গেটওয়ে'),
  ('whatsapp_api',
   '{"provider":"","api_url":"","api_key":"","phone_number_id":"","enabled":false}'::jsonb,
   true, 'WhatsApp Business API', 'হোয়াটসঅ্যাপ বিজনেস এপিআই'),
  ('smtp',
   '{"host":"","port":587,"user":"","password":"","from":"","secure":true,"enabled":false}'::jsonb,
   true, 'Email (SMTP)', 'ইমেইল (এসএমটিপি)'),
  ('ocr',
   '{"provider":"mock","model":"","api_key":"","enabled":true}'::jsonb,
   true, 'AI / OCR Provider', 'এআই / ওসিআর প্রোভাইডার'),
  ('billing',
   '{"currency":"BDT","bkash":"","nagad":"","bank_details":"","trial_days":30}'::jsonb,
   false, 'Billing & Trial', 'বিলিং ও ট্রায়াল'),
  ('branding',
   '{"platform_name":"InvoSmart","support_phone":"","support_email":"","default_locale":"bn"}'::jsonb,
   false, 'Platform Branding', 'প্ল্যাটফর্ম ব্র্যান্ডিং')
on conflict (key) do nothing;

-- =============================================================================
-- ACCOUNTS + DEMO TENANTS
-- =============================================================================
do $$
declare
  -- Fixed UUIDs keep the seed idempotent and the Test Panel links stable.
  v_super_id   uuid := '00000000-0000-4000-a000-000000000001';
  v_pharma_uid uuid := '00000000-0000-4000-a000-000000000002';
  v_grocer_uid uuid := '00000000-0000-4000-a000-000000000003';
  v_resto_uid  uuid := '00000000-0000-4000-a000-000000000004';

  v_pharma_tid uuid := '00000000-0000-4000-b000-000000000001';
  v_grocer_tid uuid := '00000000-0000-4000-b000-000000000002';
  v_resto_tid  uuid := '00000000-0000-4000-b000-000000000003';

  v_free_plan  uuid;
  v_addon_id   uuid;

  -- Demo passwords. Throwaway credentials for seeded demo shops.
  -- The platform administrator's password is deliberately NOT hard-coded.
  -- This repository is public, so a literal here would ship a known admin
  -- credential to every clone and every fresh deploy.
  --
  -- It is taken from the `invosmart.super_admin_password` database setting when
  -- an operator has set one (handy for local development), and otherwise from a
  -- random value that nobody — including whoever ran this migration — ever
  -- sees. In that case the password must be set deliberately afterwards;
  -- docs/DEPLOYMENT.md section 5 has the snippet.
  c_super_pw  constant text := coalesce(
    nullif(current_setting('invosmart.super_admin_password', true), ''),
    'unset-rotate-me-' || replace(extensions.gen_random_uuid()::text, '-', '')
  );
  c_pharma_pw constant text := 'DemoPharma#2026';
  c_grocer_pw constant text := 'DemoGrocer#2026';
  c_resto_pw  constant text := 'DemoResto#2026';
begin
  select id into v_free_plan from public.plans where code = 'free_trial';
  select id into v_addon_id from public.addons where code = 'baki_notifications';

  -- ---------------------------------------------------------------------
  -- 1. SUPER ADMIN (platform owner — no tenant)
  -- ---------------------------------------------------------------------
  perform app.seed_user(
    v_super_id, 'superadmin@invosmart.app', c_super_pw,
    'Platform Super Admin', '+8801700000000', 'en'
  );

  update public.profiles
     set role = 'super_admin', tenant_id = null, full_name = 'Platform Super Admin',
         locale = 'en', is_active = true
   where id = v_super_id;

  -- ---------------------------------------------------------------------
  -- 2. DEMO TENANTS
  -- ---------------------------------------------------------------------
  insert into public.tenants (
    id, name, slug, business_type, plan_id, subscription_status,
    trial_ends_at, phone, email, address, locale, is_demo
  ) values
    (v_pharma_tid, 'Demo Pharmacy — Nabin Medical Hall', 'demo-pharmacy',
     'pharmacy', v_free_plan, 'trialing', now() + interval '30 days',
     '+8801711111111', 'demo.pharmacy@invosmart.app',
     'Shop 4, Medicine Market, Dhanmondi, Dhaka', 'bn', true),
    (v_grocer_tid, 'Demo Grocery — Hasan Store', 'demo-grocery',
     'grocery', v_free_plan, 'trialing', now() + interval '30 days',
     '+8801722222222', 'demo.grocery@invosmart.app',
     'Bazar Road, Mirpur 10, Dhaka', 'bn', true),
    (v_resto_tid, 'Demo Restaurant — Bhai Bhai Hotel', 'demo-restaurant',
     'restaurant', v_free_plan, 'trialing', now() + interval '30 days',
     '+8801733333333', 'demo.restaurant@invosmart.app',
     'Station Road, Uttara, Dhaka', 'bn', true)
  on conflict (id) do nothing;

  -- Tenant settings: pharmacy enforces strict FEFO, the others do not.
  insert into public.tenant_settings (
    tenant_id, invoice_prefix, fefo_strict, block_expired_sales,
    expiry_alert_days, baki_reminder_after_days, default_low_stock_qty
  ) values
    (v_pharma_tid, 'RX',  true,  true,  '{90,60,30}', 7,  10),
    (v_grocer_tid, 'GRC', false, true,  '{90,30}',    10, 5),
    (v_resto_tid,  'RST', false, true,  '{30,15}',    5,  3)
  on conflict (tenant_id) do nothing;

  -- ---------------------------------------------------------------------
  -- 3. DEMO OWNERS
  -- ---------------------------------------------------------------------
  perform app.seed_user(v_pharma_uid, 'demo.pharmacy@invosmart.app', c_pharma_pw,
                        'Nabin Chandra (Demo Pharmacist)', '+8801711111111', 'bn');
  perform app.seed_user(v_grocer_uid, 'demo.grocery@invosmart.app', c_grocer_pw,
                        'Hasan Mahmud (Demo Grocer)', '+8801722222222', 'bn');
  perform app.seed_user(v_resto_uid, 'demo.restaurant@invosmart.app', c_resto_pw,
                        'Rafiq Islam (Demo Restaurateur)', '+8801733333333', 'bn');

  update public.profiles set tenant_id = v_pharma_tid, role = 'owner'
   where id = v_pharma_uid;
  update public.profiles set tenant_id = v_grocer_tid, role = 'owner'
   where id = v_grocer_uid;
  update public.profiles set tenant_id = v_resto_tid, role = 'owner'
   where id = v_resto_uid;

  update public.profiles set is_demo = true
   where id in (v_pharma_uid, v_grocer_uid, v_resto_uid);

  update public.tenants set owner_user_id = v_pharma_uid where id = v_pharma_tid;
  update public.tenants set owner_user_id = v_grocer_uid where id = v_grocer_tid;
  update public.tenants set owner_user_id = v_resto_uid  where id = v_resto_tid;

  -- ---------------------------------------------------------------------
  -- 4. DEMO ACCOUNT REGISTRY (surfaced in Super Admin + Test Panel)
  -- ---------------------------------------------------------------------
  insert into public.demo_accounts (
    user_id, tenant_id, email, password_plain, label_en, label_bn,
    business_type, role, note
  ) values
    (v_pharma_uid, v_pharma_tid, 'demo.pharmacy@invosmart.app', c_pharma_pw,
     'Demo Pharmacy (FEFO + batch/expiry)', 'ডেমো ফার্মেসি (ফিফো + ব্যাচ/এক্সপায়ারি)',
     'pharmacy', 'owner',
     'Strict FEFO is ON. Includes expired and short-dated batches for alert testing.'),
    (v_grocer_uid, v_grocer_tid, 'demo.grocery@invosmart.app', c_grocer_pw,
     'Demo Grocery (multi-unit + Baki Khata)', 'ডেমো মুদিখানা (মাল্টি-ইউনিট + বাকি খাতা)',
     'grocery', 'owner',
     'Multi-unit stock with an active Baki Tally Khata carrying outstanding dues.'),
    (v_resto_uid, v_resto_tid, 'demo.restaurant@invosmart.app', c_resto_pw,
     'Demo Restaurant (recipes + KOT)', 'ডেমো রেস্টুরেন্ট (রেসিপি + কেওটি)',
     'restaurant', 'owner',
     'Menu-to-inventory recipes. One dish is deliberately out of stock.')
  -- The platform administrator is intentionally absent from this table.
  -- `demo_accounts` stores PLAINTEXT passwords so the Super Admin and Test
  -- Panel UIs can offer one-click sign-in to throwaway demo shops. The person
  -- reading that panel IS the administrator, so a row for their own account
  -- would buy nothing and would put the platform owner's live password in a
  -- queryable table. The spec's "demo accounts with one-click auto-login" is
  -- satisfied by the three shops above.
  on conflict (email) do update set
    password_plain = excluded.password_plain,
    label_en       = excluded.label_en,
    label_bn       = excluded.label_bn,
    note           = excluded.note,
    user_id        = excluded.user_id,
    tenant_id      = excluded.tenant_id;

  -- ---------------------------------------------------------------------
  -- 5. ADD-ON STATE — demonstrates both sides of the paid gate
  --    Grocery  -> pending  (owner opted in at registration, not yet paid)
  --    Pharmacy -> active   (Super Admin approved it, so sending works)
  -- ---------------------------------------------------------------------
  insert into public.tenant_addons (tenant_id, addon_id, status, note)
  values (v_grocer_tid, v_addon_id, 'pending',
          'Owner selected the add-on during registration. Awaiting payment + activation.')
  on conflict (tenant_id, addon_id) do nothing;

  insert into public.tenant_addons (
    tenant_id, addon_id, status, activated_at, expires_at, activated_by, note
  )
  values (v_pharma_tid, v_addon_id, 'active', now(), now() + interval '30 days',
          v_super_id, 'Activated by Super Admin for demonstration.')
  on conflict (tenant_id, addon_id) do nothing;
end$$;

-- =============================================================================
-- DEMO DATA :: PHARMACY
-- =============================================================================
do $$
declare
  t uuid := '00000000-0000-4000-b000-000000000001';
  u uuid := '00000000-0000-4000-a000-000000000002';
  l_godown uuid; l_store uuid; l_rackA uuid; l_rackB uuid; l_fridge uuid;
  c_tab uuid; c_syrup uuid; c_inj uuid; c_cream uuid;
  v_square uuid; v_beximco uuid; v_incepta uuid;
  p record;
  cust_karim uuid; cust_sultana uuid; cust_jamal uuid;
  s_id uuid;
  v_order uuid;
  v_inv uuid;
begin
  if exists (select 1 from public.products where tenant_id = t) then
    return;  -- already seeded
  end if;

  -- ---- Locations: 3-tier hierarchy -------------------------------------
  insert into public.locations (tenant_id, kind, name, name_bn, code, sort_order)
  values (t, 'warehouse', 'Main Godown', 'প্রধান গুদাম', 'GD-1', 1)
  returning id into l_godown;

  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code, sort_order)
  values (t, l_godown, 'store', 'Front Shop', 'সামনের দোকান', 'ST-1', 1)
  returning id into l_store;

  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code, sort_order)
  values (t, l_store, 'rack', 'Rack A (Tablets)', 'র‍্যাক এ (ট্যাবলেট)', 'A', 1)
  returning id into l_rackA;

  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code, sort_order)
  values (t, l_store, 'rack', 'Rack B (Syrups)', 'র‍্যাক বি (সিরাপ)', 'B', 2)
  returning id into l_rackB;

  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code, sort_order)
  values (t, l_store, 'rack', 'Fridge (Insulin / Vaccines)', 'ফ্রিজ (ইনসুলিন / ভ্যাকসিন)', 'F', 3)
  returning id into l_fridge;

  -- ---- Categories ------------------------------------------------------
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Tablet', 'ট্যাবলেট', 1) returning id into c_tab;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Syrup', 'সিরাপ', 2) returning id into c_syrup;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Injection', 'ইনজেকশন', 3) returning id into c_inj;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Cream / Ointment', 'ক্রিম / মলম', 4) returning id into c_cream;

  -- ---- Vendors with MR/SR contacts -------------------------------------
  insert into public.vendors (
    tenant_id, company_name, rep_name, rep_phone, rep_designation,
    phone, address, visit_schedule, visit_note, payment_terms_days
  ) values
    (t, 'Square Pharmaceuticals Ltd.', 'Md. Shafiq', '+8801811000001', 'MR',
     '+880255000001', 'Square Centre, Mohakhali, Dhaka',
     '{"days":["sat","wed"],"time":"11:00"}'::jsonb,
     'Visits Saturday and Wednesday late morning', 30)
  returning id into v_square;

  insert into public.vendors (
    tenant_id, company_name, rep_name, rep_phone, rep_designation,
    phone, address, visit_schedule, payment_terms_days
  ) values
    (t, 'Beximco Pharmaceuticals', 'Rezaul Karim', '+8801811000002', 'MR',
     '+880255000002', 'Dhanmondi, Dhaka',
     '{"days":["mon"],"time":"16:00"}'::jsonb, 15)
  returning id into v_beximco;

  insert into public.vendors (
    tenant_id, company_name, rep_name, rep_phone, rep_designation,
    phone, visit_schedule, payment_terms_days, opening_due
  ) values
    (t, 'Incepta Pharmaceuticals', 'Tanvir Ahmed', '+8801811000003', 'SR',
     '+880255000003', '{"days":["tue","thu"],"time":"10:30"}'::jsonb, 21, 4500)
  returning id into v_incepta;

  -- ---- Products: generic + brand, pack size, batch/expiry tracked ------
  insert into public.products (
    tenant_id, sku, barcode, name, name_bn, generic_name, brand, manufacturer,
    category_id, unit_code, pack_size, default_cost_price, default_sell_price,
    mrp, reorder_level, reorder_qty, default_location_id,
    is_batch_tracked, is_expiry_tracked, requires_prescription
  ) values
    (t, 'RX-PARA-500', '8941100100017', 'Napa 500mg', 'নাপা ৫০০ মি.গ্রা.',
     'Paracetamol', 'Napa', 'Beximco', c_tab, 'strip', '10x10', 8.00, 12.00, 12.00,
     20, 100, l_rackA, true, true, false),
    (t, 'RX-ESO-20', '8941100100024', 'Sergel 20mg', 'সার্জেল ২০ মি.গ্রা.',
     'Esomeprazole', 'Sergel', 'Healthcare', c_tab, 'strip', '10x14', 56.00, 70.00, 70.00,
     15, 60, l_rackA, true, true, false),
    (t, 'RX-AZI-500', '8941100100031', 'Azithrocin 500mg', 'এজিথ্রোসিন ৫০০',
     'Azithromycin', 'Azithrocin', 'Square', c_tab, 'strip', '1x3', 90.00, 110.00, 110.00,
     10, 30, l_rackA, true, true, true),
    (t, 'RX-MET-500', '8941100100048', 'Comet 500mg', 'কমেট ৫০০',
     'Metformin HCl', 'Comet', 'Square', c_tab, 'strip', '10x10', 40.00, 52.00, 52.00,
     12, 50, l_rackA, true, true, true),
    (t, 'RX-CET-10', '8941100100055', 'Alatrol 10mg', 'অ্যালাট্রল ১০',
     'Cetirizine', 'Alatrol', 'Square', c_tab, 'strip', '10x10', 18.00, 25.00, 25.00,
     15, 60, l_rackA, true, true, false),
    (t, 'RX-AMOX-SYR', '8941100100062', 'Moxacil Syrup 100ml', 'মক্সাসিল সিরাপ',
     'Amoxicillin', 'Moxacil', 'Square', c_syrup, 'bottle', '100 ml', 65.00, 85.00, 85.00,
     8, 24, l_rackB, true, true, true),
    (t, 'RX-ORS', '8941100100079', 'ORSaline-N', 'ওরস্যালাইন-এন',
     'Oral Rehydration Salt', 'ORSaline', 'SMC', c_syrup, 'packet', '20.5 gm',
     5.00, 7.00, 7.00, 50, 200, l_rackB, true, true, false),
    (t, 'RX-INS-30', '8941100100086', 'Insulin Mixtard 30/70', 'ইনসুলিন মিক্সটার্ড',
     'Human Insulin', 'Mixtard', 'Novo Nordisk', c_inj, 'bottle', '10 ml',
     420.00, 480.00, 480.00, 4, 12, l_fridge, true, true, true),
    (t, 'RX-DICLO-GEL', '8941100100093', 'Voltalin Gel 30gm', 'ভোলটালিন জেল',
     'Diclofenac Diethylamine', 'Voltalin', 'Novartis', c_cream, 'pcs', '30 gm',
     115.00, 145.00, 145.00, 6, 18, l_rackA, true, true, false),
    (t, 'RX-VITC', '8941100100109', 'Ceevit 250mg', 'সিভিট ২৫০',
     'Ascorbic Acid', 'Ceevit', 'Square', c_tab, 'strip', '10x10', 22.00, 30.00, 30.00,
     10, 40, l_rackA, true, true, false);

  -- ---- Batches: a deliberate spread across every expiry bucket ---------
  -- Healthy stock
  for p in select id, sku, default_cost_price, default_sell_price from public.products where tenant_id = t loop
    if p.sku = 'RX-PARA-500' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, lot_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values
        (t, p.id, 'NP2401', 'L-NP-2401', current_date - 200, current_date + 400,
         120, 85, 8.00, 12.00, l_rackA, v_beximco, now() - interval '60 days'),
        -- 30-day short-dated (RED in the UI)
        (t, p.id, 'NP2312', 'L-NP-2312', current_date - 330, current_date + 22,
         60, 18, 7.80, 12.00, l_rackA, v_beximco, now() - interval '120 days');
    elsif p.sku = 'RX-ESO-20' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values
        (t, p.id, 'SG2403', current_date - 120, current_date + 500,
         40, 32, 56.00, 70.00, l_rackA, v_incepta, now() - interval '30 days'),
        -- 60-day bucket (AMBER)
        (t, p.id, 'SG2311', current_date - 400, current_date + 52,
         30, 9, 55.00, 70.00, l_rackA, v_incepta, now() - interval '150 days');
    elsif p.sku = 'RX-AZI-500' then
      -- 90-day bucket (YELLOW)
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'AZ2402', current_date - 180, current_date + 85,
        25, 14, 90.00, 110.00, l_rackA, v_square, now() - interval '45 days');
    elsif p.sku = 'RX-MET-500' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'CM2405', current_date - 60, current_date + 600,
        50, 44, 40.00, 52.00, l_rackA, v_square, now() - interval '20 days');
    elsif p.sku = 'RX-CET-10' then
      -- Already EXPIRED: proves the expired-sale block and the red alert
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values
        (t, p.id, 'AL2210', current_date - 700, current_date - 15,
         40, 11, 17.50, 25.00, l_rackA, v_square, now() - interval '400 days'),
        (t, p.id, 'AL2406', current_date - 40, current_date + 520,
         60, 52, 18.00, 25.00, l_rackA, v_square, now() - interval '15 days');
    elsif p.sku = 'RX-AMOX-SYR' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'MX2404', current_date - 90, current_date + 270,
        24, 6, 65.00, 85.00, l_rackB, v_square, now() - interval '35 days');
    elsif p.sku = 'RX-ORS' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, received_at)
      values (t, p.id, 'ORS2405', current_date - 70, current_date + 640,
        300, 240, 5.00, 7.00, l_rackB, now() - interval '25 days');
    elsif p.sku = 'RX-INS-30' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'INS2404', current_date - 100, current_date + 300,
        12, 3, 420.00, 480.00, l_fridge, v_incepta, now() - interval '40 days');
    elsif p.sku = 'RX-DICLO-GEL' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, received_at)
      values (t, p.id, 'VG2403', current_date - 150, current_date + 420,
        18, 12, 115.00, 145.00, l_rackA, now() - interval '50 days');
    elsif p.sku = 'RX-VITC' then
      -- Dead stock: in stock, never sold
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, received_at)
      values (t, p.id, 'CV2310', current_date - 400, current_date + 330,
        40, 40, 22.00, 30.00, l_rackA, now() - interval '200 days');
    end if;
  end loop;

  -- ---- An open MR/SR order awaiting delivery ---------------------------
  insert into public.vendor_orders (
    tenant_id, vendor_id, order_no, rep_name, ordered_at, expected_at, status, note
  ) values (
    t, v_square, 'SQ-ORD-88412', 'Md. Shafiq', current_date - 3, current_date + 2,
    'open', 'Order taken by MR on his Saturday visit'
  ) returning id into v_order;

  insert into public.vendor_order_items (
    tenant_id, order_id, product_id, product_name_raw, pack_size, qty_ordered, unit_cost
  )
  select t, v_order, pr.id, pr.name, pr.pack_size, 50, pr.default_cost_price
  from public.products pr where pr.tenant_id = t and pr.sku in ('RX-AZI-500', 'RX-CET-10');

  -- ---- Customers with Baki Khata --------------------------------------
  insert into public.customers (
    tenant_id, name, name_bn, phone, address, allow_credit, credit_limit, notes
  ) values
    (t, 'Karim Uddin', 'করিম উদ্দিন', '+8801911111101', 'House 12, Road 3, Dhanmondi',
     true, 5000, 'Diabetic patient, monthly Metformin refill'),
    (t, 'Sultana Begum', 'সুলতানা বেগম', '+8801911111102', 'Flat B2, Green Road',
     true, 3000, 'Regular customer'),
    (t, 'Jamal Hossain', 'জামাল হোসেন', '+8801911111103', 'Kalabagan',
     true, 2000, null),
    (t, 'Rina Akter', 'রিনা আক্তার', '+8801911111104', 'Shukrabad',
     true, 0, 'Pays cash mostly');

  select id into cust_karim from public.customers where tenant_id = t and name = 'Karim Uddin';
  select id into cust_sultana from public.customers where tenant_id = t and name = 'Sultana Begum';
  select id into cust_jamal from public.customers where tenant_id = t and name = 'Jamal Hossain';

  -- ---- Sales: cash guest sale, credit sales, a partial payment --------
  -- 1. Guest walk-in cash sale
  insert into public.sales (
    tenant_id, customer_id, sale_type, channel, paid_amount,
    payment_method, sold_by, sold_at, note
  ) values (t, null, 'cash', 'pos', 0, 'cash', u, now() - interval '2 days',
            'Guest walk-in')
  returning id into s_id;

  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 2, pr.default_sell_price
  from public.products pr where pr.tenant_id = t and pr.sku = 'RX-PARA-500';

  update public.sales s set paid_amount = s.total where s.id = s_id;

  -- 2. Credit (Baki) sale to Karim — auto-posts into the Baki Khata
  insert into public.sales (
    tenant_id, customer_id, customer_name_snapshot, customer_phone_snapshot,
    sale_type, channel, paid_amount, payment_method, sold_by, sold_at, note
  ) values (t, cust_karim, 'Karim Uddin', '+8801911111101', 'credit', 'pos',
            200, 'credit', u, now() - interval '25 days', 'Monthly refill on Baki')
  returning id into s_id;

  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 10, pr.default_sell_price
  from public.products pr where pr.tenant_id = t and pr.sku = 'RX-MET-500';

  -- 3. Older credit sale to Sultana (lands in the 31-60 day ageing bucket)
  insert into public.sales (
    tenant_id, customer_id, customer_name_snapshot, sale_type, channel,
    paid_amount, payment_method, sold_by, sold_at
  ) values (t, cust_sultana, 'Sultana Begum', 'credit', 'pos', 0, 'credit', u,
            now() - interval '45 days')
  returning id into s_id;

  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 3, pr.default_sell_price
  from public.products pr where pr.tenant_id = t and pr.sku = 'RX-ESO-20';

  -- 4. Very old credit sale to Jamal (90+ bucket, triggers overdue alert)
  insert into public.sales (
    tenant_id, customer_id, customer_name_snapshot, sale_type, channel,
    paid_amount, payment_method, sold_by, sold_at
  ) values (t, cust_jamal, 'Jamal Hossain', 'credit', 'pos', 0, 'credit', u,
            now() - interval '110 days')
  returning id into s_id;

  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 2, pr.default_sell_price
  from public.products pr where pr.tenant_id = t and pr.sku = 'RX-AZI-500';

  -- 5. A partial Baki collection (Joma) from Karim
  insert into public.baki_transactions (
    tenant_id, customer_id, txn_type, amount, payment_method,
    reference, note, occurred_at, created_by
  ) values (t, cust_karim, 'payment', -150, 'bkash', 'TRX8891A',
            'Partial payment via bKash', now() - interval '10 days', u);

  -- ---- A posted purchase invoice (OCR-sourced) -------------------------
  insert into public.purchase_invoices (
    tenant_id, vendor_id, invoice_no, invoice_date, subtotal, total,
    paid_amount, source, status, note, created_by
  ) values (t, v_beximco, 'BX-INV-77231', current_date - 60, 960, 960, 960,
            'ocr', 'posted', 'Scanned from printed invoice', u)
  returning id into v_inv;

  insert into public.purchase_invoice_items (
    tenant_id, invoice_id, product_id, raw_name, pack_size, qty,
    unit_cost, sell_price, line_total, batch_no, mfg_date, exp_date, location_id
  )
  select t, v_inv, pr.id, 'NAPA 500MG TAB', '10x10', 120, 8.00, 12.00, 960,
         'NP2401', current_date - 200, current_date + 400, l_rackA
  from public.products pr where pr.tenant_id = t and pr.sku = 'RX-PARA-500';

  perform public.refresh_alerts(t);
end$$;

-- =============================================================================
-- DEMO DATA :: GROCERY
-- =============================================================================
do $$
declare
  t uuid := '00000000-0000-4000-b000-000000000002';
  u uuid := '00000000-0000-4000-a000-000000000003';
  l_godown uuid; l_shop uuid; l_shelf1 uuid; l_shelf2 uuid; l_cold uuid;
  c_staple uuid; c_oil uuid; c_snack uuid; c_dairy uuid; c_home uuid;
  v_dist uuid; v_local uuid;
  p record;
  cust1 uuid; cust2 uuid; cust3 uuid; cust4 uuid;
  s_id uuid;
begin
  if exists (select 1 from public.products where tenant_id = t) then
    return;
  end if;

  insert into public.locations (tenant_id, kind, name, name_bn, code)
  values (t, 'warehouse', 'Back Godown', 'পিছনের গুদাম', 'GD') returning id into l_godown;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_godown, 'store', 'Shop Floor', 'দোকান', 'SF') returning id into l_shop;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_shop, 'rack', 'Shelf 1 (Staples)', 'শেলফ ১ (চাল-ডাল)', 'S1')
  returning id into l_shelf1;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_shop, 'rack', 'Shelf 2 (Snacks)', 'শেলফ ২ (স্ন্যাকস)', 'S2')
  returning id into l_shelf2;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_shop, 'rack', 'Cold Box', 'কোল্ড বক্স', 'CB') returning id into l_cold;

  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Rice & Lentils', 'চাল ও ডাল', 1) returning id into c_staple;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Oil & Spices', 'তেল ও মসলা', 2) returning id into c_oil;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Snacks & Drinks', 'স্ন্যাকস ও পানীয়', 3) returning id into c_snack;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Dairy & Eggs', 'দুধ ও ডিম', 4) returning id into c_dairy;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Household', 'গৃহস্থালি', 5) returning id into c_home;

  insert into public.vendors (
    tenant_id, company_name, rep_name, rep_phone, rep_designation, phone, visit_schedule
  ) values (t, 'City Distribution Co.', 'Babul Mia', '+8801822000001', 'SR',
            '+880255100001', '{"days":["sun","thu"],"time":"09:00"}'::jsonb)
  returning id into v_dist;

  insert into public.vendors (tenant_id, company_name, rep_name, rep_phone, phone)
  values (t, 'Mirpur Wholesale Bazar', 'Nurul Islam', '+8801822000002', '+880255100002')
  returning id into v_local;

  insert into public.products (
    tenant_id, sku, barcode, name, name_bn, brand, category_id, unit_code,
    pack_size, default_cost_price, default_sell_price, reorder_level, reorder_qty,
    default_location_id, is_batch_tracked, is_expiry_tracked
  ) values
    (t, 'GR-RICE-MINI', '8941200200014', 'Miniket Rice', 'মিনিকেট চাল', 'Local',
     c_staple, 'kg', '50 kg sack', 68.00, 78.00, 50, 200, l_shelf1, true, false),
    (t, 'GR-RICE-NAZIR', '8941200200021', 'Nazirshail Rice', 'নাজিরশাইল চাল', 'Local',
     c_staple, 'kg', '25 kg sack', 72.00, 84.00, 40, 150, l_shelf1, true, false),
    (t, 'GR-LENTIL-MUSUR', '8941200200038', 'Musur Dal (Fine)', 'মসুর ডাল', 'Local',
     c_staple, 'kg', 'loose', 112.00, 130.00, 15, 50, l_shelf1, true, false),
    (t, 'GR-OIL-RUPCHANDA', '8941200200045', 'Rupchanda Soybean Oil 5L',
     'রূপচাঁদা সয়াবিন তেল ৫ লি.', 'Rupchanda', c_oil, 'bottle', '5 litre',
     780.00, 850.00, 6, 24, l_shelf1, true, true),
    (t, 'GR-SALT-ACI', '8941200200052', 'ACI Pure Salt 1kg', 'এসিআই লবণ ১ কেজি', 'ACI',
     c_oil, 'packet', '1 kg', 32.00, 40.00, 20, 80, l_shelf1, true, true),
    (t, 'GR-SUGAR', '8941200200069', 'Fresh Sugar 1kg', 'ফ্রেশ চিনি ১ কেজি', 'Fresh',
     c_oil, 'packet', '1 kg', 118.00, 130.00, 15, 60, l_shelf1, true, true),
    (t, 'GR-BISCUIT-OLYM', '8941200200076', 'Olympic Energy Plus Biscuit',
     'অলিম্পিক এনার্জি প্লাস', 'Olympic', c_snack, 'packet', '100 gm',
     22.00, 30.00, 24, 96, l_shelf2, true, true),
    (t, 'GR-COLA', '8941200200083', 'Coca-Cola 1.25L', 'কোকা-কোলা ১.২৫ লি.', 'Coca-Cola',
     c_snack, 'bottle', '1.25 litre', 72.00, 85.00, 12, 48, l_cold, true, true),
    (t, 'GR-MILK-PRAN', '8941200200090', 'Pran UHT Milk 1L', 'প্রাণ দুধ ১ লি.', 'Pran',
     c_dairy, 'packet', '1 litre', 92.00, 105.00, 10, 36, l_cold, true, true),
    (t, 'GR-EGG', '8941200200106', 'Farm Eggs', 'ফার্মের ডিম', 'Local',
     c_dairy, 'dozen', '12 pcs', 132.00, 150.00, 5, 20, l_cold, true, true),
    (t, 'GR-SOAP-LUX', '8941200200113', 'Lux Soap 100gm', 'লাক্স সাবান', 'Lux',
     c_home, 'pcs', '100 gm', 48.00, 60.00, 20, 72, l_shelf2, false, false),
    (t, 'GR-DETER-SURF', '8941200200120', 'Surf Excel 500gm', 'সার্ফ এক্সেল ৫০০ গ্রাম',
     'Surf Excel', c_home, 'packet', '500 gm', 118.00, 140.00, 10, 40, l_shelf2, false, false);

  for p in select id, sku, default_cost_price, default_sell_price, default_location_id
           from public.products where tenant_id = t loop
    if p.sku = 'GR-RICE-MINI' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, qty_received,
        qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'RICE-B1', 500, 310, 68.00, 78.00, p.default_location_id, v_local,
              now() - interval '12 days');
    elsif p.sku = 'GR-RICE-NAZIR' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, qty_received,
        qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'RICE-B2', 250, 28, 72.00, 84.00, p.default_location_id, v_local,
              now() - interval '20 days');
    elsif p.sku = 'GR-LENTIL-MUSUR' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, qty_received,
        qty_available, cost_price, sell_price, location_id, received_at)
      values (t, p.id, 'DAL-B1', 80, 42, 112.00, 130.00, p.default_location_id,
              now() - interval '8 days');
    elsif p.sku = 'GR-OIL-RUPCHANDA' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'OIL2405', current_date - 120, current_date + 240,
              24, 9, 780.00, 850.00, p.default_location_id, v_dist, now() - interval '30 days');
    elsif p.sku = 'GR-SALT-ACI' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'SALT2404', current_date - 90, current_date + 450,
              100, 64, 32.00, 40.00, p.default_location_id, v_dist, now() - interval '25 days');
    elsif p.sku = 'GR-SUGAR' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'SUG2403', current_date - 150, current_date + 200,
              60, 11, 118.00, 130.00, p.default_location_id, v_dist, now() - interval '40 days');
    elsif p.sku = 'GR-BISCUIT-OLYM' then
      -- 30-day short-dated snack (amber/red alert)
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values
        (t, p.id, 'BIS2409', current_date - 160, current_date + 25,
         96, 38, 22.00, 30.00, p.default_location_id, v_dist, now() - interval '50 days'),
        (t, p.id, 'BIS2411', current_date - 30, current_date + 180,
         96, 90, 22.00, 30.00, p.default_location_id, v_dist, now() - interval '10 days');
    elsif p.sku = 'GR-COLA' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'COLA2410', current_date - 60, current_date + 120,
              48, 31, 72.00, 85.00, p.default_location_id, v_dist, now() - interval '18 days');
    elsif p.sku = 'GR-MILK-PRAN' then
      -- Expiring within a week
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'MILK2411', current_date - 20, current_date + 6,
              36, 14, 92.00, 105.00, p.default_location_id, v_dist, now() - interval '5 days');
    elsif p.sku = 'GR-EGG' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
        qty_received, qty_available, cost_price, sell_price, location_id, received_at)
      values (t, p.id, 'EGG-W47', current_date - 3, current_date + 18,
              20, 4, 132.00, 150.00, p.default_location_id, now() - interval '3 days');
    elsif p.sku = 'GR-SOAP-LUX' then
      insert into public.stock_batches (tenant_id, product_id, batch_no, qty_received,
        qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'LUX-1', 72, 55, 48.00, 60.00, p.default_location_id, v_dist,
              now() - interval '22 days');
    elsif p.sku = 'GR-DETER-SURF' then
      -- Dead stock
      insert into public.stock_batches (tenant_id, product_id, batch_no, qty_received,
        qty_available, cost_price, sell_price, location_id, vendor_id, received_at)
      values (t, p.id, 'SURF-1', 40, 40, 118.00, 140.00, p.default_location_id, v_dist,
              now() - interval '160 days');
    end if;
  end loop;

  -- ---- Customers + a busy Baki Khata ----------------------------------
  insert into public.customers (tenant_id, name, name_bn, phone, address, credit_limit, notes)
  values
    (t, 'Abdul Mannan', 'আব্দুল মান্নান', '+8801922222201', 'House 7, Block C, Mirpur',
     8000, 'Buys monthly groceries on Baki, settles after salary'),
    (t, 'Shirina Khatun', 'শিরিনা খাতুন', '+8801922222202', 'Mirpur 11', 4000, null),
    (t, 'Tuhin Rahman', 'তুহিন রহমান', '+8801922222203', 'Pallabi', 3000,
     'Runs a tea stall nearby'),
    (t, 'Monira Begum', 'মনিরা বেগম', '+8801922222204', 'Mirpur 10', 2000, null);

  select id into cust1 from public.customers where tenant_id = t and name = 'Abdul Mannan';
  select id into cust2 from public.customers where tenant_id = t and name = 'Shirina Khatun';
  select id into cust3 from public.customers where tenant_id = t and name = 'Tuhin Rahman';
  select id into cust4 from public.customers where tenant_id = t and name = 'Monira Begum';

  -- Guest cash sale today
  insert into public.sales (tenant_id, customer_id, sale_type, channel, paid_amount,
    payment_method, sold_by, sold_at)
  values (t, null, 'cash', 'pos', 0, 'cash', u, now() - interval '3 hours')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 5, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-RICE-MINI';
  update public.sales s set paid_amount = s.total where s.id = s_id;

  -- Another guest cash sale
  insert into public.sales (tenant_id, customer_id, sale_type, channel, paid_amount,
    payment_method, sold_by, sold_at)
  values (t, null, 'cash', 'pos', 0, 'bkash', u, now() - interval '1 day')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 2, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-BISCUIT-OLYM';
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 1, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-COLA';
  update public.sales s set paid_amount = s.total where s.id = s_id;

  -- Big monthly Baki sale to Abdul Mannan
  insert into public.sales (tenant_id, customer_id, customer_name_snapshot,
    customer_phone_snapshot, sale_type, channel, paid_amount, payment_method, sold_by, sold_at)
  values (t, cust1, 'Abdul Mannan', '+8801922222201', 'credit', 'pos', 500, 'credit', u,
          now() - interval '18 days')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 25, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-RICE-MINI';
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 3, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-LENTIL-MUSUR';
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 1, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-OIL-RUPCHANDA';

  -- Mid-age Baki sale (31-60 bucket)
  insert into public.sales (tenant_id, customer_id, customer_name_snapshot, sale_type,
    channel, paid_amount, payment_method, sold_by, sold_at)
  values (t, cust2, 'Shirina Khatun', 'credit', 'pos', 0, 'credit', u, now() - interval '40 days')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 4, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-SUGAR';

  -- Old Baki sale (90+ bucket)
  insert into public.sales (tenant_id, customer_id, customer_name_snapshot, sale_type,
    channel, paid_amount, payment_method, sold_by, sold_at)
  values (t, cust3, 'Tuhin Rahman', 'credit', 'pos', 0, 'credit', u, now() - interval '100 days')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  select t, s_id, pr.id, 10, pr.default_sell_price from public.products pr
  where pr.tenant_id = t and pr.sku = 'GR-MILK-PRAN';

  -- Opening balance carried over from the paper khata
  insert into public.baki_transactions (tenant_id, customer_id, txn_type, amount,
    note, occurred_at, created_by)
  values (t, cust4, 'opening', 650, 'Carried over from the paper Baki khata',
          now() - interval '60 days', u);

  -- Payments / Joma
  insert into public.baki_transactions (tenant_id, customer_id, txn_type, amount,
    payment_method, reference, note, occurred_at, created_by)
  values
    (t, cust1, 'payment', -1200, 'cash', null, 'Partial Joma in cash',
     now() - interval '6 days', u),
    (t, cust4, 'payment', -200, 'nagad', 'NGD7781', 'Joma via Nagad',
     now() - interval '15 days', u);

  perform public.refresh_alerts(t);
end$$;

-- =============================================================================
-- DEMO DATA :: RESTAURANT
-- =============================================================================
do $$
declare
  t uuid := '00000000-0000-4000-b000-000000000003';
  u uuid := '00000000-0000-4000-a000-000000000004';
  l_store uuid; l_kitchen uuid; l_dry uuid; l_fridge uuid;
  c_raw uuid; c_rice uuid; c_curry uuid; c_drink uuid;
  v_supplier uuid;
  id_rice uuid; id_chicken uuid; id_beef uuid; id_oil uuid; id_onion uuid;
  id_spice uuid; id_egg uuid; id_tea uuid; id_milk uuid; id_sugar uuid;
  id_fish uuid; id_lentil uuid;
  m_biryani uuid; m_chicken_curry uuid; m_beef_curry uuid; m_rice uuid;
  m_dal uuid; m_tea uuid; m_omelette uuid; m_fish uuid;
  r_id uuid;
  tbl1 uuid; tbl2 uuid; tbl3 uuid;
  o_id uuid;
  s_id uuid;
  cust1 uuid;
begin
  if exists (select 1 from public.products where tenant_id = t) then
    return;
  end if;

  insert into public.locations (tenant_id, kind, name, name_bn, code)
  values (t, 'warehouse', 'Store Room', 'স্টোর রুম', 'SR') returning id into l_store;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_store, 'store', 'Kitchen', 'রান্নাঘর', 'KT') returning id into l_kitchen;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_kitchen, 'rack', 'Dry Shelf', 'ড্রাই শেলফ', 'DS') returning id into l_dry;
  insert into public.locations (tenant_id, parent_id, kind, name, name_bn, code)
  values (t, l_kitchen, 'rack', 'Freezer', 'ফ্রিজার', 'FZ') returning id into l_fridge;

  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Raw Material', 'কাঁচামাল', 1) returning id into c_raw;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Rice & Biryani', 'ভাত ও বিরিয়ানি', 2) returning id into c_rice;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Curry', 'তরকারি', 3) returning id into c_curry;
  insert into public.categories (tenant_id, name, name_bn, sort_order)
  values (t, 'Drinks', 'পানীয়', 4) returning id into c_drink;

  insert into public.vendors (tenant_id, company_name, rep_name, rep_phone, phone, visit_schedule)
  values (t, 'Uttara Kacha Bazar Supply', 'Jashim Uddin', '+8801833000001', '+880255200001',
          '{"days":["daily"],"time":"07:00"}'::jsonb)
  returning id into v_supplier;

  -- ---- RAW MATERIALS --------------------------------------------------
  insert into public.products (tenant_id, sku, name, name_bn, category_id, product_kind,
    unit_code, default_cost_price, default_sell_price, reorder_level, reorder_qty,
    default_location_id, is_batch_tracked, is_expiry_tracked)
  values
    (t, 'RM-RICE', 'Chinigura Rice', 'চিনিগুঁড়া চাল', c_raw, 'raw_material', 'kg',
     95.00, 0, 10, 50, l_dry, true, false),
    (t, 'RM-CHICKEN', 'Broiler Chicken', 'ব্রয়লার মুরগি', c_raw, 'raw_material', 'kg',
     185.00, 0, 5, 25, l_fridge, true, true),
    (t, 'RM-BEEF', 'Beef', 'গরুর মাংস', c_raw, 'raw_material', 'kg',
     780.00, 0, 3, 15, l_fridge, true, true),
    (t, 'RM-OIL', 'Soybean Oil', 'সয়াবিন তেল', c_raw, 'raw_material', 'liter',
     165.00, 0, 5, 20, l_dry, true, true),
    (t, 'RM-ONION', 'Onion', 'পেঁয়াজ', c_raw, 'raw_material', 'kg',
     70.00, 0, 8, 40, l_dry, true, false),
    (t, 'RM-SPICE', 'Mixed Spice Blend', 'মিশ্র মসলা', c_raw, 'raw_material', 'kg',
     420.00, 0, 2, 8, l_dry, true, true),
    (t, 'RM-EGG', 'Eggs', 'ডিম', c_raw, 'raw_material', 'pcs',
     12.00, 0, 24, 120, l_fridge, true, true),
    (t, 'RM-TEA', 'Tea Leaves', 'চা পাতা', c_raw, 'raw_material', 'kg',
     480.00, 0, 1, 5, l_dry, true, true),
    (t, 'RM-MILK', 'Liquid Milk', 'তরল দুধ', c_raw, 'raw_material', 'liter',
     90.00, 0, 5, 20, l_fridge, true, true),
    (t, 'RM-SUGAR', 'Sugar', 'চিনি', c_raw, 'raw_material', 'kg',
     120.00, 0, 3, 15, l_dry, true, true),
    (t, 'RM-FISH', 'Rui Fish', 'রুই মাছ', c_raw, 'raw_material', 'kg',
     340.00, 0, 3, 10, l_fridge, true, true),
    (t, 'RM-LENTIL', 'Musur Dal', 'মসুর ডাল', c_raw, 'raw_material', 'kg',
     125.00, 0, 4, 20, l_dry, true, false);

  select id into id_rice from public.products where tenant_id = t and sku = 'RM-RICE';
  select id into id_chicken from public.products where tenant_id = t and sku = 'RM-CHICKEN';
  select id into id_beef from public.products where tenant_id = t and sku = 'RM-BEEF';
  select id into id_oil from public.products where tenant_id = t and sku = 'RM-OIL';
  select id into id_onion from public.products where tenant_id = t and sku = 'RM-ONION';
  select id into id_spice from public.products where tenant_id = t and sku = 'RM-SPICE';
  select id into id_egg from public.products where tenant_id = t and sku = 'RM-EGG';
  select id into id_tea from public.products where tenant_id = t and sku = 'RM-TEA';
  select id into id_milk from public.products where tenant_id = t and sku = 'RM-MILK';
  select id into id_sugar from public.products where tenant_id = t and sku = 'RM-SUGAR';
  select id into id_fish from public.products where tenant_id = t and sku = 'RM-FISH';
  select id into id_lentil from public.products where tenant_id = t and sku = 'RM-LENTIL';

  -- Raw material stock. BEEF is deliberately left at ZERO so the Beef Curry
  -- dish is auto-disabled in the ordering UI.
  insert into public.stock_batches (tenant_id, product_id, batch_no, mfg_date, exp_date,
    qty_received, qty_available, cost_price, location_id, vendor_id, received_at)
  values
    (t, id_rice, 'RICE-D1', null, null, 50, 34, 95.00, l_dry, v_supplier, now() - interval '6 days'),
    (t, id_chicken, 'CHK-D1', current_date - 1, current_date + 4, 25, 12.5, 185.00, l_fridge, v_supplier, now() - interval '1 day'),
    (t, id_oil, 'OIL-D1', current_date - 30, current_date + 300, 20, 11, 165.00, l_dry, v_supplier, now() - interval '10 days'),
    (t, id_onion, 'ONI-D1', null, null, 40, 22, 70.00, l_dry, v_supplier, now() - interval '4 days'),
    (t, id_spice, 'SPC-D1', current_date - 60, current_date + 240, 8, 5.2, 420.00, l_dry, v_supplier, now() - interval '20 days'),
    (t, id_egg, 'EGG-D1', current_date - 2, current_date + 20, 120, 68, 12.00, l_fridge, v_supplier, now() - interval '2 days'),
    (t, id_tea, 'TEA-D1', current_date - 45, current_date + 320, 5, 3.4, 480.00, l_dry, v_supplier, now() - interval '15 days'),
    (t, id_milk, 'MLK-D1', current_date - 1, current_date + 3, 20, 8, 90.00, l_fridge, v_supplier, now() - interval '1 day'),
    (t, id_sugar, 'SGR-D1', current_date - 20, current_date + 400, 15, 9, 120.00, l_dry, v_supplier, now() - interval '8 days'),
    (t, id_fish, 'FSH-D1', current_date, current_date + 3, 10, 6, 340.00, l_fridge, v_supplier, now()),
    (t, id_lentil, 'LNT-D1', null, null, 20, 13, 125.00, l_dry, v_supplier, now() - interval '12 days');
  -- NOTE: no batch for id_beef -> Beef Curry becomes unorderable.

  -- ---- MENU ITEMS -----------------------------------------------------
  insert into public.products (tenant_id, sku, name, name_bn, category_id, product_kind,
    unit_code, default_cost_price, default_sell_price, is_menu_item, menu_available)
  values
    (t, 'MN-BIRYANI', 'Chicken Biryani', 'চিকেন বিরিয়ানি', c_rice, 'menu_item',
     'plate', 118.00, 220.00, true, true),
    (t, 'MN-CHKCURRY', 'Chicken Curry', 'মুরগির তরকারি', c_curry, 'menu_item',
     'bowl', 95.00, 180.00, true, true),
    (t, 'MN-BEEFCURRY', 'Beef Curry', 'গরুর মাংসের তরকারি', c_curry, 'menu_item',
     'bowl', 210.00, 350.00, true, true),
    (t, 'MN-RICE', 'Plain Rice', 'সাদা ভাত', c_rice, 'menu_item',
     'plate', 14.00, 40.00, true, true),
    (t, 'MN-DAL', 'Dal Bhuna', 'ডাল ভুনা', c_curry, 'menu_item',
     'bowl', 22.00, 60.00, true, true),
    (t, 'MN-TEA', 'Milk Tea', 'দুধ চা', c_drink, 'menu_item',
     'cup', 9.00, 25.00, true, true),
    (t, 'MN-OMELETTE', 'Egg Omelette', 'ডিমের অমলেট', c_curry, 'menu_item',
     'pcs', 28.00, 60.00, true, true),
    (t, 'MN-FISH', 'Rui Fish Curry', 'রুই মাছের তরকারি', c_curry, 'menu_item',
     'bowl', 105.00, 200.00, true, true);

  select id into m_biryani from public.products where tenant_id = t and sku = 'MN-BIRYANI';
  select id into m_chicken_curry from public.products where tenant_id = t and sku = 'MN-CHKCURRY';
  select id into m_beef_curry from public.products where tenant_id = t and sku = 'MN-BEEFCURRY';
  select id into m_rice from public.products where tenant_id = t and sku = 'MN-RICE';
  select id into m_dal from public.products where tenant_id = t and sku = 'MN-DAL';
  select id into m_tea from public.products where tenant_id = t and sku = 'MN-TEA';
  select id into m_omelette from public.products where tenant_id = t and sku = 'MN-OMELETTE';
  select id into m_fish from public.products where tenant_id = t and sku = 'MN-FISH';

  -- ---- RECIPES: menu-to-inventory mapping -----------------------------
  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty, prep_minutes)
  values (t, m_biryani, 'Chicken Biryani (1 plate)', 1, 35) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_rice, 0.25, 'kg'),
    (t, r_id, id_chicken, 0.2, 'kg'),
    (t, r_id, id_oil, 0.04, 'liter'),
    (t, r_id, id_onion, 0.06, 'kg'),
    (t, r_id, id_spice, 0.015, 'kg');

  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty, prep_minutes)
  values (t, m_chicken_curry, 'Chicken Curry (1 bowl)', 1, 25) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_chicken, 0.25, 'kg'),
    (t, r_id, id_oil, 0.03, 'liter'),
    (t, r_id, id_onion, 0.05, 'kg'),
    (t, r_id, id_spice, 0.012, 'kg');

  -- Beef Curry: beef stock is zero, so max_servings = 0 -> dish disabled
  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty, prep_minutes)
  values (t, m_beef_curry, 'Beef Curry (1 bowl)', 1, 45) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_beef, 0.25, 'kg'),
    (t, r_id, id_oil, 0.035, 'liter'),
    (t, r_id, id_onion, 0.06, 'kg'),
    (t, r_id, id_spice, 0.018, 'kg');

  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty)
  values (t, m_rice, 'Plain Rice (1 plate)', 1) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values (t, r_id, id_rice, 0.15, 'kg');

  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty)
  values (t, m_dal, 'Dal Bhuna (1 bowl)', 1) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_lentil, 0.12, 'kg'),
    (t, r_id, id_oil, 0.015, 'liter'),
    (t, r_id, id_onion, 0.03, 'kg');

  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty)
  values (t, m_tea, 'Milk Tea (1 cup)', 1) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_tea, 0.005, 'kg'),
    (t, r_id, id_milk, 0.08, 'liter'),
    (t, r_id, id_sugar, 0.012, 'kg');

  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty)
  values (t, m_omelette, 'Egg Omelette (1 pc)', 1) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_egg, 2, 'pcs'),
    (t, r_id, id_oil, 0.01, 'liter'),
    (t, r_id, id_onion, 0.02, 'kg');

  insert into public.recipes (tenant_id, menu_product_id, name, yield_qty)
  values (t, m_fish, 'Rui Fish Curry (1 bowl)', 1) returning id into r_id;
  insert into public.recipe_ingredients (tenant_id, recipe_id, ingredient_product_id, qty, unit_code)
  values
    (t, r_id, id_fish, 0.2, 'kg'),
    (t, r_id, id_oil, 0.03, 'liter'),
    (t, r_id, id_onion, 0.04, 'kg'),
    (t, r_id, id_spice, 0.01, 'kg');

  -- ---- TABLES ---------------------------------------------------------
  insert into public.restaurant_tables (tenant_id, name, seats, status, sort_order)
  values (t, 'T1', 4, 'occupied', 1) returning id into tbl1;
  insert into public.restaurant_tables (tenant_id, name, seats, status, sort_order)
  values (t, 'T2', 2, 'free', 2) returning id into tbl2;
  insert into public.restaurant_tables (tenant_id, name, seats, status, sort_order)
  values (t, 'T3', 6, 'free', 3) returning id into tbl3;
  insert into public.restaurant_tables (tenant_id, name, seats, status, sort_order)
  values (t, 'T4', 4, 'reserved', 4);
  insert into public.restaurant_tables (tenant_id, name, seats, status, sort_order)
  values (t, 'Takeaway', 0, 'free', 9);

  -- ---- A live open KOT order on T1 ------------------------------------
  insert into public.restaurant_orders (tenant_id, table_id, order_type, status,
    guests, note, created_by, opened_at, kitchen_at)
  values (t, tbl1, 'dine_in', 'preparing', 3, 'Less spicy', u,
          now() - interval '18 minutes', now() - interval '15 minutes')
  returning id into o_id;

  insert into public.restaurant_order_items (tenant_id, order_id, product_id, qty,
    unit_price, status)
  values
    (t, o_id, m_biryani, 2, 220.00, 'preparing'),
    (t, o_id, m_tea, 3, 25.00, 'ready');

  -- ---- A completed, billed order for sales history --------------------
  insert into public.customers (tenant_id, name, name_bn, phone, credit_limit)
  values (t, 'Sohel Rana', 'সোহেল রানা', '+8801933333301', 2000)
  returning id into cust1;

  insert into public.sales (tenant_id, customer_id, customer_name_snapshot, sale_type,
    channel, paid_amount, payment_method, sold_by, sold_at)
  values (t, null, 'Walk-in', 'cash', 'restaurant', 0, 'cash', u, now() - interval '5 hours')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  values (t, s_id, m_biryani, 1, 220.00), (t, s_id, m_tea, 2, 25.00);
  update public.sales s set paid_amount = s.total where s.id = s_id;

  -- A staff Baki (credit) tab
  insert into public.sales (tenant_id, customer_id, customer_name_snapshot, sale_type,
    channel, paid_amount, payment_method, sold_by, sold_at)
  values (t, cust1, 'Sohel Rana', 'credit', 'restaurant', 100, 'credit', u,
          now() - interval '12 days')
  returning id into s_id;
  insert into public.sale_items (tenant_id, sale_id, product_id, qty, unit_price)
  values (t, s_id, m_chicken_curry, 2, 180.00), (t, s_id, m_rice, 3, 40.00);

  perform public.refresh_alerts(t);
end$$;

-- =============================================================================
-- OPENING STOCK MOVEMENTS
-- -----------------------------------------------------------------------------
-- Seeded batches were inserted directly rather than through
-- post_purchase_invoice(), so the movement ledger would otherwise contain only
-- the outbound sales. Backfill one `opening` row per batch so that the ledger
-- reconciles exactly:  sum(qty_delta) == stock_batches.qty_available
--
-- The opening quantity is deliberately NOT qty_received. Seeded batches are
-- part-depleted on purpose, to look like a shop that has been trading for a
-- while, and the demo sales recorded in-system have already moved stock out.
-- So "opening" means what was on the shelf when the system started: current
-- availability plus everything the system has since moved.
-- =============================================================================
insert into public.stock_movements (
  tenant_id, product_id, batch_id, movement_type, qty_delta,
  unit_cost, location_id, ref_table, ref_id, note
)
select
  b.tenant_id, b.product_id, b.id, 'opening',
  b.qty_available - coalesce(mv.moved, 0),
  b.cost_price, b.location_id, 'stock_batches', b.id, 'Opening stock (demo seed)'
from public.stock_batches b
join public.tenants t on t.id = b.tenant_id and t.is_demo
left join (
  select m.batch_id, sum(m.qty_delta) as moved
  from public.stock_movements m
  where m.movement_type <> 'opening'
  group by m.batch_id
) mv on mv.batch_id = b.id
where not exists (
  select 1 from public.stock_movements m2
  where m2.batch_id = b.id and m2.movement_type = 'opening'
);

-- =============================================================================
-- A DRAFT OCR INVOICE awaiting gap-filling review
-- -----------------------------------------------------------------------------
-- Gives the Stock-In review grid real content on first run: two lines parsed
-- cleanly, two with fields the scanner could not read (highlighted amber), and
-- one line not yet matched to a catalogue product.
-- =============================================================================
do $$
declare
  t        uuid := '00000000-0000-4000-b000-000000000001';
  u        uuid := '00000000-0000-4000-a000-000000000002';
  v_vendor uuid;
  v_doc    uuid;
  v_inv    uuid;
  v_rack   uuid;
  p_sergel uuid;
  p_comet  uuid;
begin
  if exists (
    select 1 from public.purchase_invoices
    where tenant_id = t and invoice_no = 'SQ-INV-91204'
  ) then
    return;
  end if;

  select id into v_vendor from public.vendors
   where tenant_id = t and company_name = 'Square Pharmaceuticals Ltd.';
  select id into v_rack from public.locations
   where tenant_id = t and code = 'A';
  select id into p_sergel from public.products where tenant_id = t and sku = 'RX-ESO-20';
  select id into p_comet from public.products where tenant_id = t and sku = 'RX-MET-500';

  insert into public.ocr_documents (
    tenant_id, storage_path, file_name, mime_type, status, provider, model,
    confidence, vendor_order_no_guess, raw_text, parsed, processing_ms, created_by
  ) values (
    t, t::text || '/demo-invoice-sq-91204.jpg', 'demo-invoice-sq-91204.jpg',
    'image/jpeg', 'parsed', 'mock', 'demo-fixture', 0.82, 'SQ-ORD-88412',
    'SQUARE PHARMACEUTICALS LTD.' || chr(10) ||
    'Invoice No: SQ-INV-91204   Date: ' || to_char(current_date, 'DD/MM/YYYY') || chr(10) ||
    'Order Ref: SQ-ORD-88412' || chr(10) ||
    '1. SERGEL 20MG  10x14   Qty 20   B.No SG2501  Exp 06/28   Rate 56.00' || chr(10) ||
    '2. COMET 500MG  10x10   Qty 30   B.No CM2502  Exp 11/28   Rate 40.00' || chr(10) ||
    '3. CEEVIT 250MG 10x10   Qty 15   B.No ----    Exp ??      Rate 22.00' || chr(10) ||
    '4. SQ-DERM OINT 20GM    Qty 10   B.No SD2501  Exp 03/28   Rate 95.00',
    jsonb_build_object(
      'vendor', jsonb_build_object('name', 'Square Pharmaceuticals Ltd.',
                                   'order_no', 'SQ-ORD-88412'),
      'invoice', jsonb_build_object('no', 'SQ-INV-91204',
                                    'date', to_char(current_date, 'YYYY-MM-DD'),
                                    'total', 3800),
      'line_count', 4
    ),
    1840, u
  ) returning id into v_doc;

  insert into public.purchase_invoices (
    tenant_id, vendor_id, vendor_order_id, ocr_document_id, invoice_no, invoice_date,
    subtotal, total, source, status, note, created_by
  ) values (
    t, v_vendor,
    (select id from public.vendor_orders where tenant_id = t and order_no = 'SQ-ORD-88412'),
    v_doc, 'SQ-INV-91204', current_date, 3800, 3800, 'ocr', 'draft',
    'Scanned invoice awaiting gap-filling review', u
  ) returning id into v_inv;

  update public.ocr_documents set matched_order_id = (
    select id from public.vendor_orders where tenant_id = t and order_no = 'SQ-ORD-88412'
  ) where id = v_doc;

  insert into public.purchase_invoice_items (
    tenant_id, invoice_id, product_id, raw_name, pack_size, qty, unit_cost,
    sell_price, line_total, batch_no, exp_date, location_id,
    missing_fields, ocr_confidence
  ) values
    -- Clean lines: everything read, ready to commit
    (t, v_inv, p_sergel, 'SERGEL 20MG', '10x14', 20, 56.00, 70.00, 1120,
     'SG2501', current_date + 560, v_rack, '{}', 0.96),
    (t, v_inv, p_comet, 'COMET 500MG', '10x10', 30, 40.00, 52.00, 1200,
     'CM2502', current_date + 710, v_rack, '{}', 0.94),
    -- Expiry + batch unreadable, and no shelf chosen yet -> amber fields
    (t, v_inv,
     (select id from public.products where tenant_id = t and sku = 'RX-VITC'),
     'CEEVIT 250MG', '10x10', 15, 22.00, null, 330,
     null, null, null, '{batch_no,exp_date,sell_price,location_id}', 0.58),
    -- Not in the catalogue at all -> must be mapped or created first
    (t, v_inv, null, 'SQ-DERM OINT 20GM', '20 gm', 10, 95.00, null, 950,
     'SD2501', current_date + 480, null,
     '{product_id,sell_price,location_id}', 0.71);
end$$;

-- Link the already-posted pharmacy invoice to the batch it produced, so the
-- purchase history and the batch ledger agree.
update public.stock_batches b
   set purchase_invoice_id = pi.id
from public.purchase_invoices pi
where pi.invoice_no = 'BX-INV-77231'
  and b.tenant_id = pi.tenant_id
  and b.batch_no = 'NP2401'
  and b.purchase_invoice_id is null;

-- =============================================================================
-- Keep the seed helper available for re-seeding, but lock it down.
-- =============================================================================
revoke all on function app.seed_user(uuid, text, text, text, text, text) from public;
revoke all on function app.seed_user(uuid, text, text, text, text, text) from anon, authenticated;

-- Final alert pass now that every demo tenant is fully populated.
do $$
declare
  r record;
begin
  for r in select id from public.tenants where is_demo loop
    perform public.refresh_alerts(r.id);
  end loop;
end$$;
