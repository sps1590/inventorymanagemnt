'use client';

import { AlertTriangle } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger">
        <AlertTriangle className="size-7" aria-hidden />
      </span>
      <div className="max-w-md">
        <h1 className="text-xl font-semibold">{t.common.errorTitle}</h1>
        <p className="mt-1 break-words text-sm text-muted-foreground">{error.message}</p>
        {error.digest ? (
          <p className="mt-1 font-mono text-xs text-muted-foreground">{error.digest}</p>
        ) : null}
      </div>
      <Button onClick={reset}>{t.common.errorRetry}</Button>
    </div>
  );
}
