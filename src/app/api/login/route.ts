import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { families, events } from '@/lib/schema';
import { normalizeCode } from '@/lib/auth';
import { setSession } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const { code } = await req.json().catch(() => ({}));
  if (typeof code !== 'string') return new Response('bad request', { status: 400 });
  const norm = normalizeCode(code);
  const ip = req.headers.get('x-forwarded-for') ?? 'unknown';
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(events)
    .where(and(eq(events.type, 'login_fail'), gt(events.createdAt, tenMinAgo),
      sql`${events.data}->>'ip' = ${ip}`));
  if (Number(n) >= 8) return new Response('too many attempts', { status: 429 });

  const fam = await db.query.families.findFirst({ where: eq(families.loginCode, norm) });
  if (!fam) {
    await db.insert(events).values({ type: 'login_fail', data: { ip, code: norm } });
    return new Response('not found', { status: 404 });
  }
  await setSession({ familyId: fam.id, parent: false });
  await db.insert(events).values({ familyId: fam.id, type: 'login', data: {} });
  return Response.json({ ok: true });
}
