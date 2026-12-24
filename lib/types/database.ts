/**
 * Domain types for InvoSmart.
 *
 * `lib/types/supabase.ts` is GENERATED from the live schema — never edit it by
 * hand. Regenerate after every migration:
 *
 *   npx supabase gen types typescript --local > lib/types/supabase.ts
 *
 * This file is the hand-written layer on top: readable aliases, the shapes of
 * the jsonb-returning RPCs (which the generator can only type as `Json`), and
 * everything the rest of the app imports.
 */

import type { Database as GeneratedDatabase, Json } from './supabase';

export type Database = GeneratedDatabase;
export type { Json };

type Public = GeneratedDatabase['public'];
type TableName = keyof Public['Tables'];
type ViewName = keyof Public['Views'];

export type Tables<T extends TableName> = Public['Tables'][T]['Row'];
export type TablesInsert<T extends TableName> = Public['Tables'][T]['Insert'];
export type TablesUpdate<T extends TableName> = Public['Tables'][T]['Update'];
export type Views<V extends ViewName> = Public['Views'][V]['Row'];
export type Enums<E extends keyof Public['Enums']> = Public['Enums'][E];

/* ------------------------------------------------------------------ enums */

export type BusinessType = Enums<'business_type'>;
export type UserRole = Enums<'user_role'>;
export type SubscriptionStatus = Enums<'subscription_status'>;
export type AddonStatus = Enums<'addon_status'>;
export type LocationKind = Enums<'location_kind'>;
export type ProductKind = Enums<'product_kind'>;
export type MovementType = Enums<'movement_type'>;
export type VendorOrderStatus = Enums<'vendor_order_status'>;
export type PaymentStatus = Enums<'payment_status'>;
export type DocStatus = Enums<'doc_status'>;
export type OcrStatus = Enums<'ocr_status'>;
export type SaleType = Enums<'sale_type'>;
export type SaleChannel = Enums<'sale_channel'>;
export type PaymentMethod = Enums<'payment_method'>;
export type SaleStatus = Enums<'sale_status'>;
export type BakiTxnType = Enums<'baki_txn_type'>;
export type NotifyChannel = Enums<'notify_channel'>;
export type NotifyStatus = Enums<'notify_status'>;
export type RestoOrderStatus = Enums<'resto_order_status'>;
export type RestoOrderType = Enums<'resto_order_type'>;
export type RestoItemStatus = Enums<'resto_item_status'>;
export type TableStatus = Enums<'table_status'>;
export type AlertType = Enums<'alert_type'>;
export type AlertSeverity = Enums<'alert_severity'>;

// Keep in sync with LOCALE_META in lib/i18n/locales.ts and the
// profiles_locale_check / tenants_locale_check constraints (migration 0016).
export type Locale = 'en' | 'bn' | 'hi' | 'ur' | 'ar' | 'ne';

/* ----------------------------------------------------------------- tables */

export type Plan = Tables<'plans'>;
export type Addon = Tables<'addons'>;
export type PlatformSetting = Tables<'platform_settings'>;
export type Tenant = Tables<'tenants'>;
export type TenantSettings = Tables<'tenant_settings'>;
export type Profile = Tables<'profiles'>;
export type TenantAddon = Tables<'tenant_addons'>;
export type TenantFeatureFlag = Tables<'tenant_feature_flags'>;
export type DemoAccount = Tables<'demo_accounts'>;
export type AuditLog = Tables<'audit_logs'>;
export type LocationRow = Tables<'locations'>;
export type Unit = Tables<'units'>;
export type Category = Tables<'categories'>;
export type Product = Tables<'products'>;
export type StockBatch = Tables<'stock_batches'>;
export type StockMovement = Tables<'stock_movements'>;
export type Alert = Tables<'alerts'>;
export type Vendor = Tables<'vendors'>;
export type OcrDocument = Tables<'ocr_documents'>;
export type VendorOrder = Tables<'vendor_orders'>;
export type VendorOrderItem = Tables<'vendor_order_items'>;
export type PurchaseInvoice = Tables<'purchase_invoices'>;
export type PurchaseInvoiceItem = Tables<'purchase_invoice_items'>;
export type VendorPayment = Tables<'vendor_payments'>;
export type Customer = Tables<'customers'>;
export type Sale = Tables<'sales'>;
export type SaleItem = Tables<'sale_items'>;
export type BakiTransaction = Tables<'baki_transactions'>;
export type BakiReminder = Tables<'baki_reminders'>;
export type NotificationTemplate = Tables<'notification_templates'>;
export type Recipe = Tables<'recipes'>;
export type RecipeIngredient = Tables<'recipe_ingredients'>;
export type RestaurantTable = Tables<'restaurant_tables'>;
export type RestaurantOrder = Tables<'restaurant_orders'>;
export type RestaurantOrderItem = Tables<'restaurant_order_items'>;
export type Employee = Tables<'employees'>;
export type ExpenseCategory = Tables<'expense_categories'>;
export type Expense = Tables<'expenses'>;

export type ProductInsert = TablesInsert<'products'>;
export type CustomerInsert = TablesInsert<'customers'>;
export type SaleInsert = TablesInsert<'sales'>;
export type SaleItemInsert = TablesInsert<'sale_items'>;
export type BakiTransactionInsert = TablesInsert<'baki_transactions'>;
export type StockBatchInsert = TablesInsert<'stock_batches'>;
export type VendorInsert = TablesInsert<'vendors'>;
export type EmployeeInsert = TablesInsert<'employees'>;
export type EmployeeUpdate = TablesUpdate<'employees'>;
export type ExpenseInsert = TablesInsert<'expenses'>;
export type ExpenseUpdate = TablesUpdate<'expenses'>;
export type ExpenseCategoryInsert = TablesInsert<'expense_categories'>;

