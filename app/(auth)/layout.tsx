import Link from 'next/link';
import { Boxes } from 'lucide-react';
import { getTranslations } from '@/lib/i18n';
import { LanguageSwitcher } from '@/components/app/language-switcher';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getTranslations();

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex items-center justify-between p-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Boxes className="size-5" aria-hidden />
          </span>
          <span className="text-lg font-semibold tracking-tight">{t.common.appName}</span>
        </Link>
        <LanguageSwitcher variant="pill" />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">{children}</div>
      </main>

      <footer className="p-4 text-center text-xs text-muted-foreground">
        {t.landing.footerNote}
      </footer>
    </div>
  );
}
