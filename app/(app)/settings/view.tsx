'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  ChevronRight,
  CreditCard,
  IdCard,
  KeyRound,
  MapPin,
  Save,
  Settings as Cog,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/app/common';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { initials } from '@/lib/utils';
import type { Profile, Tenant, TenantSettings } from '@/lib/types/database';
import { toWhatsappNumber } from '@/lib/pos/whatsapp';

export function SettingsView({
  tenant,
  settings,
  profile,
  team,
}: {
  tenant: Tenant;
  settings: TenantSettings | null;
  profile: Profile;
  team: Profile[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const canEdit = profile.role === 'owner' || profile.role === 'manager';

  /* ---------------- business profile ---------------- */
  const [name, setName] = React.useState(tenant.name);
  const [phone, setPhone] = React.useState(tenant.phone ?? '');
  const [email, setEmail] = React.useState(tenant.email ?? '');
  const [address, setAddress] = React.useState(tenant.address ?? '');
  const [savingShop, setSavingShop] = React.useState(false);

  /* ---------------- operational rules ---------------- */
  const [fefoStrict, setFefoStrict] = React.useState(settings?.fefo_strict ?? false);
  const [blockExpired, setBlockExpired] = React.useState(settings?.block_expired_sales ?? true);
  const [allowNegative, setAllowNegative] = React.useState(
    settings?.allow_negative_stock ?? false,
  );
  const [deadDays, setDeadDays] = React.useState(String(settings?.dead_stock_days ?? 90));
  const [lowStock, setLowStock] = React.useState(
    String(settings?.default_low_stock_qty ?? 5),
  );
  const [bakiEnabled, setBakiEnabled] = React.useState(settings?.baki_enabled ?? true);
  const [bakiLimit, setBakiLimit] = React.useState(String(settings?.baki_default_limit ?? 0));
  const [reminderDays, setReminderDays] = React.useState(
    String(settings?.baki_reminder_after_days ?? 7),
  );
  const [invoicePrefix, setInvoicePrefix] = React.useState(settings?.invoice_prefix ?? 'INV');
  const [receiptWidth, setReceiptWidth] = React.useState(settings?.receipt_width ?? '80mm');
  const [footerEn, setFooterEn] = React.useState(settings?.receipt_footer_en ?? '');
  const [footerBn, setFooterBn] = React.useState(settings?.receipt_footer_bn ?? '');
  const [whatsapp, setWhatsapp] = React.useState(settings?.whatsapp_number ?? '');
  const [showLocation, setShowLocation] = React.useState(
    settings?.show_location_in_pos ?? true,
  );
  const [savingRules, setSavingRules] = React.useState(false);

  async function saveShop() {
    setSavingShop(true);
    const { error } = await createClient()
      .from('tenants')
      .update({
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
      } as never)
      .eq('id', tenant.id);
    setSavingShop(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    toast.success(t.settings.saved);
    router.refresh();
  }

  async function saveRules() {
    setSavingRules(true);
    const { error } = await createClient()
      .from('tenant_settings')
      .update({
        fefo_strict: fefoStrict,
        block_expired_sales: blockExpired,
        allow_negative_stock: allowNegative,
        dead_stock_days: Number(deadDays) || 90,
        default_low_stock_qty: Number(lowStock) || 5,
        baki_enabled: bakiEnabled,
        baki_default_limit: Number(bakiLimit) || 0,
        baki_reminder_after_days: Number(reminderDays) || 7,
        invoice_prefix: invoicePrefix.trim() || 'INV',
        receipt_width: receiptWidth,
        receipt_footer_en: footerEn.trim() || null,
        receipt_footer_bn: footerBn.trim() || null,
        whatsapp_number: whatsapp.trim() || null,
        show_location_in_pos: showLocation,
      } as never)
      .eq('tenant_id', tenant.id);
    setSavingRules(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    toast.success(t.settings.saved);
    router.refresh();
  }

  const businessLabel: Record<string, string> = {
    grocery: t.onboarding.grocery,
    pharmacy: t.onboarding.pharmacy,
    restaurant: t.onboarding.restaurant,
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t.settings.title} />

      <Tabs defaultValue="business">
        <TabsList>
          <TabsTrigger value="business">
            <Building2 className="size-4" />
            {t.settings.business}
          </TabsTrigger>
          <TabsTrigger value="rules">
            <Cog className="size-4" />
            {t.settings.inventoryRules}
          </TabsTrigger>
          <TabsTrigger value="shop">
            <Store className="size-4" />
            {t.settings.shopTab}
          </TabsTrigger>
          <TabsTrigger value="team">
            <Users className="size-4" />
            {t.settings.team}
          </TabsTrigger>
        </TabsList>

        {/* -------------------- Business -------------------- */}
        <TabsContent value="business" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t.settings.business}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.auth.shopNameLabel} required>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label={t.settings.businessType}>
                  <div className="flex h-10 items-center">
                    <Badge variant="outline" size="lg">
                      {businessLabel[tenant.business_type]}
                    </Badge>
                  </div>
                </Field>
                <Field label={t.common.phone}>
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label={t.common.email}>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
              </div>

              <Field label={t.common.address}>
                <Textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={!canEdit}
                />
              </Field>

              {canEdit ? (
                <Button onClick={saveShop} loading={savingShop}>
                  <Save className="size-4" />
                  {t.common.save}
                </Button>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t.settings.preferences}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{t.settings.language}</p>
                  <p className="text-xs text-muted-foreground">{t.settings.languageHelp}</p>
                </div>
                <LanguageSwitcher variant="pill" />
              </div>

              {/*
                Somewhere to change the password that is not a dialog you have
                to wait for. The prompt after sign-in can be declined for ever;
                this is where someone goes when they have decided.
              */}
              <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
                <div>
                  <p className="text-sm font-medium">{t.auth.passwordLabel}</p>
                  <p className="text-xs text-muted-foreground">{t.settings.passwordHelp}</p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/reset-password">
                    <KeyRound className="size-4" />
                    {t.settings.changePassword}
                  </Link>
                </Button>
              </div>

              <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                <Field label={t.settings.timezone}>
                  <Input value={tenant.timezone} disabled />
                </Field>
                <Field label={t.settings.currencyLabel}>
                  <Input value={tenant.currency} disabled />
                </Field>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* -------------------- Rules -------------------- */}
        <TabsContent value="rules" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t.settings.inventoryRules}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ToggleRow
                label={t.settings.fefoStrict}
                help={t.settings.fefoStrictHelp}
                checked={fefoStrict}
                onChange={setFefoStrict}
                disabled={!canEdit}
              />
              <ToggleRow
                label={t.settings.blockExpired}
                help={t.settings.blockExpiredHelp}
                checked={blockExpired}
                onChange={setBlockExpired}
                disabled={!canEdit}
              />
              <ToggleRow
                label={t.settings.allowNegative}
                help={t.settings.allowNegativeHelp}
                checked={allowNegative}
                onChange={setAllowNegative}
                disabled={!canEdit}
                danger
              />

              <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                <Field label={t.settings.deadStockDays}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={deadDays}
                    onChange={(e) => setDeadDays(e.target.value)}
                    className="text-end tabular"
                    disabled={!canEdit}
                  />
                </Field>
                <Field label={t.settings.lowStockDefault}>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={lowStock}
                    onChange={(e) => setLowStock(e.target.value)}
                    className="text-end tabular"
                    disabled={!canEdit}
                  />
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t.settings.bakiRules}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ToggleRow
                label={t.settings.bakiEnabled}
                checked={bakiEnabled}
                onChange={setBakiEnabled}
                disabled={!canEdit}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.settings.bakiDefaultLimit}>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={bakiLimit}
                    onChange={(e) => setBakiLimit(e.target.value)}
                    className="text-end tabular"
                    disabled={!canEdit}
                  />
                </Field>
                <Field label={t.settings.bakiReminderDays}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={reminderDays}
                    onChange={(e) => setReminderDays(e.target.value)}
                    className="text-end tabular"
                    disabled={!canEdit}
                  />
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t.settings.receipt}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.settings.invoicePrefix}>
                  <Input
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label={t.settings.receiptWidth}>
                  <Select
                    value={receiptWidth}
                    onValueChange={(v) => setReceiptWidth(v as typeof receiptWidth)}
                    disabled={!canEdit}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="58mm">58mm</SelectItem>
                      <SelectItem value="80mm">80mm</SelectItem>
                      <SelectItem value="a4">A4</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field label={`${t.settings.receiptFooter} (EN)`}>
                <Input
                  value={footerEn}
                  onChange={(e) => setFooterEn(e.target.value)}
                  disabled={!canEdit}
                />
              </Field>
              <Field label={`${t.settings.receiptFooter} (বাংলা)`}>
                <Input
                  value={footerBn}
                  onChange={(e) => setFooterBn(e.target.value)}
                  disabled={!canEdit}
                />
              </Field>

              {/*
                The shop's own WhatsApp number. The help text says plainly what
                it does, because the name promises more than any free route can
                deliver: a wa.me link sends from whatever account is signed in
                on the device, and nothing here changes that.
              */}
              <Field
                label={t.settings.whatsappNumber}
                help={
                  whatsapp.trim() && !toWhatsappNumber(whatsapp)
                    ? t.settings.whatsappInvalid
                    : t.settings.whatsappNumberHelp
                }
              >
                <Input
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  placeholder="01XXXXXXXXX"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  disabled={!canEdit}
                />
              </Field>

              <ToggleRow
                label={t.settings.showLocationInPos}
                checked={showLocation}
                onChange={setShowLocation}
                disabled={!canEdit}
              />
            </CardContent>
          </Card>

          {canEdit ? (
            <Button onClick={saveRules} loading={savingRules} size="lg">
              <Save className="size-4" />
              {t.common.save}
            </Button>
          ) : null}
        </TabsContent>

        {/* -------------------- Team -------------------- */}
        {/* Setup lives here, but the editors themselves stay on their own
            pages: duplicating the employee or expense editors into tabs would
            mean two screens to keep in step, and the sidebar is where staff
            reach them daily. This is the one place an owner comes to set the
            shop up. */}
        <TabsContent value="shop" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t.settings.shopTab}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="pb-2 text-sm text-muted-foreground">
                {t.settings.shopTabHelp}
              </p>

              {[
                { href: '/employees', icon: IdCard, label: t.settings.employees,
                  hint: t.employees.subtitle },
                { href: '/inventory/locations', icon: MapPin, label: t.settings.locationsTab,
                  hint: t.inventory.locationHierarchy },
                { href: '/expenses', icon: Wallet, label: t.expenses.manageCategories,
                  hint: t.expenses.categoryHelp },
              ].map((row) => (
                <Link
                  key={row.href}
                  href={row.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border border-border p-3',
                    'transition-colors hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <row.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{row.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {row.hint}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />
                </Link>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{t.settings.team}</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.common.name}</TableHead>
                    <TableHead className="hidden sm:table-cell">{t.common.email}</TableHead>
                    <TableHead>{t.settings.role}</TableHead>
                    <TableHead className="text-end">{t.common.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {team.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <span className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {initials(m.full_name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {m.full_name ?? '—'}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground sm:hidden">
                              {m.email}
                            </span>
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                        {m.email}
                      </TableCell>
                      <TableCell>
                        <Badge variant="muted" size="sm">
                          {t.settings.roles[m.role]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Badge variant={m.is_active ? 'ok' : 'danger'} size="sm" dot>
                          {m.is_active ? t.common.yes : t.common.no}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ToggleRow({
  label,
  help,
  checked,
  onChange,
  disabled,
  danger,
}: {
  label: string;
  help?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <label className="flex items-start justify-between gap-4">
      <span className="min-w-0">
        <span
          className={
            danger && checked ? 'block text-sm font-medium text-danger' : 'block text-sm font-medium'
          }
        >
          {label}
        </span>
        {help ? (
          <span className="mt-0.5 block text-xs text-muted-foreground">{help}</span>
        ) : null}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </label>
  );
}
