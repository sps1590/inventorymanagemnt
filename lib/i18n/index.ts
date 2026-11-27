import { cookies } from 'next/headers';
import { dictionaries, type Dictionary } from './dictionaries';
import type { Locale } from '@/lib/types/database';

export const LOCALE_COOKIE = 'invosmart_locale';
export const LOCALES: Locale[] = ['en', 'bn'];

export const DEFAULT_LOCALE: Locale =
  (process.env.NEXT_PUBLIC_DEFAULT_LOCALE as Locale) === 'en' ? 'en' : 'bn';

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'bn';
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/**
 * Server-side locale resolution.
 *
 * Precedence: cookie (set by the switcher, and mirrored from the user's saved
 * profile preference on sign-in) -> env default.
 */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const fromCookie = store.get(LOCALE_COOKIE)?.value;
  return isLocale(fromCookie) ? fromCookie : DEFAULT_LOCALE;
}

export async function getTranslations(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}

export type { Dictionary };
export { dictionaries };
