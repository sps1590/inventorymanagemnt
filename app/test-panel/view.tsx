'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  LogIn,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/input';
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
import { InlineNotice, PageHeader, StatTile } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type { DemoAccount, PlatformTenantRow, RlsIsolationRow } from '@/lib/types/database';

interface AlertResult {
  tenantId: string;
  openAlerts: number;
  error?: string;
}

interface CrossTenantRow {
  tenantId: string;
  name: string;
  products: number;
  customers: number;
  sales: number;
}

interface NotifyResult {
  channel: string;
  status: string;
  recipient: string | null;
  subject: string | null;
  body: string;
  error: string | null;
}

async function callPanel<T>(body: unknown): Promise<T | null> {
  const res = await fetch('/api/test-panel', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

export function TestPanelView({
  tenants,
  demoAccounts,
}: {
  tenants: PlatformTenantRow[];
  demoAccounts: DemoAccount[];
}) {
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      <PageHeader title={t.testPanel.title} description={t.testPanel.subtitle} />

      <Tabs defaultValue="switch">
        <TabsList>
          <TabsTrigger value="switch">{t.testPanel.tenantSwitch}</TabsTrigger>
          <TabsTrigger value="simulate">{t.testPanel.simulate}</TabsTrigger>
          <TabsTrigger value="notify">{t.testPanel.notifyPreview}</TabsTrigger>
          <TabsTrigger value="rls">{t.testPanel.rlsProbe}</TabsTrigger>
        </TabsList>

        <TabsContent value="switch">
          <SwitchTab accounts={demoAccounts} />
        </TabsContent>

        <TabsContent value="simulate">
          <SimulateTab tenants={tenants} />
        </TabsContent>

        <TabsContent value="notify">
          <NotifyTab tenants={tenants} />
        </TabsContent>

        <TabsContent value="rls">
          <RlsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ========================= Tenant / role switch ========================= */

function SwitchTab({ accounts }: { accounts: DemoAccount[] }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);

  async function loginAs(account: DemoAccount) {
    setBusy(account.id);

    const res = await fetch('/api/super-admin/demo-login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: account.email }),
    });

    if (!res.ok) {
      setBusy(null);
      toast.error(t.errors.generic);
      return;
    }

    const { email, password } = (await res.json()) as { email: string; password: string };
    const supabase = createClient();
    await supabase.auth.signOut();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(null);

    if (error) {
      toast.error(t.auth.invalidCredentials, error.message);
      return;
    }

    window.location.href = account.role === 'super_admin' ? '/super-admin' : '/dashboard';
  }

  return (
    <div className="space-y-4">
      <InlineNotice tone="info">{t.testPanel.tenantSwitchHelp}</InlineNotice>

      <div className="grid gap-3 md:grid-cols-2">
        {accounts.map((acc) => (
          <Card key={acc.id}>
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {locale === 'bn' ? acc.label_bn : acc.label_en}
                </p>
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {acc.email}
                </p>
                {acc.business_type ? (
                  <Badge variant="muted" size="sm" className="mt-1.5">
                    {t.onboarding[acc.business_type]}
                  </Badge>
                ) : (
                  <Badge variant="danger" size="sm" className="mt-1.5">
                    {t.settings.roles.super_admin}
                  </Badge>
                )}
              </div>
              <Button size="sm" loading={busy === acc.id} onClick={() => loginAs(acc)}>
                <LogIn className="size-4" />
                {t.superAdmin.loginAs}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ============================== Simulate =============================== */

function SimulateTab({ tenants }: { tenants: PlatformTenantRow[] }) {
  const { t, n } = useI18n();
  const toast = useToast();
  const [tenantId, setTenantId] = React.useState<string>('');
  const [busy, setBusy] = React.useState(false);
  const [results, setResults] = React.useState<AlertResult[] | null>(null);

  async function refresh() {
    setBusy(true);
    const data = await callPanel<{ results: AlertResult[] }>({
      action: 'alerts.refresh',
      ...(tenantId ? { tenantId } : {}),
    });
    setBusy(false);

    if (!data) {
      toast.error(t.errors.generic);
      return;
    }

    setResults(data.results);
    toast.success(t.alerts.refreshed);
  }

  const total = (results ?? []).reduce((s, r) => s + r.openAlerts, 0);

  return (
    <div className="space-y-4">
      <InlineNotice tone="info">{t.testPanel.simulateHelp}</InlineNotice>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t.testPanel.refreshAllAlerts}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t.superAdmin.tenantName} className="min-w-56 flex-1">
              <Select value={tenantId} onValueChange={setTenantId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.common.all} />
                </SelectTrigger>
                <SelectContent>
                  {tenants.map((tn) => (
                    <SelectItem key={tn.id} value={tn.id}>
                      {tn.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Button onClick={refresh} loading={busy}>
              {!busy ? <RefreshCw className="size-4" /> : null}
              {t.testPanel.refreshAllAlerts}
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            {t.testPanel.triggerLowStock} · {t.testPanel.triggerExpiry}
          </p>

          {results ? (
            <>
              <StatTile
                label={t.testPanel.alertsGenerated}
                value={n(total)}
                icon={AlertTriangle}
                tone={total > 0 ? 'warn' : 'ok'}
              />

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.superAdmin.tenantName}</TableHead>
                    <TableHead className="text-right">{t.alerts.title}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((r) => (
                    <TableRow key={r.tenantId}>
                      <TableCell className="text-sm">
                        {tenants.find((x) => x.id === r.tenantId)?.name ?? r.tenantId}
                      </TableCell>
                      <TableCell className="text-right">
                        {r.error ? (
                          <Badge variant="danger" size="sm">
                            {r.error}
                          </Badge>
                        ) : (
                          <Badge variant={r.openAlerts > 0 ? 'warn' : 'ok'} size="sm">
                            {n(r.openAlerts)}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/* ========================= Notification payloads ======================== */

function NotifyTab({ tenants }: { tenants: PlatformTenantRow[] }) {
  const { t, money } = useI18n();
  const toast = useToast();

  const [tenantId, setTenantId] = React.useState('');
  const [customers, setCustomers] = React.useState<
    Array<{ id: string; name: string; phone: string | null; baki_balance: number }>
  >([]);
  const [customerId, setCustomerId] = React.useState('');
  const [results, setResults] = React.useState<NotifyResult[] | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!tenantId) {
      setCustomers([]);
      return;
    }
    let cancelled = false;

    void callPanel<{ customers: typeof customers }>({
      action: 'customers.list',
      tenantId,
    }).then((data) => {
      if (cancelled) return;
      setCustomers(data?.customers ?? []);
      setCustomerId('');
      setResults(null);
    });

    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  async function render() {
    if (!customerId) return;
    setBusy(true);

    // Always `send: false` — this panel renders payloads, it never dispatches.
    const res = await fetch('/api/notifications/baki', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        customerId,
        channels: ['sms', 'whatsapp', 'email'],
        send: false,
      }),
    });

    setBusy(false);

    if (!res.ok) {
      toast.error(t.errors.generic);
      return;
    }

    const data = (await res.json()) as { results: NotifyResult[] };
    setResults(data.results);
  }

  return (
    <div className="space-y-4">
      <InlineNotice tone="info" icon={Bell}>
        {t.testPanel.notifyPreviewHelp}
      </InlineNotice>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t.superAdmin.tenantName} className="min-w-52 flex-1">
              <Select value={tenantId} onValueChange={setTenantId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.common.search} />
                </SelectTrigger>
                <SelectContent>
                  {tenants.map((tn) => (
                    <SelectItem key={tn.id} value={tn.id}>
                      {tn.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label={t.testPanel.pickCustomer} className="min-w-52 flex-1">
              <Select value={customerId} onValueChange={setCustomerId} disabled={!tenantId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.customers.title} />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} · {money(Number(c.baki_balance))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Button onClick={render} loading={busy} disabled={!customerId}>
              {!busy ? <PlayCircle className="size-4" /> : null}
              {t.testPanel.renderPayloads}
            </Button>
          </div>

          {tenantId && customers.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.baki.noDues}</p>
          ) : null}

          {results ? (
            <div className="space-y-3">
              {results.map((r) => (
                <div key={r.channel} className="rounded-lg border border-border">
                  <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
                    <span className="text-sm font-medium capitalize">{r.channel}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {r.recipient ?? '—'}
                      </span>
                      <Badge
                        variant={
                          r.status === 'preview'
                            ? 'muted'
                            : r.status === 'blocked_unpaid'
                              ? 'warn'
                              : r.status === 'failed'
                                ? 'danger'
                                : 'ok'
                        }
                        size="sm"
                      >
                        {r.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="p-3">
                    {r.subject ? (
                      <p className="mb-1 text-xs font-semibold">{r.subject}</p>
                    ) : null}
                    <pre className="whitespace-pre-wrap break-words font-sans text-xs text-muted-foreground">
                      {r.body || '—'}
                    </pre>
                    {r.error ? (
                      <p className="mt-1.5 text-xs text-danger">{r.error}</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================== RLS probe ============================== */

function RlsTab() {
  const { t, n } = useI18n();
  const toast = useToast();

  const [rows, setRows] = React.useState<RlsIsolationRow[] | null>(null);
  const [cross, setCross] = React.useState<{
    rows: CrossTenantRow[];
    orphanRows: number;
    isolated: boolean;
  } | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  async function probe() {
    setBusy('probe');
    const data = await callPanel<{ rows: RlsIsolationRow[] }>({ action: 'rls.probe' });
    setBusy(null);

    if (!data) {
      toast.error(t.errors.generic);
      return;
    }
    setRows(data.rows);
  }

  async function crossTenant() {
    setBusy('cross');
    const data = await callPanel<{
      rows: CrossTenantRow[];
      orphanRows: number;
      isolated: boolean;
    }>({ action: 'rls.cross_tenant' });
    setBusy(null);

    if (!data) {
      toast.error(t.errors.generic);
      return;
    }
    setCross(data);
  }

  const failures = (rows ?? []).filter((r) => r.verdict.startsWith('FAIL'));
  const warnings = (rows ?? []).filter((r) => r.verdict.startsWith('WARN'));

  return (
    <div className="space-y-4">
      <InlineNotice tone="info" icon={ShieldCheck}>
        {t.testPanel.rlsProbeHelp}
      </InlineNotice>

      <div className="flex flex-wrap gap-2">
        <Button onClick={probe} loading={busy === 'probe'}>
          <ShieldCheck className="size-4" />
          {t.testPanel.runProbe}
        </Button>
        <Button variant="outline" onClick={crossTenant} loading={busy === 'cross'}>
          <ShieldAlert className="size-4" />
          {t.testPanel.runCrossTenant}
        </Button>
      </div>

      {rows ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatTile
              label={t.testPanel.pass}
              value={n(rows.length - failures.length - warnings.length)}
              icon={CheckCircle2}
              tone="ok"
            />
            <StatTile
              label={t.testPanel.warn}
              value={n(warnings.length)}
              tone={warnings.length > 0 ? 'warn' : 'default'}
            />
            <StatTile
              label={t.testPanel.fail}
              value={n(failures.length)}
              icon={XCircle}
              tone={failures.length > 0 ? 'danger' : 'default'}
            />
          </div>

          {failures.length === 0 ? (
            <InlineNotice tone="ok" icon={CheckCircle2} title={t.testPanel.isolationOk} />
          ) : (
            <InlineNotice tone="danger" icon={XCircle} title={t.testPanel.isolationFail} />
          )}

          <Card>
            <CardContent className="px-0 py-0">
              <Table wrapperClassName="max-h-[55vh]">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.testPanel.tableName}</TableHead>
                    <TableHead className="text-center">{t.testPanel.rlsEnabled}</TableHead>
                    <TableHead className="text-center">{t.testPanel.rlsForced}</TableHead>
                    <TableHead className="text-center">{t.testPanel.policies}</TableHead>
                    <TableHead className="text-center">{t.testPanel.tenantCol}</TableHead>
                    <TableHead>{t.testPanel.verdict}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const failed = r.verdict.startsWith('FAIL');
                    const warned = r.verdict.startsWith('WARN');
                    return (
                      <TableRow
                        key={r.table_name}
                        className={cn(
                          failed && 'bg-danger-soft/30',
                          warned && 'bg-warn-soft/30',
                        )}
                      >
                        <TableCell className="font-mono text-xs">{r.table_name}</TableCell>
                        <TableCell className="text-center">
                          {r.rls_enabled ? '✓' : '✗'}
                        </TableCell>
                        <TableCell className="text-center">
                          {r.rls_forced ? '✓' : '—'}
                        </TableCell>
                        <TableCell className="text-center tabular">
                          {n(Number(r.policy_count))}
                        </TableCell>
                        <TableCell className="text-center">
                          {r.has_tenant_col ? '✓' : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={failed ? 'danger' : warned ? 'warn' : 'ok'}
                            size="sm"
                          >
                            {r.verdict}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      ) : null}

      {cross ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t.testPanel.crossTenantTest}</CardTitle>
            <p className="text-sm text-muted-foreground">{t.testPanel.crossTenantHelp}</p>
          </CardHeader>
          <CardContent className="space-y-3 px-0 pb-0">
            <div className="px-5">
              {cross.isolated ? (
                <InlineNotice tone="ok" icon={CheckCircle2} title={t.testPanel.isolationOk} />
              ) : (
                <InlineNotice
                  tone="danger"
                  icon={XCircle}
                  title={t.testPanel.isolationFail}
                >
                  {n(cross.orphanRows)} rows without a tenant
                </InlineNotice>
              )}
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.superAdmin.tenantName}</TableHead>
                  <TableHead className="text-right">{t.superAdmin.productsCount}</TableHead>
                  <TableHead className="text-right">{t.customers.title}</TableHead>
                  <TableHead className="text-right">{t.nav.sales}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cross.rows.map((r) => (
                  <TableRow key={r.tenantId}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-right tabular">{n(r.products)}</TableCell>
                    <TableCell className="text-right tabular">{n(r.customers)}</TableCell>
                    <TableCell className="text-right tabular">{n(r.sales)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
