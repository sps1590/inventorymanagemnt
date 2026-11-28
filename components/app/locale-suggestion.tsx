'use client';

import * as React from 'react';
import { Globe, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { LOCALE_META } from '@/lib/i18n/locales';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/types/database';

/**
 * Shown once, when the middleware picked the language from the visitor's
 * country rather than the visitor picking it.
 *
 * Guessing is right often enough to be worth doing and wrong often enough that
 * silently committing to it is unkind: India and Pakistan are multilingual,
 * and a Bengali shopkeeper opening this from Dubai gets Arabic. Someone who
 * cannot read the guess must not have to hunt the header for a control whose
 * label they also cannot read, so the escape hatches sit in the first thing on
 * the page.
 *
 * Two are offered. `browserPreference` is the language the device itself asked
 * for, which the country guess overrode — for an expat that is usually the one
 * they actually want, and it would otherwise take two switches to reach.
 * English is the universal fallback.
 *
 * It deliberately uses no translated copy. Every string here is a language's
 * own name or an icon, which keeps it legible no matter how badly the guess
 * missed.
 */
export function LocaleSuggestion({
  locale,
  browserPreference = null,
}: {
  locale: Locale;
  browserPreference?: Locale | null;
}) {
  const { setLocale } = useI18n();
  const [dismissed, setDismissed] = React.useState(false);

  // Offer the device's own language first, then English, skipping whichever is
  // already active and never repeating one.
  const options: Locale[] = [];
  if (browserPreference && browserPreference !== locale) {
    options.push(browserPreference);
  }
  if (locale !== 'en' && !options.includes('en')) {
    options.push('en');
  }

  if (dismissed || options.length === 0) return null;

  const meta = LOCALE_META[locale];

  function choose(next: Locale) {
    setLocale(next);
    setDismissed(true);
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50',
        'px-4 py-2 text-sm text-amber-900',
        'dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100',
      )}
      role="status"
    >
      <Globe className="size-4 shrink-0" aria-hidden />

      <span className="font-medium">{meta.nativeName}</span>

      {options.map((code) => (
        <React.Fragment key={code}>
          <span aria-hidden className="text-amber-500">
            ·
          </span>
          <button
            type="button"
            onClick={() => choose(code)}
            dir={LOCALE_META[code].dir}
            className={cn(
              'rounded-md px-2 py-0.5 font-semibold underline underline-offset-2',
              'transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/50',
            )}
          >
            {LOCALE_META[code].nativeName}
          </button>
        </React.Fragment>
      ))}

      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        className={cn(
          'ms-auto rounded-md p-1 transition-colors',
          'hover:bg-amber-100 dark:hover:bg-amber-900/50',
        )}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
