import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { getTranslations } from '@/lib/i18n';
import { Button } from '@/components/ui/button';

export default async function NotFound() {
  const { t } = await getTranslations();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <FileQuestion className="size-7" aria-hidden />
      </span>
      <div>
        <h1 className="text-xl font-semibold">{t.errors.notFound}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.errors.notFoundBody}</p>
      </div>
      <Button asChild>
        <Link href="/dashboard">{t.errors.goHome}</Link>
      </Button>
    </div>
  );
}
