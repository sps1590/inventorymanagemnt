import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const Body = z.object({ locale: z.enum(['en', 'bn']) });

/**
 * Persists the language choice to the signed-in user's profile so it follows
 * them to any device. The cookie set by the client is what the next SSR pass
 * reads; this is the durable copy.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid locale' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Signing out mid-switch is not an error: the cookie already did the work.
  if (!user) return NextResponse.json({ ok: true, persisted: false });

  const { error } = await supabase
    .from('profiles')
    .update({ locale: parsed.data.locale })
    .eq('id', user.id);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, persisted: true });
}
