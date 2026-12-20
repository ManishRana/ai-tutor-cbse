import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { sessions, students } from '@/lib/schema';
import { getSession } from '@/lib/session';
import { finalizeSession } from '@/lib/finalize';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) return new Response('unauthorized', { status: 401 });
  const { sessionId } = await req.json().catch(() => ({}));
  const row = await db.query.sessions.findFirst({ where: eq(sessions.id, Number(sessionId)) });
  if (!row) return new Response('not found', { status: 404 });
  const student = await db.query.students.findFirst({ where: eq(students.id, row.studentId) });
  if (!student || student.familyId !== sess.familyId) return new Response('forbidden', { status: 403 });
  if (row.endedAt) return Response.json({ ok: true, already: true });
  await finalizeSession(row.id, student.id, new Date());
  return Response.json({ ok: true });
}