export type EmploymentType = Enums<'employment_type'>;
export type SalaryCycle = Enums<'salary_cycle'>;

/**
 * Capability keys. Mirrors app.default_permissions() in migration 0018 — the
 * database is the source of truth, and RLS enforces the ones that matter
 * (employees.*, expenses.*). The rest shape the UI.
 */
export const PERMISSION_KEYS = [
  'pos.sell', 'pos.discount', 'pos.void',
  'inventory.view', 'inventory.edit', 'inventory.adjust',
  'purchase.receive', 'purchase.scan',
  'baki.view', 'baki.collect', 'baki.waive',
  'customers.manage', 'vendors.manage',
  'reports.view', 'reports.pnl',
  'expenses.view', 'expenses.manage',
  'employees.manage', 'settings.manage',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type Permissions = Partial<Record<PermissionKey, boolean>>;

/* ------------------------------------------------------------------ views */

export type VExpenseSummary = Views<'v_expense_summary'>;
export type VProductStock = Views<'v_product_stock'>;
export type VExpiryWatch = Views<'v_expiry_watch'>;
export type VReorderList = Views<'v_reorder_list'>;
export type VDeadStock = Views<'v_dead_stock'>;
export type VBakiAging = Views<'v_baki_aging'>;
export type VBakiCollectionDaily = Views<'v_baki_collection_daily'>;
export type VSalesDaily = Views<'v_sales_daily'>;
export type VPnlMonthly = Views<'v_pnl_monthly'>;
export type VTopProducts = Views<'v_top_products'>;
export type VSalesByStaff = Views<'v_sales_by_staff'>;
export type VPurchaseSummary = Views<'v_purchase_summary'>;
export type VMenuAvailability = Views<'v_menu_availability'>;

/* ------------------------------------------------- RPC payloads (jsonb) --
 * The generator can only see `Json` for a function that returns jsonb, so the
 * real shapes are declared here. They mirror public.dashboard_summary() and
 * public.platform_metrics() in migrations 0008.
 * ----------------------------------------------------------------------- */

export type DashboardSummary = {
  inventory: {
    total_skus: number;
    stock_value_cost: number;
    stock_value_retail: number;
    low_stock_count: number;
    out_of_stock_count: number;
    expired_qty: number;
  } | null;
  expiry: {
    expired: number;
    days_30: number;
    days_60: number;
    days_90: number;
    value_at_risk: number;
  } | null;
  today: {
    invoice_count: number;
    gross_sales: number;
    gross_profit: number;
    cash_collected: number;
    credit_given: number;
    avg_basket: number;
  } | null;
  month: {
    revenue_net: number;
    cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
    invoice_count: number;
  } | null;
  baki: {
    total_receivable: number;
    customer_count: number;
    bucket_0_30: number;
    bucket_31_60: number;
    bucket_61_90: number;
    bucket_90_plus: number;
    overdue_count: number;
  } | null;
  baki_today: {
    collected: number;
    new_credit: number;
    payment_count: number;
  } | null;
  alerts: {
    total: number;
    critical: number;
    warning: number;
    unread: number;
  } | null;
  vendors: { total_due: number; vendor_count: number } | null;
};

export type PlatformMetrics = {
  tenants: {
    total: number;
    active: number;
    trialing: number;
    paid: number;
    demo: number;
    by_type: { grocery: number; pharmacy: number; restaurant: number };
    trial_expiring_7d: number;
  };
  users: { total: number; active: number; active_7d: number };
  gmv: { all_time: number; this_month: number; today: number; invoice_count: number };
  baki: { outstanding: number; customers_with_due: number; total_customers: number };
  baki_volume: { credit_issued: number; collected: number; txn_count: number };
  addons: Array<{
    code: string;
    name: string;
    price_bdt: number;
    pending: number;
    active: number;
    mrr_bdt: number;
  }>;
  plans: Array<{
    code: string;
    name: string;
    price_bdt: number;
    is_public: boolean;
    is_active: boolean;
    tenant_count: number;
  }>;
  notifications: {
    sent: number;
    preview_only: number;
    blocked_unpaid: number;
    failed: number;
  };
  ocr: { total: number; parsed: number; failed: number };
};

export type PlatformTenantRow = Public['Functions']['platform_tenants']['Returns'][number];
export type RlsIsolationRow = Public['Functions']['rls_isolation_report']['Returns'][number];
export type FefoAllocation = Public['Functions']['fefo_allocate']['Returns'][number];

/* --------------------------------------------------- OCR parse structures */

/** One line as the AI/OCR pass read it, before the user fills the gaps. */
export type OcrLine = {
  raw_name: string;
  product_name?: string | null;
  pack_size?: string | null;
  qty?: number | null;
  free_qty?: number | null;
  unit_cost?: number | null;
  mrp?: number | null;
  sell_price?: number | null;
  batch_no?: string | null;
  lot_no?: string | null;
  mfg_date?: string | null;
  exp_date?: string | null;
  line_total?: number | null;
  confidence?: number | null;
  /** Keys the scanner could not read — these render amber in the review grid. */
  missing_fields: string[];
};

export type OcrParseResult = {
  vendor: {
    name?: string | null;
    phone?: string | null;
    order_no?: string | null;
  };
  invoice: {
    no?: string | null;
    date?: string | null;
    subtotal?: number | null;
    discount?: number | null;
    tax?: number | null;
    total?: number | null;
  };
  items: OcrLine[];
  provider: string;
  model?: string | null;
  confidence: number;
  raw_text?: string | null;
  warnings?: string[];
};
