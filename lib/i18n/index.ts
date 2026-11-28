import { cookies, headers } from 'next/headers';
import { dictionaries, type Dictionary } from './dictionaries';
import {
  LOCALES,
  LOCALE_META,
  isLocale,
  localeDir,
  localeFromAcceptLanguage,
  localeFromCountry,
} from './locales';
import type { Locale } from '@/lib/types/database';

export const LOCALE_COOKIE = 'invosmart_locale';
/** Set by the middleware when it guesses; read once to offer an undo. */
export const LOCALE_GUESS_COOKIE = 'invosmart_locale_guessed';

export const DEFAULT_LOCALE: Locale = isLocale(process.env.NEXT_PUBLIC_DEFAULT_LOCALE)
  ? process.env.NEXT_PUBLIC_DEFAULT_LOCALE
  : 'bn';

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/**
 * Server-side locale resolution, in order of how much we trust the signal:
 *
 *   1. the cookie — the user either chose this explicitly, or the middleware
 *      wrote its geo guess there on the first request;
 *   2. the `Accept-Language` header — a real preference the browser sends,
 *      useful when the cookie has not been written yet (the very first render
 *      of a request the middleware did not touch, e.g. a static asset path);
 *   3. the configured default.
 *
 * Geo lookup itself happens in the middleware, not here: it needs the request
 * headers Vercel adds at the edge, and doing it once per request rather than
 * once per server component keeps every render on the same answer.
 */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const fromCookie = store.get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;

  const headerList = await headers();
  const fromHeader = localeFromAcceptLanguage(headerList.get('accept-language'));
  if (fromHeader) return fromHeader;

  return DEFAULT_LOCALE;
}

/**
 * True when the middleware picked this language from the visitor's country
 * rather than the visitor picking it. The UI uses this to offer a one-click
 * switch back instead of leaving someone stranded in a language they cannot
 * read.
 */
export async function getLocaleWasGuessed(): Promise<boolean> {
  const store = await cookies();
  return store.get(LOCALE_GUESS_COOKIE)?.value === '1';
}

export async function getTranslations(): Promise<{
  locale: Locale;
  dir: 'ltr' | 'rtl';
  t: Dictionary;
}> {
  const locale = await getLocale();
  return { locale, dir: localeDir(locale), t: getDictionary(locale) };
}

export {
  LOCALES,
  LOCALE_META,
  isLocale,
  localeDir,
  localeFromCountry,
  localeFromAcceptLanguage,
};
export type { Dictionary };
export { dictionaries };
