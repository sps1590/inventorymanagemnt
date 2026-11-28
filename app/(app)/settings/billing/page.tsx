import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { requireTenant } from '@/lib/auth/session';
import { getTranslations } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/app/common';

export const metadata = { title: 'Billing' };
export const dynamic = 'force-dynamic';

/**
 * This page used to show plans, prices, trial countdown and the Baki
 * notification add-on with its ৳300/month charge.
 *
 * The product is free, so there is nothing to bill. The route is kept rather
 * than deleted because it was linked from the sidebar, the settings header and
 * the trial banner for as long as those existed, and a bookmark or an old
 * screenshot landing on a 404 is a worse answer than a straight explanation.
 */
export default async function BillingPage() {
  await requireTenant('/settings/billing');
  const { t } = await getTranslations();

  return (
    <div className="space-y-5">
      <PageHeader title={t.settings.billing} />

      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
            <Sparkles className="size-6 text-primary" aria-hidden />
          </span>

          <div>
            <p className="text-xl font-semibold">{t.settings.everythingFree}</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t.settings.everythingFreeBody}
            </p>
          </div>

          <Button asChild variant="outline">
            <Link href="/settings">{t.nav.settings}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
