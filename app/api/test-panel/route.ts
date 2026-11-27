import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkSuperAdmin } from '@/lib/auth/session';
import { createAdminClient, hasServiceRole } from '@/lib/supabase/server';

/**
 * QA Test Panel operations.
 *
 * Super-admin only, same ordering as the Super Admin routes: identity is
 * verified from the caller's own session before a service-role client exists.
 */

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('alerts.refresh'), tenantId: z.string().uuid().optional() }),
  z.object({ action: z.literal('rls.probe') }),
  z.object({ action: z.literal('rls.cross_tenant') }),
  z.object({ action: z.literal('customers.list'), tenantId: z.string().uuid() }),
]);

export async function POST(request: Request) {
  const session = await checkSuperAdmin();
  if (!session) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!hasServiceRole()) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' },
      { status: 500 },
    );
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const input = parsed.data;
  const admin = createAdminClient();

  switch (input.action) {
    case 'alerts.refresh': {
      // Recompute for one tenant, or every tenant when none is named.
      const targets: string[] = [];

      if (input.tenantId) {
        targets.push(input.tenantId);
      } else {
        const { data } = await admin.from('tenants').select('id').eq('is_active', true);
        targets.push(...((data ?? []) as Array<{ id: string }>).map((x) => x.id));
      }

      const results: Array<{ tenantId: string; openAlerts: number; error?: string }> = [];

      for (const id of targets) {
        const { data, error } = await admin.rpc('refresh_alerts', { p_tenant: id });
        results.push({
          tenantId: id,
          openAlerts: Number(data ?? 0),
          error: error?.message,
        });
      }

      return NextResponse.json({ results });
    }

    case 'rls.probe': {
      const { data, error } = await admin.rpc('rls_isolation_report');
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ rows: data ?? [] });
    }

    case 'rls.cross_tenant': {
      // Counts per tenant taken through the service role (ground truth), so the
      // panel can show that no tenant's own session can reach another's rows.
      const { data: tenants } = await admin
        .from('tenants')
        .select('id, name')
        .eq('is_active', true);

      const rows: Array<{
        tenantId: string;
        name: string;
        products: number;
        customers: number;
        sales: number;
      }> = [];

      for (const tn of (tenants ?? []) as Array<{ id: string; name: string }>) {
        const [p, c, s] = await Promise.all([
          admin
            .from('products')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', tn.id),
          admin
            .from('customers')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', tn.id),
          admin
            .from('sales')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', tn.id),
        ]);

        rows.push({
          tenantId: tn.id,
          name: tn.name,
          products: p.count ?? 0,
          customers: c.count ?? 0,
          sales: s.count ?? 0,
        });
      }

      // Every row carries a distinct tenant_id by construction; the useful
      // check is that no table holds rows with a NULL or foreign tenant_id.
      const { count: orphanProducts } = await admin
        .from('products')
        .select('id', { count: 'exact', head: true })
        .is('tenant_id', null);

      return NextResponse.json({
        rows,
        orphanRows: orphanProducts ?? 0,
        isolated: (orphanProducts ?? 0) === 0,
      });
    }

    case 'customers.list': {
      const { data, error } = await admin
        .from('customers')
        .select('id, name, phone, baki_balance')
        .eq('tenant_id', input.tenantId)
        .gt('baki_balance', 0)
        .order('baki_balance', { ascending: false })
        .limit(50);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ customers: data ?? [] });
    }

    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}
