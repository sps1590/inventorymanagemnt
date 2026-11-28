'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { dictionaries, type Dictionary } from './dictionaries';
import { LOCALE_META } from './locales';
import type { Locale } from '@/lib/types/database';

const LOCALE_COOKIE = 'invosmart_locale';
const LOCALE_GUESS_COOKIE = 'invosmart_locale_guessed';
const ONE_YEAR = 60 * 60 * 24 * 365;

interface I18nContextValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  t: Dictionary;
  setLocale: (next: Locale) => void;
  /** Formats a number in the active locale's digits. */
  n: (value: number, opts?: Intl.NumberFormatOptions) => string;
  /** Money, always with the ৳ sign. */
  money: (value: number) => string;
  /** Picks the Bangla field when the locale is Bangla and the value exists. */
  pick: (en: string | null | undefined, bn: string | null | undefined) => string;
}

const I18nContext = React.createContext<I18nContextValue | null>(null);

function writeCookie(name: string, value: string, maxAge: number) {
  document.cookie = `${name}=${value}; path=/; max-age=${maxAge}; samesite=lax`;
}

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = React.useState<Locale>(initialLocale);
  const router = useRouter();

  // The server is the source of truth for anything rendered as a Server
  // Component. If it resolves a different locale than we are holding — another
  // tab switched, or signing in restored a saved preference — adopt it rather
  // than keeping stale client state and rendering two languages at once.
  React.useEffect(() => {
    setLocaleState(initialLocale);
  }, [initialLocale]);

  const setLocale = React.useCallback(
    (next: Locale) => {
      setLocaleState(next);

      writeCookie(LOCALE_COOKIE, next, ONE_YEAR);

      // The visitor has now chosen for themselves, so the middleware's guess
      // is no longer a guess and the "we picked this for you" bar must not
      // come back on the next page.
      writeCookie(LOCALE_GUESS_COOKIE, '', 0);

      const meta = LOCALE_META[next];
      document.documentElement.lang = next;
      document.documentElement.dir = meta.dir;
      document.documentElement.dataset.locale = next;

      // Client components re-render from context immediately, but anything
      // rendered on the server — the landing page, the onboarding shell, the
      // auth and super-admin layouts — still holds strings from the PREVIOUS
      // locale, because those were baked into the RSC payload. Without this
      // refresh the page ends up half translated: a Bangla heading above an
      // English form. The cookie is written first, so the refetch renders in
      // the new language.
      router.refresh();

      // Persist to the signed-in user's profile, best effort: a failure here
      // must never block the instant switch the user just asked for.
      void fetch('/api/preferences/locale', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locale: next }),
      }).catch(() => undefined);
    },
    [router],
  );

  const value = React.useMemo<I18nContextValue>(() => {
    const meta = LOCALE_META[locale];

    const n = (val: number, opts?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(meta.numberLocale, opts).format(
        Number.isFinite(val) ? val : 0,
      );

    return {
      locale,
      dir: meta.dir,
      t: dictionaries[locale],
      setLocale,
      n,
      money: (val: number) =>
        `৳${n(Number.isFinite(val) ? val : 0, {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        })}`,
      // Product and customer names are stored per shop in English and Bangla
      // only — they are the shopkeeper's own data, not UI strings, so there is
      // nothing to show a Hindi or Arabic reader beyond what was typed in.
      pick: (enVal, bnVal) =>
        locale === 'bn' ? (bnVal?.trim() || enVal || '') : (enVal || bnVal || ''),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = React.useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>');
  }
  return ctx;
}

/** Convenience: just the dictionary. */
export function useT(): Dictionary {
  return useI18n().t;
}
