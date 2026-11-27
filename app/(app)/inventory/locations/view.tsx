'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Plus, Store, Warehouse } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, PageHeader } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type { LocationKind, LocationRow } from '@/lib/types/database';

const KIND_ICON: Record<LocationKind, React.ComponentType<{ className?: string }>> = {
  warehouse: Warehouse,
  store: Store,
  rack: MapPin,
};

export function LocationsView({
  locations,
  stock,
}: {
  locations: LocationRow[];
  stock: Record<string, { qty: number; value: number; batches: number }>;
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [nameBn, setNameBn] = React.useState('');
  const [code, setCode] = React.useState('');
  const [parentId, setParentId] = React.useState<string>('');
  const [saving, setSaving] = React.useState(false);

  // The kind is derived from the parent, which is exactly what the database
  // trigger enforces: warehouse > store > rack.
  const parent = locations.find((l) => l.id === parentId) ?? null;
  const nextKind: LocationKind =
    parent === null ? 'warehouse' : parent.kind === 'warehouse' ? 'store' : 'rack';

  const tree = React.useMemo(() => {
    const roots = locations.filter((l) => !l.parent_id);
    const childrenOf = (id: string) => locations.filter((l) => l.parent_id === id);
    return roots.map((root) => ({
      node: root,
      children: childrenOf(root.id).map((store) => ({
        node: store,
        children: childrenOf(store.id),
      })),
    }));
  }, [locations]);

  async function save() {
    if (name.trim().length < 1) return;
    setSaving(true);

    const { error } = await createClient()
      .from('locations')
      .insert({
        name: name.trim(),
        name_bn: nameBn.trim() || null,
        code: code.trim() || null,
        kind: nextKind,
        parent_id: parentId || null,
      } as never);

    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    setOpen(false);
    setName('');
    setNameBn('');
    setCode('');
    router.refresh();
  }

  function StockChip({ id }: { id: string }) {
    const s = stock[id];
    if (!s) return null;
    return (
      <span className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="muted" size="sm">
          {n(s.batches)} {t.inventory.batches}
        </Badge>
        <span className="tabular">{money(s.value)}</span>
      </span>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.inventory.locations}
        description={t.inventory.locationHierarchy}
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            {t.inventory.addLocation}
          </Button>
        }
      />

      {tree.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              title={t.common.noData}
              icon={Warehouse}
              action={
                <Button size="sm" onClick={() => setOpen(true)}>
                  <Plus className="size-4" />
                  {t.inventory.addLocation}
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tree.map(({ node: godown, children: stores }) => {
            const GodownIcon = KIND_ICON.warehouse;
            return (
              <Card key={godown.id}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <GodownIcon className="size-4.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold leading-tight">
                        {locale === 'bn' && godown.name_bn ? godown.name_bn : godown.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.inventory.warehouse}
                        {godown.code ? ` · ${godown.code}` : ''}
                      </p>
                    </div>
                    <StockChip id={godown.id} />
                  </div>

                  {stores.length > 0 ? (
                    <div className="mt-3 space-y-2 border-l-2 border-border pl-4">
                      {stores.map(({ node: store, children: racks }) => {
                        const StoreIcon = KIND_ICON.store;
                        return (
                          <div key={store.id}>
                            <div className="flex items-center gap-2.5">
                              <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                <StoreIcon className="size-4" aria-hidden />
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium leading-tight">
                                  {locale === 'bn' && store.name_bn ? store.name_bn : store.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {t.inventory.store}
                                  {store.code ? ` · ${store.code}` : ''}
                                </p>
                              </div>
                              <StockChip id={store.id} />
                            </div>

                            {racks.length > 0 ? (
                              <ul className="mt-1.5 space-y-1 border-l-2 border-border pl-4">
                                {racks.map((rack) => {
                                  const RackIcon = KIND_ICON.rack;
                                  const s = stock[rack.id];
                                  return (
                                    <li
                                      key={rack.id}
                                      className={cn(
                                        'flex items-center gap-2 rounded-lg px-2 py-1.5',
                                        s ? 'bg-ok-soft/40' : 'bg-muted/40',
                                      )}
                                    >
                                      <RackIcon
                                        className="size-3.5 shrink-0 text-muted-foreground"
                                        aria-hidden
                                      />
                                      <span className="truncate text-sm">
                                        {locale === 'bn' && rack.name_bn
                                          ? rack.name_bn
                                          : rack.name}
                                      </span>
                                      {rack.code ? (
                                        <Badge variant="outline" size="sm">
                                          {rack.code}
                                        </Badge>
                                      ) : null}
                                      <StockChip id={rack.id} />
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t.inventory.addLocation}</DialogTitle>
            <DialogDescription>{t.inventory.locationHierarchy}</DialogDescription>
          </DialogHeader>

          <Field label={t.inventory.parentLocation}>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger>
                <SelectValue placeholder={t.inventory.noParent} />
              </SelectTrigger>
              <SelectContent>
                {locations
                  .filter((l) => l.kind !== 'rack')
                  .map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.full_path}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="rounded-lg border border-sky-border bg-sky-soft px-3 py-2 text-xs text-sky-fg">
            {nextKind === 'warehouse'
              ? t.inventory.warehouse
              : nextKind === 'store'
                ? t.inventory.store
                : t.inventory.rack}
          </div>

          <Field label={t.common.name} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label={`${t.common.name} (বাংলা)`}>
              <Input value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
            </Field>
            <Field label={t.inventory.sku}>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="A, S1" />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              {t.common.cancel}
            </Button>
            <Button onClick={save} loading={saving} disabled={!name.trim()}>
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
