'use client';

import * as React from 'react';
import { dictionaries, type Dictionary } from './dictionaries';
import type { Locale } from '@/lib/types/database';

const LOCALE_COOKIE = 'invosmart_locale';

interface I18nContextValue {
  locale: Locale;
  t: Dictionary;
  setLocale: (next: Locale) => void;
  /** Formats a number as Bangla or Western digits to match the active locale. */
  n: (value: number, opts?: Intl.NumberFormatOptions) => string;
  /** Money, always with the ৳ sign. */
  money: (value: number) => string;
  /** Picks the Bangla field when the locale is Bangla and the value exists. */
  pick: (en: string | null | undefined, bn: string | null | undefined) => string;
}

const I18nContext = React.createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = React.useState<Locale>(initialLocale);

  const setLocale = React.useCallback((next: Locale) => {
    setLocaleState(next);

    // 1 year, readable by the server on the next request so SSR matches.
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    document.documentElement.dataset.locale = next;

    // Persist to the signed-in user's profile, best effort: a failure here
    // must never block the instant switch the user just asked for.
    void fetch('/api/preferences/locale', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale: next }),
    }).catch(() => undefined);
  }, []);

  const value = React.useMemo<I18nContextValue>(() => {
    const numberLocale = locale === 'bn' ? 'bn-BD' : 'en-US';

    const n = (val: number, opts?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(numberLocale, opts).format(Number.isFinite(val) ? val : 0);

    return {
      locale,
      t: dictionaries[locale],
      setLocale,
      n,
      money: (val: number) =>
        `৳${n(Number.isFinite(val) ? val : 0, {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        })}`,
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
