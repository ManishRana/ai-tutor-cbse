import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { events, families } from '@/lib/schema';
import { verifyPin } from '@/lib/auth';
import { getSession, setSession } from '@/lib/session';

export const runtime = 'nodejs';

// A 4-digit PIN is guessable without a limit. Counted per family, not per IP.
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) return new Response('login with family code first', { status: 401 });
  const { pin } = await req.json().catch(() => ({}));
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(events)
    .where(and(eq(events.type, 'parent_fail'), eq(events.familyId, sess.familyId),
      gt(events.createdAt, new Date(Date.now() - WINDOW_MS))));
  if (Number(n) >= MAX_FAILS) return new Response('too many attempts', { status: 429 });
  const fam = await db.query.families.findFirst({ where: eq(families.id, sess.familyId) });
  if (!fam || typeof pin !== 'string' || !verifyPin(pin, fam.parentPinHash)) {
    await db.insert(events).values({ familyId: sess.familyId, type: 'parent_fail', data: {} });
    return new Response('wrong PIN', { status: 403 });
  }
  await setSession({ familyId: fam.id, parent: true });
  return Response.json({ ok: true });
}
