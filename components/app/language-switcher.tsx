'use client';

import { Languages } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';

/**
 * Instant EN <-> BN toggle.
 *
 * The switch is purely client-side (no reload): every string in the app comes
 * from the dictionary in context. The choice is written to a cookie so the next
 * server render matches, and persisted to the user's profile in the background.
 */
export function LanguageSwitcher({
  variant = 'default',
  className,
}: {
  variant?: 'default' | 'compact' | 'pill';
  className?: string;
}) {
  const { locale, setLocale } = useI18n();

  if (variant === 'pill') {
    return (
      <div
        className={cn(
          'inline-flex items-center rounded-full border border-border bg-background p-0.5',
          className,
        )}
        role="group"
        aria-label="Language"
      >
        {(['en', 'bn'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            aria-pressed={locale === code}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
              locale === code
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {code === 'en' ? 'EN' : 'বাংলা'}
          </button>
        ))}
      </div>
    );
  }

  const next = locale === 'en' ? 'bn' : 'en';

  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5',
        'text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground',
        className,
      )}
      title={locale === 'en' ? 'বাংলায় দেখুন' : 'Switch to English'}
    >
      <Languages className="size-4" aria-hidden />
      {variant === 'compact' ? null : (
        <span>{locale === 'en' ? 'বাংলা' : 'English'}</span>
      )}
    </button>
  );
}
