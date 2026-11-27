/**
 * Feature-flag registry.
 *
 * A flag is unlocked when any of these is true:
 *   1. the tenant's plan lists it in `plans.features`
 *   2. the tenant is inside its free trial (core features only)
 *   3. an ACTIVE add-on lists it in `addons.features`
 *   4. a per-tenant override in `tenant_feature_flags` turns it on
 *
 * Rule 2 never applies to `isPaidAddon` flags: the Baki notification add-on is
 * paid from day one and the trial must not give it away.
 *
 * The authoritative computation is `public.tenant_features()` in SQL (0006);
 * this file is the client-side mirror plus the human-readable metadata.
 */

export const FEATURE_KEYS = [
  'inventory',
  'pos',
  'baki_khata',
  'ocr_scan',
  'multi_location',
  'alerts',
  'vendor_management',
  'reports_basic',
  'reports_pnl',
  'restaurant_mode',
  'recipe_mapping',
  'dead_stock',
  'export_csv',
  'multi_branch',
  'baki_notifications',
  'sms_reminders',
  'whatsapp_reminders',
  'email_reminders',
  'bulk_sms',
  'bulk_whatsapp',
  'api_access',
  'priority_support',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export interface FeatureMeta {
  key: FeatureKey;
  labelEn: string;
  labelBn: string;
  /** Paid add-on features are never granted by the free trial. */
  isPaidAddon: boolean;
  /** Core features ship in the free tier. */
  isCore: boolean;
}

export const FEATURES: Record<FeatureKey, FeatureMeta> = {
  inventory: {
    key: 'inventory',
    labelEn: 'Inventory management',
    labelBn: 'ইনভেন্টরি ব্যবস্থাপনা',
    isPaidAddon: false,
    isCore: true,
  },
  pos: {
    key: 'pos',
    labelEn: 'Point of sale',
    labelBn: 'পয়েন্ট অফ সেল',
    isPaidAddon: false,
    isCore: true,
  },
  baki_khata: {
    key: 'baki_khata',
    labelEn: 'Baki Tally Khata',
    labelBn: 'বাকি খাতা',
    isPaidAddon: false,
    isCore: true,
  },
  ocr_scan: {
    key: 'ocr_scan',
    labelEn: 'AI/OCR invoice scanning',
    labelBn: 'এআই/ওসিআর ইনভয়েস স্ক্যান',
    isPaidAddon: false,
    isCore: true,
  },
  multi_location: {
    key: 'multi_location',
    labelEn: 'Godown / shelf tracking',
    labelBn: 'গুদাম / শেলফ ট্র্যাকিং',
    isPaidAddon: false,
    isCore: true,
  },
  alerts: {
    key: 'alerts',
    labelEn: 'Stock & expiry alerts',
    labelBn: 'স্টক ও মেয়াদ সতর্কতা',
    isPaidAddon: false,
    isCore: true,
  },
  vendor_management: {
    key: 'vendor_management',
    labelEn: 'Vendor & MR/SR orders',
    labelBn: 'সরবরাহকারী ও এমআর/এসআর অর্ডার',
    isPaidAddon: false,
    isCore: true,
  },
  reports_basic: {
    key: 'reports_basic',
    labelEn: 'Sales reports',
    labelBn: 'বিক্রয় রিপোর্ট',
    isPaidAddon: false,
    isCore: true,
  },
  reports_pnl: {
    key: 'reports_pnl',
    labelEn: 'Profit & Loss analytics',
    labelBn: 'লাভ-ক্ষতি বিশ্লেষণ',
    isPaidAddon: false,
    isCore: true,
  },
  restaurant_mode: {
    key: 'restaurant_mode',
    labelEn: 'Restaurant / KOT ordering',
    labelBn: 'রেস্টুরেন্ট / কেওটি অর্ডার',
    isPaidAddon: false,
    isCore: true,
  },
  recipe_mapping: {
    key: 'recipe_mapping',
    labelEn: 'Menu-to-inventory recipes',
    labelBn: 'মেনু-টু-ইনভেন্টরি রেসিপি',
    isPaidAddon: false,
    isCore: true,
  },
  dead_stock: {
    key: 'dead_stock',
    labelEn: 'Dead stock report',
    labelBn: 'অচল স্টক রিপোর্ট',
    isPaidAddon: false,
    isCore: true,
  },
  export_csv: {
    key: 'export_csv',
    labelEn: 'CSV export',
    labelBn: 'সিএসভি এক্সপোর্ট',
    isPaidAddon: false,
    isCore: true,
  },
  multi_branch: {
    key: 'multi_branch',
    labelEn: 'Multi-branch',
    labelBn: 'মাল্টি-ব্রাঞ্চ',
    isPaidAddon: false,
    isCore: false,
  },

  /* ---- PAID ADD-ON: never granted by the free trial ---- */
  baki_notifications: {
    key: 'baki_notifications',
    labelEn: 'Automated Baki notifications',
    labelBn: 'অটোমেটেড বাকি নোটিফিকেশন',
    isPaidAddon: true,
    isCore: false,
  },
  sms_reminders: {
    key: 'sms_reminders',
    labelEn: 'SMS reminders',
    labelBn: 'এসএমএস স্মরণিকা',
    isPaidAddon: true,
    isCore: false,
  },
  whatsapp_reminders: {
    key: 'whatsapp_reminders',
    labelEn: 'WhatsApp reminders',
    labelBn: 'হোয়াটসঅ্যাপ স্মরণিকা',
    isPaidAddon: true,
    isCore: false,
  },
  email_reminders: {
    key: 'email_reminders',
    labelEn: 'Email reminders',
    labelBn: 'ইমেইল স্মরণিকা',
    isPaidAddon: true,
    isCore: false,
  },
  bulk_sms: {
    key: 'bulk_sms',
    labelEn: 'Bulk SMS automation',
    labelBn: 'বাল্ক এসএমএস অটোমেশন',
    isPaidAddon: true,
    isCore: false,
  },
  bulk_whatsapp: {
    key: 'bulk_whatsapp',
    labelEn: 'Bulk WhatsApp automation',
    labelBn: 'বাল্ক হোয়াটসঅ্যাপ অটোমেশন',
    isPaidAddon: true,
    isCore: false,
  },
  api_access: {
    key: 'api_access',
    labelEn: 'API access',
    labelBn: 'এপিআই অ্যাক্সেস',
    isPaidAddon: false,
    isCore: false,
  },
  priority_support: {
    key: 'priority_support',
    labelEn: 'Priority support',
    labelBn: 'অগ্রাধিকার সহায়তা',
    isPaidAddon: false,
    isCore: false,
  },
};

export const BAKI_NOTIFICATION_ADDON_CODE = 'baki_notifications';

/** Default price shown before the Super Admin's stored value loads. */
export const BAKI_ADDON_DEFAULT_PRICE_BDT = 300;

export type FeatureMap = Partial<Record<FeatureKey, boolean>> & Record<string, boolean>;

export function hasFeature(features: FeatureMap | null | undefined, key: FeatureKey): boolean {
  return Boolean(features?.[key]);
}

/** Features that a business type never needs, so the nav can hide them. */
export function featuresForBusinessType(
  businessType: 'grocery' | 'pharmacy' | 'restaurant',
): FeatureKey[] {
  const base: FeatureKey[] = [
    'inventory',
    'pos',
    'baki_khata',
    'ocr_scan',
    'multi_location',
    'alerts',
    'vendor_management',
    'reports_basic',
  ];

  if (businessType === 'restaurant') {
    return [...base, 'restaurant_mode', 'recipe_mapping'];
  }
  return [...base, 'dead_stock'];
}
