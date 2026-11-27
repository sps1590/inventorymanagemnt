import type { Locale, NotifyChannel } from '@/lib/types/database';

export interface TemplateVars {
  customer_name: string;
  shop_name: string;
  shop_phone: string;
  amount_due: string;
  last_payment_date: string;
  invoice_no?: string;
  total?: string;
  paid?: string;
  due?: string;
  amount?: string;
}

/**
 * Fallback templates, used when a tenant has not customised one and the global
 * row is unavailable. Kept in step with the seeds in migration 0009.
 */
export const DEFAULT_TEMPLATES: Record<
  string,
  Record<NotifyChannel, { subject?: Record<Locale, string>; body: Record<Locale, string> }>
> = {
  baki_due_reminder: {
    sms: {
      body: {
        en:
          'Dear {{customer_name}}, your outstanding balance at {{shop_name}} is BDT ' +
          '{{amount_due}}. Please settle at your convenience. Thank you.',
        bn:
          'প্রিয় {{customer_name}}, {{shop_name}} এ আপনার বাকি আছে {{amount_due}} টাকা। ' +
          'অনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ।',
      },
    },
    whatsapp: {
      body: {
        en:
          '*{{shop_name}}* — Baki Reminder\n\nDear {{customer_name}},\n' +
          'Outstanding: *BDT {{amount_due}}*\nLast payment: {{last_payment_date}}\n\n' +
          'Please settle at your convenience. Thank you!',
        bn:
          '*{{shop_name}}* — বাকি স্মরণিকা\n\nপ্রিয় {{customer_name}},\n' +
          'বাকি: *{{amount_due}} টাকা*\nসর্বশেষ পরিশোধ: {{last_payment_date}}\n\n' +
          'অনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ!',
      },
    },
    email: {
      subject: {
        en: 'Payment reminder from {{shop_name}}',
        bn: '{{shop_name}} থেকে পরিশোধের স্মরণিকা',
      },
      body: {
        en:
          'Dear {{customer_name}},\n\nThis is a friendly reminder that your outstanding ' +
          'balance at {{shop_name}} is BDT {{amount_due}}.\n\n' +
          'Last payment received: {{last_payment_date}}\n\n' +
          'You can settle the amount at the shop or via mobile banking. Please contact ' +
          'us at {{shop_phone}} with any questions.\n\n' +
          'Thank you for your continued trust.\n{{shop_name}}',
        bn:
          'প্রিয় {{customer_name}},\n\n{{shop_name}} এ আপনার বাকির পরিমাণ ' +
          '{{amount_due}} টাকা।\n\nসর্বশেষ পরিশোধ: {{last_payment_date}}\n\n' +
          'আপনি দোকানে এসে অথবা মোবাইল ব্যাংকিং এর মাধ্যমে পরিশোধ করতে পারেন। ' +
          'কোনো প্রশ্ন থাকলে {{shop_phone}} নম্বরে যোগাযোগ করুন।\n\n' +
          'আপনার আস্থার জন্য ধন্যবাদ।\n{{shop_name}}',
      },
    },
  },
};

/** Replaces {{placeholders}}; an unknown key renders as an empty string. */
export function renderTemplate(template: string, vars: Partial<TemplateVars>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const value = vars[key as keyof TemplateVars];
    return value === undefined || value === null ? '' : String(value);
  });
}

export function defaultTemplate(
  key: string,
  channel: NotifyChannel,
  locale: Locale,
): { subject?: string; body: string } {
  const entry = DEFAULT_TEMPLATES[key]?.[channel];
  if (!entry) {
    return { body: '' };
  }
  return {
    subject: entry.subject?.[locale],
    body: entry.body[locale],
  };
}
