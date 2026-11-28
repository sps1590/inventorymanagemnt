import type { Locale } from '@/lib/types/database';

/**
 * The language registry: everything about a locale that is *not* a translated
 * string. Adding a seventh language means adding one entry here, one entry in
 * `dictionaries/index.ts`, and one value to the CHECK constraint in migration
 * 0016 — nothing else in the app needs to know how many languages exist.
 */

export interface LocaleMeta {
  /** BCP-47 code, and the value stored in `profiles.locale`. */
  code: Locale;
  /** How speakers of the language write its name. Used in the picker. */
  nativeName: string;
  /** English name, for admin screens and accessibility labels. */
  englishName: string;
  /** Short label for the compact switcher. */
  short: string;
  /** Writing direction. Drives `dir` on <html> and logical CSS. */
  dir: 'ltr' | 'rtl';
  /**
   * Locale passed to Intl for numbers and dates.
   *
   * Bangla deliberately uses native digits (১২৩) because the product spec
   * asked for it. Arabic and Urdu stay on Western digits via `-u-nu-latn`:
   * these screens show money and stock counts beside a ৳ sign and Latin SKUs,
   * and mixing Eastern Arabic numerals into that makes receipts harder to
   * check at a glance, which is the opposite of what a POS needs.
   */
  numberLocale: string;
  /**
   * Locale passed to Intl for dates.
   *
   * English falls back to en-GB, not en-US: every market this product serves
   * writes day-before-month, and an invoice dated 03/04 meaning 4 March in one
   * screen and 3 April in another is a real dispute waiting to happen.
   */
  dateLocale: string;
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  en: {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    short: 'EN',
    dir: 'ltr',
    numberLocale: 'en-US',
    dateLocale: 'en-GB',
  },
  bn: {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bangla',
    short: 'বাং',
    dir: 'ltr',
    numberLocale: 'bn-BD',
    dateLocale: 'bn-BD',
  },
  hi: {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    short: 'हिं',
    dir: 'ltr',
    numberLocale: 'hi-IN',
    dateLocale: 'hi-IN',
  },
  ur: {
    code: 'ur',
    nativeName: 'اردو',
    englishName: 'Urdu',
    short: 'اردو',
    dir: 'rtl',
    numberLocale: 'ur-PK-u-nu-latn',
    dateLocale: 'ur-PK-u-nu-latn',
  },
  ar: {
    code: 'ar',
    nativeName: 'العربية',
    englishName: 'Arabic',
    short: 'عربي',
    dir: 'rtl',
    numberLocale: 'ar-SA-u-nu-latn',
    dateLocale: 'ar-u-nu-latn-ca-gregory',
  },
  ne: {
    code: 'ne',
    nativeName: 'नेपाली',
    englishName: 'Nepali',
    short: 'नेप',
    dir: 'ltr',
    numberLocale: 'ne-NP',
    dateLocale: 'ne-NP',
  },
};

export const LOCALES: Locale[] = Object.keys(LOCALE_META) as Locale[];

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && value in LOCALE_META;
}

export function localeDir(locale: Locale): 'ltr' | 'rtl' {
  return LOCALE_META[locale].dir;
}

export function isRtl(locale: Locale): boolean {
  return LOCALE_META[locale].dir === 'rtl';
}

/**
 * ISO-3166 country code -> language, for first-visit detection.
 *
 * Only countries where one of our six languages is the clear default are
 * listed; everything else falls through to English, which is the safest
 * guess for a product with no translation in that market.
 *
 * India maps to Hindi and Pakistan to Urdu. Both are multilingual, so the
 * guess will be wrong for plenty of people — which is exactly why detection
 * shows a one-click undo rather than silently deciding for the user.
 */
const COUNTRY_LOCALE: Record<string, Locale> = {
  // Bangla
  BD: 'bn',

  // Hindi
  IN: 'hi',

  // Urdu
  PK: 'ur',

  // Nepali
  NP: 'ne',

  // Arabic — Gulf, Levant, North Africa and the wider Arab League.
  SA: 'ar', AE: 'ar', QA: 'ar', KW: 'ar', BH: 'ar', OM: 'ar',
  YE: 'ar', IQ: 'ar', JO: 'ar', LB: 'ar', SY: 'ar', PS: 'ar',
  EG: 'ar', LY: 'ar', SD: 'ar', TN: 'ar', DZ: 'ar', MA: 'ar',
  MR: 'ar', SO: 'ar', DJ: 'ar', KM: 'ar',
};

/** Language for a two-letter country code, or null if we do not ship one. */
export function localeFromCountry(country: string | null | undefined): Locale | null {
  if (!country) return null;
  return COUNTRY_LOCALE[country.toUpperCase()] ?? null;
}

/**
 * Best shipped language for an `Accept-Language` header.
 *
 * Used as a fallback when the request carries no country (local development,
 * a proxy that strips geo headers, a VPN). Quality values are honoured, and a
 * regional tag like `ar-EG` matches the base language.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;

  const ranked = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith('q='));
      const quality = q ? Number.parseFloat(q.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), q: Number.isFinite(quality) ? quality : 0 };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of ranked) {
    const base = tag.split('-')[0];
    if (isLocale(base)) return base;
  }

  return null;
}

/** Intl locale for numbers in this language. */
export function numberLocale(locale: Locale): string {
  return LOCALE_META[locale].numberLocale;
}

/**
 * Intl locale for dates in this language.
 *
 * Arabic pins the Gregorian calendar explicitly. Left to its own defaults,
 * `ar` renders Hijri dates in some runtimes, and a batch expiry or an invoice
 * date silently switching calendar system is not a cosmetic difference — it is
 * a stock-safety and accounting problem.
 */
export function dateLocale(locale: Locale): string {
  return LOCALE_META[locale].dateLocale;
}
