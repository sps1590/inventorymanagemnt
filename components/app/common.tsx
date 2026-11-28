'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Inbox, Lock, TrendingDown, TrendingUp } from 'lucide-react';
import { cn, EXPIRY_STYLES, expiryBucket, daysUntil } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { dateLocale } from '@/lib/i18n/locales';

/* ------------------------------------------------------------- PageHeader */

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/* --------------------------------------------------------------- StatTile */

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  trend,
  href,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'ok' | 'warn' | 'danger' | 'info';
  trend?: number | null;
  href?: string;
}) {
  const toneRing: Record<string, string> = {
    default: '',
    ok: 'border-ok-border',
    warn: 'border-warn-border',
    danger: 'border-danger-border',
    info: 'border-sky-border',
  };
  const toneIcon: Record<string, string> = {
    default: 'bg-muted text-muted-foreground',
    ok: 'bg-ok-soft text-ok',
    warn: 'bg-warn-soft text-warn',
    danger: 'bg-danger-soft text-danger',
    info: 'bg-sky-soft text-sky',
  };

  const body = (
    <div className={cn('stat-tile h-full', toneRing[tone])}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="stat-label truncate">{label}</p>
          <p className="stat-value truncate">{value}</p>
          {hint ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        {Icon ? (
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg',
              toneIcon[tone],
            )}
          >
            <Icon className="size-4.5" aria-hidden />
          </span>
        ) : null}
      </div>
      {typeof trend === 'number' ? (
        <p
          className={cn(
            'mt-2 inline-flex items-center gap-1 text-xs font-medium',
            trend >= 0 ? 'text-ok-fg' : 'text-danger-fg',
          )}
        >
          {trend >= 0 ? (
            <TrendingUp className="size-3.5" />
          ) : (
            <TrendingDown className="size-3.5" />
          )}
          {Math.abs(trend).toFixed(1)}%
        </p>
      ) : null}
    </div>
  );

  return href ? (
    <Link href={href} className="block focus-visible:rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

/* ------------------------------------------------------------- EmptyState */

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed',
        'border-border bg-background/60 px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-6" aria-hidden />
      </span>
      <div>
        <p className="font-medium">{title}</p>
        {description ? (
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------ ExpiryBadge */

export function ExpiryBadge({
  expDate,
  showDate = true,
}: {
  expDate: string | null | undefined;
  showDate?: boolean;
}) {
  const { t, locale, n } = useI18n();
  if (!expDate) return <span className="text-muted-foreground">—</span>;

  const bucket = expiryBucket(expDate);
  const days = daysUntil(expDate) ?? 0;
  const styles = EXPIRY_STYLES[bucket];

  const label =
    bucket === 'expired'
      ? t.alerts.expiredAlert
      : `${n(days)} ${t.common.days}`;

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium',
          styles.badge,
        )}
      >
        <span className={cn('size-1.5 rounded-full', styles.dot)} aria-hidden />
        {label}
      </span>
      {showDate ? (
        <span className="text-xs text-muted-foreground tabular">
          {new Date(expDate).toLocaleDateString(dateLocale(locale), {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </span>
      ) : null}
    </span>
  );
}

/* --------------------------------------------------------- StockStatusDot */

export function StockBadge({
  status,
  qty,
  unit,
}: {
  status: 'ok' | 'low' | 'out_of_stock';
  qty?: number;
  unit?: string;
}) {
  const { t, n } = useI18n();
  const variant = status === 'ok' ? 'ok' : status === 'low' ? 'warn' : 'danger';
  return (
    <Badge variant={variant} dot>
      {typeof qty === 'number' ? `${n(qty)} ${unit ?? ''}`.trim() : t.inventory.stockStatus[status]}
    </Badge>
  );
}

/* ------------------------------------------------------------ FeatureLock */

/**
 * Wraps a paid feature. Children render normally when unlocked; otherwise the
 * user sees why it is locked and what it costs — never a dead button.
 */
export function FeatureLock({
  unlocked,
  title,
  description,
  priceLabel,
  actionHref,
  actionLabel,
  children,
}: {
  unlocked: boolean;
  title: React.ReactNode;
  description?: React.ReactNode;
  priceLabel?: React.ReactNode;
  actionHref?: string;
  actionLabel?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (unlocked) return <>{children}</>;

  return (
    <Card className="border-warn-border bg-warn-soft/50 p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warn-soft text-warn">
          <Lock className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-warn-fg">{title}</p>
          {description ? (
            <p className="mt-1 text-sm text-warn-fg/90">{description}</p>
          ) : null}
          {priceLabel ? (
            <p className="mt-2 text-sm font-semibold text-warn-fg">{priceLabel}</p>
          ) : null}
          {actionHref ? (
            <Button asChild size="sm" variant="warn" className="mt-3">
              <Link href={actionHref}>{actionLabel}</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/* ----------------------------------------------------------- InlineNotice */

export function InlineNotice({
  tone = 'info',
  title,
  children,
  icon: Icon = AlertTriangle,
  className,
}: {
  tone?: 'info' | 'warn' | 'danger' | 'ok';
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  const tones = {
    info: 'border-sky-border bg-sky-soft text-sky-fg',
    warn: 'border-warn-border bg-warn-soft text-warn-fg',
    danger: 'border-danger-border bg-danger-soft text-danger-fg',
    ok: 'border-ok-border bg-ok-soft text-ok-fg',
  };

  return (
    <div className={cn('flex gap-2.5 rounded-lg border p-3 text-sm', tones[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-0.5')}>{children}</div> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Money text */

export function Money({
  value,
  className,
  colored,
}: {
  value: number | null | undefined;
  className?: string;
  colored?: boolean;
}) {
  const { money } = useI18n();
  const v = Number(value ?? 0);
  return (
    <span
      className={cn(
        'tabular',
        colored && (v > 0 ? 'text-ok-fg' : v < 0 ? 'text-danger-fg' : ''),
        className,
      )}
    >
      {money(v)}
    </span>
  );
}
