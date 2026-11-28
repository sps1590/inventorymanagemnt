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
 *
 * These are the only strings in the product written for the CUSTOMER rather
 * than the shopkeeper, so they are deliberately plain and short: an SMS is
 * read on a cheap phone, often by someone who did not ask to receive it.
 *
 * `Record<Locale, string>` is what forces every language to be present. When
 * a seventh locale is added, this file stops compiling until its reminders
 * exist — which is the right failure, because the alternative is quietly
 * sending an English debt reminder to someone who cannot read it.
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
        hi:
          'प्रिय {{customer_name}}, {{shop_name}} पर आपकी बाकी राशि BDT {{amount_due}} है। ' +
          'कृपया सुविधानुसार चुका दें। धन्यवाद।',
        ur:
          'محترم {{customer_name}}، {{shop_name}} پر آپ کی باقی رقم BDT {{amount_due}} ہے۔ ' +
          'براہِ کرم سہولت کے مطابق ادا کر دیں۔ شکریہ۔',
        ar:
          'عزيزي {{customer_name}}، رصيدك المستحق لدى {{shop_name}} هو {{amount_due}} BDT. ' +
          'يرجى السداد في الوقت المناسب لك. شكراً لك.',
        ne:
          'प्रिय {{customer_name}}, {{shop_name}} मा तपाईंको बाँकी रकम BDT {{amount_due}} छ। ' +
          'कृपया सहज भएको बेला तिरिदिनुहोस्। धन्यवाद।',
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
        hi:
          '*{{shop_name}}* — बाकी स्मरण\n\nप्रिय {{customer_name}},\n' +
          'बाकी: *BDT {{amount_due}}*\nपिछला भुगतान: {{last_payment_date}}\n\n' +
          'कृपया सुविधानुसार चुका दें। धन्यवाद!',
        ur:
          '*{{shop_name}}* — باقی یاد دہانی\n\nمحترم {{customer_name}}،\n' +
          'باقی: *BDT {{amount_due}}*\nپچھلی ادائیگی: {{last_payment_date}}\n\n' +
          'براہِ کرم سہولت کے مطابق ادا کر دیں۔ شکریہ!',
        ar:
          '*{{shop_name}}* — تذكير بالآجل\n\nعزيزي {{customer_name}}،\n' +
          'المستحق: *{{amount_due}} BDT*\nآخر دفعة: {{last_payment_date}}\n\n' +
          'يرجى السداد في الوقت المناسب لك. شكراً!',
        ne:
          '*{{shop_name}}* — बाँकी सम्झना\n\nप्रिय {{customer_name}},\n' +
          'बाँकी: *BDT {{amount_due}}*\nअघिल्लो भुक्तानी: {{last_payment_date}}\n\n' +
          'कृपया सहज भएको बेला तिरिदिनुहोस्। धन्यवाद!',
      },
    },
    email: {
      subject: {
        en: 'Payment reminder from {{shop_name}}',
        bn: '{{shop_name}} থেকে পরিশোধের স্মরণিকা',
        hi: '{{shop_name}} की ओर से भुगतान का स्मरण',
        ur: '{{shop_name}} کی جانب سے ادائیگی کی یاد دہانی',
        ar: 'تذكير بالسداد من {{shop_name}}',
        ne: '{{shop_name}} बाट भुक्तानीको सम्झना',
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
        hi:
          'प्रिय {{customer_name}},\n\nयह एक विनम्र स्मरण है कि {{shop_name}} पर आपकी ' +
          'बाकी राशि BDT {{amount_due}} है।\n\n' +
          'पिछला भुगतान मिला: {{last_payment_date}}\n\n' +
          'आप यह राशि दुकान पर आकर या मोबाइल बैंकिंग से चुका सकते हैं। किसी भी प्रश्न के ' +
          'लिए {{shop_phone}} पर संपर्क करें।\n\n' +
          'आपके निरंतर भरोसे के लिए धन्यवाद।\n{{shop_name}}',
        ur:
          'محترم {{customer_name}}،\n\nیہ ایک نرم یاد دہانی ہے کہ {{shop_name}} پر آپ کی ' +
          'باقی رقم BDT {{amount_due}} ہے۔\n\n' +
          'پچھلی ادائیگی موصول ہوئی: {{last_payment_date}}\n\n' +
          'آپ یہ رقم دکان پر آ کر یا موبائل بینکنگ کے ذریعے ادا کر سکتے ہیں۔ کسی بھی سوال ' +
          'کے لیے {{shop_phone}} پر رابطہ کریں۔\n\n' +
          'آپ کے مسلسل اعتماد کا شکریہ۔\n{{shop_name}}',
        ar:
          'عزيزي {{customer_name}}،\n\nهذا تذكير ودّي بأن رصيدك المستحق لدى {{shop_name}} ' +
          'هو {{amount_due}} BDT.\n\n' +
          'آخر دفعة مستلمة: {{last_payment_date}}\n\n' +
          'يمكنك السداد في المتجر أو عبر الخدمات المصرفية على الهاتف. لأي استفسار يرجى ' +
          'التواصل معنا على {{shop_phone}}.\n\n' +
          'شكراً لثقتك المستمرة.\n{{shop_name}}',
        ne:
          'प्रिय {{customer_name}},\n\nयो एक नम्र सम्झना हो कि {{shop_name}} मा तपाईंको ' +
          'बाँकी रकम BDT {{amount_due}} छ।\n\n' +
          'अघिल्लो भुक्तानी प्राप्त: {{last_payment_date}}\n\n' +
          'तपाईं यो रकम पसलमै आएर वा मोबाइल बैंकिङमार्फत तिर्न सक्नुहुन्छ। कुनै प्रश्न भए ' +
          '{{shop_phone}} मा सम्पर्क गर्नुहोस्।\n\n' +
          'तपाईंको निरन्तर विश्वासका लागि धन्यवाद।\n{{shop_name}}',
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
