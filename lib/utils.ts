import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/* ------------------------------------------------------------------ money */

/** Formats BDT for display. Server-safe (no locale context needed). */
export function formatMoney(value: number | null | undefined, locale = 'en-US'): string {
  const n = Number(value ?? 0);
  return `৳${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0)}`;
}

export function formatNumber(
  value: number | null | undefined,
  locale = 'en-US',
  opts?: Intl.NumberFormatOptions,
): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(locale, opts).format(Number.isFinite(n) ? n : 0);
}

/** Trims trailing zeros so 2.500 shows as 2.5 and 3.000 as 3. */
export function formatQty(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 1000) / 1000);
}

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/* ------------------------------------------------------------------- dates */

export function formatDate(
  value: string | Date | null | undefined,
  locale = 'en-GB',
): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale = 'en-GB',
): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}, ${d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
}

export function daysUntil(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function daysSince(value: string | Date | null | undefined): number | null {
  const d = daysUntil(value);
  return d === null ? null : -d;
}

export function toDateInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ expiry */

export type ExpiryBucket = 'expired' | 'critical_30' | 'warning_60' | 'notice_90' | 'ok';

/**
 * The single source of truth for expiry colour coding in the UI.
 * Mirrors the SQL buckets in v_expiry_watch:
 *   expired -> Rose, 30 days -> Rose, 60 days -> Amber, 90 days -> Yellow.
 */
export function expiryBucket(expDate: string | Date | null | undefined): ExpiryBucket {
  const days = daysUntil(expDate);
  if (days === null) return 'ok';
  if (days < 0) return 'expired';
  if (days <= 30) return 'critical_30';
  if (days <= 60) return 'warning_60';
  if (days <= 90) return 'notice_90';
  return 'ok';
}

export const EXPIRY_STYLES: Record<
  ExpiryBucket,
  { badge: string; dot: string; row: string; text: string }
> = {
  expired: {
    badge: 'bg-danger-soft text-danger-fg border-danger-border',
    dot: 'bg-danger',
    row: 'bg-danger-soft/60',
    text: 'text-danger',
  },
  critical_30: {
    badge: 'bg-danger-soft text-danger-fg border-danger-border',
    dot: 'bg-danger',
    row: 'bg-danger-soft/40',
    text: 'text-danger',
  },
  warning_60: {
    badge: 'bg-warn-soft text-warn-fg border-warn-border',
    dot: 'bg-warn',
    row: 'bg-warn-soft/40',
    text: 'text-warn-fg',
  },
  notice_90: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-400',
    row: 'bg-amber-50/40',
    text: 'text-amber-700',
  },
  ok: {
    badge: 'bg-ok-soft text-ok-fg border-ok-border',
    dot: 'bg-ok',
    row: '',
    text: 'text-ok-fg',
  },
};

/* ------------------------------------------------------------------ misc */

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9ঀ-৿\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  // A purely Bangla name slugifies to nothing useful; fall back to a stable id.
  return base && /[a-z0-9]/.test(base) ? base : `shop-${Math.random().toString(36).slice(2, 8)}`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

/** Builds a readable SKU from a product name, e.g. "Napa 500mg" -> "NAP-500". */
export function suggestSku(name: string, prefix = ''): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const head = (words[0] ?? 'ITEM').slice(0, 4).toUpperCase();
  const num = cleaned.match(/\d+/)?.[0] ?? Math.floor(Math.random() * 900 + 100).toString();
  return [prefix, head, num].filter(Boolean).join('-');
}

export function truncate(text: string, max = 48): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Escapes a value for CSV export. */
function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Array<Record<string, unknown>>, headers?: string[]): string {
  if (rows.length === 0) return '';
  const cols = headers ?? Object.keys(rows[0]);
  const lines = [cols.join(',')];
  for (const row of rows) {
    lines.push(cols.map((c) => csvCell(row[c])).join(','));
  }
  return lines.join('\n');
}

export function downloadCsv(filename: string, csv: string) {
  // BOM so Excel opens Bangla text correctly.
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Maps a Postgres error raised by our triggers onto a dictionary key, so the
 * user sees a translated sentence rather than a raw SQL exception.
 */
export function mapDbError(message: string | null | undefined): string {
  const m = message ?? '';
  if (m.includes('EXPIRED_STOCK')) return 'expiredStock';
  if (m.includes('FEFO_VIOLATION')) return 'fefoViolation';
  if (m.includes('INSUFFICIENT_STOCK') || m.includes('Out of stock')) return 'outOfStock';
  if (m.includes('CREDIT_LIMIT_EXCEEDED')) return 'creditLimit';
  if (m.includes('CREDIT_BLOCKED')) return 'creditBlocked';
  if (m.includes('OUT_OF_STOCK_DISH') || m.includes('MENU_UNAVAILABLE')) {
    return 'dishUnavailable';
  }
  return 'generic';
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
