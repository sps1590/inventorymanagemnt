'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChefHat, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/misc';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EmptyState, PageHeader } from '@/components/app/common';
import type {
  Product,
  Recipe,
  RecipeIngredient,
  VMenuAvailability,
} from '@/lib/types/database';

interface DraftIngredient {
  key: string;
  productId: string;
  qty: string;
  unit: string;
  optional: boolean;
}

export function RecipesView({
  recipes,
  ingredients,
  products,
  menu,
}: {
  recipes: Recipe[];
  ingredients: RecipeIngredient[];
  products: Product[];
  menu: VMenuAvailability[];
}) {
  const { t, locale, n } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [open, setOpen] = React.useState(false);

  const rawMaterials = products.filter((p) => p.product_kind !== 'menu_item');
  const menuItems = products.filter((p) => p.product_kind === 'menu_item');
  const withoutRecipe = menuItems.filter(
    (p) => !recipes.some((r) => r.menu_product_id === p.id),
  );

  const ingredientsByRecipe = React.useMemo(() => {
    const map = new Map<string, RecipeIngredient[]>();
    for (const i of ingredients) map.set(i.recipe_id, [...(map.get(i.recipe_id) ?? []), i]);
    return map;
  }, [ingredients]);

  async function remove(recipeId: string) {
    const { error } = await createClient().from('recipes').delete().eq('id', recipeId);
    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.restaurant.recipes}
        description={t.restaurant.recipesSubtitle}
        actions={
          <Button size="sm" onClick={() => setOpen(true)} disabled={menuItems.length === 0}>
            <Plus className="size-4" />
            {t.restaurant.addRecipe}
          </Button>
        }
      />

      {withoutRecipe.length > 0 ? (
        <Card className="border-warn-border bg-warn-soft/40">
          <CardContent className="p-4 text-sm text-warn-fg">
            <p className="font-medium">
              {n(withoutRecipe.length)} · {t.restaurant.recipes}: {t.common.none}
            </p>
            <p className="mt-0.5 text-xs">
              {withoutRecipe.map((p) => p.name).join(', ')}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {recipes.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              title={t.common.noData}
              description={t.restaurant.recipesSubtitle}
              icon={ChefHat}
              action={
                <Button size="sm" onClick={() => setOpen(true)} disabled={menuItems.length === 0}>
                  <Plus className="size-4" />
                  {t.restaurant.addRecipe}
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {recipes.map((recipe) => {
            const dish = products.find((p) => p.id === recipe.menu_product_id);
            const availability = menu.find((m) => m.product_id === recipe.menu_product_id);
            const rows = ingredientsByRecipe.get(recipe.id) ?? [];
            const servings = Number(availability?.max_servings ?? 0);

            return (
              <Card key={recipe.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate">
                        {dish
                          ? locale === 'bn' && dish.name_bn
                            ? dish.name_bn
                            : dish.name
                          : (recipe.name ?? '—')}
                      </CardTitle>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t.restaurant.yieldQty}: {n(Number(recipe.yield_qty))}
                        {recipe.prep_minutes
                          ? ` · ${n(recipe.prep_minutes)} ${t.restaurant.prepMinutes}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Badge variant={servings > 0 ? 'ok' : 'danger'} size="sm">
                        {n(servings)}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => remove(recipe.id)}
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  <ul className="space-y-1 text-sm">
                    {rows.map((ing) => {
                      const p = products.find((x) => x.id === ing.ingredient_product_id);
                      return (
                        <li key={ing.id} className="flex items-baseline justify-between gap-2">
                          <span className="min-w-0 truncate">
                            {p?.name ?? '—'}
                            {ing.is_optional ? (
                              <Badge variant="muted" size="sm" className="ml-1.5">
                                {t.common.optional}
                              </Badge>
                            ) : null}
                          </span>
                          <span className="shrink-0 tabular text-muted-foreground">
                            {n(Number(ing.qty))} {ing.unit_code}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AddRecipeDialog
        open={open}
        onOpenChange={setOpen}
        menuItems={menuItems.filter((p) => !recipes.some((r) => r.menu_product_id === p.id))}
        rawMaterials={rawMaterials}
        onSaved={() => {
          setOpen(false);
          toast.success(t.common.save);
          router.refresh();
        }}
      />
    </div>
  );
}

function AddRecipeDialog({
  open,
  onOpenChange,
  menuItems,
  rawMaterials,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  menuItems: Product[];
  rawMaterials: Product[];
  onSaved: () => void;
}) {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [dishId, setDishId] = React.useState('');
  const [yieldQty, setYieldQty] = React.useState('1');
  const [prep, setPrep] = React.useState('');
  const [rows, setRows] = React.useState<DraftIngredient[]>([
    { key: crypto.randomUUID(), productId: '', qty: '', unit: 'kg', optional: false },
  ]);
  const [saving, setSaving] = React.useState(false);

  function update(key: string, patch: Partial<DraftIngredient>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  const valid = dishId !== '' && rows.some((r) => r.productId && Number(r.qty) > 0);

  async function save() {
    setSaving(true);
    const supabase = createClient();

    const { data: recipe, error } = await supabase
      .from('recipes')
      .insert({
        menu_product_id: dishId,
        name: menuItems.find((p) => p.id === dishId)?.name ?? null,
        yield_qty: Number(yieldQty) || 1,
        prep_minutes: Number(prep) || null,
      } as never)
      .select('id')
      .single();

    if (error || !recipe) {
      setSaving(false);
      toast.error(t.errors.generic, error?.message);
      return;
    }

    const usable = rows.filter((r) => r.productId && Number(r.qty) > 0);
    const { error: ingError } = await supabase.from('recipe_ingredients').insert(
      usable.map((r) => ({
        recipe_id: recipe.id,
        ingredient_product_id: r.productId,
        qty: Number(r.qty),
        unit_code: r.unit,
        is_optional: r.optional,
      })) as never,
    );

    setSaving(false);

    if (ingError) {
      toast.error(t.errors.generic, ingError.message);
      return;
    }

    setDishId('');
    setYieldQty('1');
    setPrep('');
    setRows([{ key: crypto.randomUUID(), productId: '', qty: '', unit: 'kg', optional: false }]);
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t.restaurant.addRecipe}</DialogTitle>
          <DialogDescription>{t.restaurant.recipesSubtitle}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t.restaurant.menu} required className="sm:col-span-1">
            <Select value={dishId} onValueChange={setDishId}>
              <SelectTrigger>
                <SelectValue placeholder={t.common.search} />
              </SelectTrigger>
              <SelectContent>
                {menuItems.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {locale === 'bn' && p.name_bn ? p.name_bn : p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label={t.restaurant.yieldQty}>
            <Input
              type="number"
              inputMode="decimal"
              value={yieldQty}
              onChange={(e) => setYieldQty(e.target.value)}
              className="text-right tabular"
            />
          </Field>

          <Field label={t.restaurant.prepMinutes}>
            <Input
              type="number"
              inputMode="numeric"
              value={prep}
              onChange={(e) => setPrep(e.target.value)}
              className="text-right tabular"
            />
          </Field>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">{t.restaurant.ingredients}</p>
          {rows.map((row) => (
            <div key={row.key} className="grid grid-cols-[2fr_1fr_1fr_auto_auto] gap-2">
              <Select
                value={row.productId}
                onValueChange={(v) =>
                  update(row.key, {
                    productId: v,
                    unit: rawMaterials.find((p) => p.id === v)?.unit_code ?? 'kg',
                  })
                }
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder={t.inventory.productName} />
                </SelectTrigger>
                <SelectContent>
                  {rawMaterials.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {locale === 'bn' && p.name_bn ? p.name_bn : p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                type="number"
                inputMode="decimal"
                step="0.001"
                placeholder={t.common.qty}
                value={row.qty}
                onChange={(e) => update(row.key, { qty: e.target.value })}
                className="h-9 text-right text-sm tabular"
              />

              <Input
                value={row.unit}
                onChange={(e) => update(row.key, { unit: e.target.value })}
                className="h-9 text-sm"
                aria-label={t.common.unit}
              />

              <label className="flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={row.optional}
                  onCheckedChange={(c) => update(row.key, { optional: c === true })}
                />
                {t.common.optional}
              </label>

              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setRows((p) => p.filter((x) => x.key !== row.key))}
                disabled={rows.length === 1}
                aria-label={t.stockIn.removeRow}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}

          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setRows((p) => [
                ...p,
                { key: crypto.randomUUID(), productId: '', qty: '', unit: 'kg', optional: false },
              ])
            }
          >
            <Plus className="size-4" />
            {t.restaurant.addIngredient}
          </Button>

          <p className="text-xs text-muted-foreground">{t.restaurant.optionalIngredient}</p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} loading={saving} disabled={!valid}>
            {t.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
