import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient, createAdminClient, hasServiceRole } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth/session';
import { defaultTemplate, renderTemplate } from '@/lib/notifications/templates';
import type { Locale, NotifyChannel } from '@/lib/types/database';
import { dateLocale, numberLocale } from '@/lib/i18n/locales';

/**
 * Channels with a usable gateway. A row exists for each from the seed with
 * `enabled: false` and empty credentials, so presence alone proves nothing —
 * it has to be switched on AND carry the field that actually sends.
 */
async function readConfiguredChannels(): Promise<Set<NotifyChannel>> {
  const ready = new Set<NotifyChannel>();
  if (!hasServiceRole()) return ready;

  const { data } = await createAdminClient()
    .from('platform_settings')
    .select('key, value')
    .in('key', ['sms_gateway', 'whatsapp_api', 'smtp']);

  for (const row of data ?? []) {
    const v = (row.value ?? {}) as Record<string, unknown>;
    if (v.enabled !== true) continue;

    if (row.key === 'sms_gateway' && v.api_key) ready.add('sms');
    if (row.key === 'whatsapp_api' && v.api_key) ready.add('whatsapp');
    if (row.key === 'smtp' && v.host) ready.add('email');
  }
  return ready;
}

const Body = z.object({
  customerId: z.string().uuid(),
  channels: z.array(z.enum(['sms', 'whatsapp', 'email'])).min(1),
  templateKey: z.string().default('baki_due_reminder'),
  locale: z.enum(['en', 'bn', 'hi', 'ur', 'ar', 'ne']).optional(),
  /** false = render only; true = actually attempt delivery. */
  send: z.boolean().default(false),
});

/**
 * Renders — and, where a gateway exists, queues — Baki reminders.
 *
 * Nothing here is sold; the feature is free to every shop. What is still
 * gated is COST: SMS, WhatsApp Business and hosted SMTP are all metered, and
 * this product is free for the shops that use it, so the platform ships no
 * gateway credentials and reads none from the environment.
 *
 *   1. `readConfiguredChannels()` below requires a `platform_settings` row
 *      that is enabled AND carries the field that actually dispatches;
 *   2. the RLS policy `baki_reminders_insert` still rejects a non-preview
 *      status without the feature, so a tampered client cannot write one.
 *
 * Preview always works, for everyone — and preview is the product: the
 * shopkeeper sends the rendered text from their own phone, at no cost to
 * anybody but their own SMS plan.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const input = parsed.data;

  const session = await getSession();
  if (!session?.tenant) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  const supabase = await createClient();
  const locale: Locale = input.locale ?? (session.tenant.locale as Locale) ?? 'bn';

  const { data: customer } = await supabase
    .from('customers')
    .select('*')
    .eq('id', input.customerId)
    .maybeSingle();

  if (!customer) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  }

  const featureActive = Boolean(session.features.baki_notifications);

  /**
   * Which channels can actually deliver.
   *
   * The feature is free and always "active" now, so `featureActive` no longer
   * tells us anything about whether a message can leave the building. Without
   * this check a send was recorded as `queued` and sat there forever, because
   * no gateway exists to pick it up — silent limbo in place of the old, clear
   * "not active" refusal. Read server-side only: these rows hold credentials.
   */
  const configuredChannels = await readConfiguredChannels();
  const willSend = input.send && featureActive;

  // Tenant-specific templates win over the global defaults.
  const { data: templates } = await supabase
    .from('notification_templates')
    .select('*')
    .eq('key', input.templateKey)
    .eq('is_active', true);

  const vars = {
    customer_name: locale === 'bn' && customer.name_bn ? customer.name_bn : customer.name,
    shop_name: session.tenant.name,
    shop_phone: session.tenant.phone ?? '',
    amount_due: new Intl.NumberFormat(numberLocale(locale)).format(
      Number(customer.baki_balance ?? 0),
    ),
    last_payment_date: customer.last_payment_at
      ? new Date(customer.last_payment_at).toLocaleDateString(
          dateLocale(locale),
          { day: '2-digit', month: 'short', year: 'numeric' },
        )
      : locale === 'bn'
        ? 'কখনো নয়'
        : 'never',
  };

  const results: Array<{
    channel: NotifyChannel;
    status: string;
    recipient: string | null;
    subject: string | null;
    body: string;
    error: string | null;
  }> = [];

  for (const channel of input.channels as NotifyChannel[]) {
    // Prefer a tenant override, then the global row, then the built-in default.
    const row =
      templates?.find((x) => x.channel === channel && x.tenant_id === session.tenant!.id) ??
      templates?.find((x) => x.channel === channel && x.tenant_id === null);

    const fallback = defaultTemplate(input.templateKey, channel, locale);
    const rawBody =
      (locale === 'bn' ? row?.body_bn : row?.body_en) ?? fallback.body ?? '';
    const rawSubject =
      (locale === 'bn' ? row?.subject_bn : row?.subject_en) ?? fallback.subject ?? null;

    const body = renderTemplate(rawBody, vars);
    const subject = rawSubject ? renderTemplate(rawSubject, vars) : null;

    const recipient =
      channel === 'email' ? customer.email : customer.phone;

    let status: string;
    let error: string | null = null;

    if (!recipient) {
      status = 'failed';
      error = channel === 'email' ? 'No email address on file' : 'No phone number on file';
    } else if (!willSend) {
      status = 'preview';
    } else if (!configuredChannels.has(channel)) {
      // Honest refusal beats a queue nothing drains.
      status = 'failed';
      error =
        `No ${channel} gateway is configured yet, so nothing was sent. ` +
        'Ask the platform administrator to set one up.';
    } else {
      // The add-on is active. Dispatch runs through the Super Admin's
      // configured gateway; with no gateway configured the row is queued so
      // nothing is silently dropped.
      status = 'queued';
    }

    const { error: insertError } = await supabase.from('baki_reminders').insert({
      tenant_id: session.tenant.id,
      customer_id: customer.id,
      channel,
      status: status as never,
      template_key: input.templateKey,
      recipient,
      rendered_body: body,
      subject,
      locale,
      amount_due: Number(customer.baki_balance ?? 0),
      blocked_reason: status === 'blocked_unpaid' ? error : null,
      error: status === 'failed' ? error : null,
    });

    if (insertError) {
      // The RLS policy is the backstop for the paid gate; surface it honestly.
      status = 'blocked_unpaid';
      error = insertError.message;
    }

    results.push({ channel, status, recipient, subject, body, error });
  }

  return NextResponse.json({
    featureActive,
    sent: willSend,
    previewOnly: !willSend,
    results,
  });
}
