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
 * label they also cannot read — so the escape hatch says "English", in
 * English, in the first thing on the page.
 *
 * It deliberately uses no translated copy. Every string here is either a
 * language's own name or a universally legible icon, which keeps it readable
 * no matter how badly the guess missed.
 */
export function LocaleSuggestion({ locale }: { locale: Locale }) {
  const { setLocale } = useI18n();
  const [dismissed, setDismissed] = React.useState(false);

  // The guess only ever applies to a language we are not defaulting to, and
  // offering "English" while already in English would be nonsense.
  if (dismissed || locale === 'en') return null;

  const meta = LOCALE_META[locale];

  function choose(next: Locale) {
    setLocale(next);
    setDismissed(true);
  }

  return (
    <div
      className={cn(
        'flex items-center justify-center gap-3 border-b border-amber-200 bg-amber-50',
        'px-4 py-2 text-sm text-amber-900',
        'dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100',
      )}
      role="status"
    >
      <Globe className="size-4 shrink-0" aria-hidden />

      <span className="font-medium">{meta.nativeName}</span>

      <span aria-hidden className="text-amber-500">
        ·
      </span>

      <button
        type="button"
        onClick={() => choose('en')}
        dir="ltr"
        className={cn(
          'rounded-md px-2 py-0.5 font-semibold underline underline-offset-2',
          'transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/50',
        )}
      >
        English
      </button>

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
