'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ban, ChefHat, CheckCircle2, Search, UtensilsCrossed } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';
import { EmptyState, InlineNotice, PageHeader, StatTile } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type { VMenuAvailability } from '@/lib/types/database';

export function MenuView({ items }: { items: VMenuAvailability[] }) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = React.useState('');
  const [busy, setBusy] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) =>
      [i.name, i.name_bn, i.category_name]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q)),
    );
  }, [items, query]);

  const orderable = items.filter((i) => i.is_orderable).length;
  const blocked = items.length - orderable;

  /** The owner can take a dish off the menu even while ingredients exist. */
  async function toggleAvailable(productId: string, next: boolean) {
    setBusy(productId);
    const { error } = await createClient()
      .from('products')
      .update({ menu_available: next } as never)
      .eq('id', productId);
    setBusy(null);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.restaurant.menu}
        description={t.restaurant.menuSubtitle}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/restaurant/recipes">
                <ChefHat className="size-4" />
                {t.restaurant.recipes}
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/restaurant/orders">{t.restaurant.orders}</Link>
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.restaurant.menu} value={n(items.length)} icon={UtensilsCrossed} />
        <StatTile
          label={t.restaurant.orderable}
          value={n(orderable)}
          icon={CheckCircle2}
          tone="ok"
        />
        <StatTile
          label={t.restaurant.notOrderable}
          value={n(blocked)}
          icon={Ban}
          tone={blocked > 0 ? 'danger' : 'default'}
        />
        <StatTile
          label={t.restaurant.recipes}
          value={n(items.filter((i) => i.recipe_id).length)}
          icon={ChefHat}
        />
      </section>

      {blocked > 0 ? (
        <InlineNotice tone="warn" title={t.restaurant.blockedOrderTitle}>
          {t.restaurant.blockedOrderBody}
        </InlineNotice>
      ) : null}

      <div className="relative max-w-md">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.common.search}
          className="ps-9"
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              title={items.length === 0 ? t.common.noData : t.common.noResults}
              icon={UtensilsCrossed}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const servings = Number(item.max_servings ?? 0);
            const outOfStock = servings <= 0;
            const low = servings > 0 && servings <= 5;

            return (
              <Card
                key={item.product_id}
                className={cn(
                  'transition-colors',
                  outOfStock && 'border-danger-border bg-danger-soft/20',
                )}
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {locale === 'bn' && item.name_bn ? item.name_bn : item.name}
                      </p>
                      {item.category_name ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {item.category_name}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-semibold tabular text-primary">
                      {money(Number(item.price))}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {outOfStock ? (
                      <Badge variant="danger" size="sm">
                        <Ban className="size-3" />
                        {t.restaurant.notOrderable}
                      </Badge>
                    ) : (
                      <Badge variant={low ? 'warn' : 'ok'} size="sm" dot>
                        {t.restaurant.maxServings}: {n(servings)} {t.restaurant.servings}
                      </Badge>
                    )}
                    {!item.recipe_id ? (
                      <Badge variant="muted" size="sm">
                        {t.restaurant.recipes}: {t.common.none}
                      </Badge>
                    ) : null}
                  </div>

                  {item.limiting_ingredient ? (
                    <p className="text-xs text-muted-foreground">
                      {t.restaurant.limitingIngredient}:{' '}
                      <span
                        className={cn('font-medium', outOfStock && 'text-danger-fg')}
                      >
                        {item.limiting_ingredient}
                      </span>
                    </p>
                  ) : null}

                  <label className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-sm">
                    <span className="text-muted-foreground">
                      {t.restaurant.orderable}
                    </span>
                    <Switch
                      checked={Boolean(item.manually_available)}
                      disabled={busy === item.product_id}
                      onCheckedChange={(v) => toggleAvailable(item.product_id!, v)}
                    />
                  </label>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
