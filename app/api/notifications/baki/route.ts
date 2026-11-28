import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth/session';
import { defaultTemplate, renderTemplate } from '@/lib/notifications/templates';
import type { Locale, NotifyChannel } from '@/lib/types/database';
import { dateLocale, numberLocale } from '@/lib/i18n/locales';

const Body = z.object({
  customerId: z.string().uuid(),
  channels: z.array(z.enum(['sms', 'whatsapp', 'email'])).min(1),
  templateKey: z.string().default('baki_due_reminder'),
  locale: z.enum(['en', 'bn', 'hi', 'ur', 'ar', 'ne']).optional(),
  /** false = render only; true = actually attempt delivery. */
  send: z.boolean().default(false),
});

/**
 * Renders — and, when the paid add-on is active, queues — Baki reminders.
 *
 * The paid gate is enforced in three independent places, so a tampered client
 * cannot send for free:
 *   1. here, by checking the tenant's resolved features;
 *   2. in the RLS policy `baki_reminders_insert`, which only permits a
 *      non-preview status when `tenant_has_feature('baki_notifications')`;
 *   3. at the gateway step, which refuses to dispatch without the feature.
 *
 * Preview always works, for everyone: a shop owner should be able to see
 * exactly what their customers would receive before paying for it.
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
      // Either the caller asked for a preview, or the add-on is not active.
      status = input.send && !featureActive ? 'blocked_unpaid' : 'preview';
      if (status === 'blocked_unpaid') {
        error = 'The Baki notification add-on is not active for this shop';
      }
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
