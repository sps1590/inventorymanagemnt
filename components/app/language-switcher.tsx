'use client';

import { Check, Languages } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { LOCALES, LOCALE_META } from '@/lib/i18n/locales';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/**
 * Language picker.
 *
 * This was a two-way EN/BN toggle. With six languages a row of pills no longer
 * fits a phone, so it is a dropdown — but the trigger still shows the ACTIVE
 * language in its own script, which is what made the old toggle easy to find.
 *
 * Every entry is labelled in its own language first. Someone looking for Urdu
 * is looking for اردو, not for the word "Urdu", and if the app has guessed
 * wrong they cannot read the surrounding UI to orient themselves. The English
 * name sits underneath for anyone administering a shop in a language they do
 * not personally read.
 */
export function LanguageSwitcher({
  variant = 'default',
  className,
}: {
  variant?: 'default' | 'compact' | 'pill';
  className?: string;
}) {
  const { locale, setLocale, dir } = useI18n();
  const active = LOCALE_META[locale];

  const trigger =
    variant === 'pill' ? (
      <button
        type="button"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-border bg-background',
          'px-3 py-1.5 text-xs font-semibold transition-colors',
          'hover:bg-accent hover:text-accent-foreground',
          className,
        )}
        aria-label={`Language — ${active.englishName}`}
      >
        <Languages className="size-3.5" aria-hidden />
        <span>{active.short}</span>
      </button>
    ) : (
      <button
        type="button"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5',
          'text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground',
          className,
        )}
        aria-label={`Language — ${active.englishName}`}
      >
        <Languages className="size-4" aria-hidden />
        {variant === 'compact' ? null : <span>{active.nativeName}</span>}
      </button>
    );

  return (
    <DropdownMenu dir={dir}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="min-w-52">
        {LOCALES.map((code) => {
          const meta = LOCALE_META[code];
          const isActive = code === locale;

          return (
            <DropdownMenuItem
              key={code}
              onSelect={() => setLocale(code)}
              className="gap-3"
              // Each row renders in its own direction so Arabic and Urdu names
              // are not mangled by the surrounding layout when the app itself
              // is left-to-right.
              dir={meta.dir}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{meta.nativeName}</span>
                <span className="truncate text-xs text-muted-foreground" dir="ltr">
                  {meta.englishName}
                </span>
              </span>

              {isActive ? (
                <Check className="size-4 shrink-0 text-primary" aria-hidden />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
