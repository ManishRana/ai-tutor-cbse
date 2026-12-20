import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { students, uploads } from '@/lib/schema';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';

// Serves a stored homework photo to its own family (child or parent view).
export async function GET(req: Request) {
  const sess = await getSession();
  if (!sess) return new Response('unauthorized', { status: 401 });
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return new Response('bad id', { status: 400 });
  const row = await db.query.uploads.findFirst({ where: eq(uploads.id, id) });
  if (!row) return new Response('not found', { status: 404 });
  const student = await db.query.students.findFirst({ where: eq(students.id, row.studentId) });
  if (!student || student.familyId !== sess.familyId) return new Response('forbidden', { status: 403 });
  return new Response(Buffer.from(row.dataB64, 'base64'), {
    headers: { 'content-type': row.mime, 'cache-control': 'private, max-age=86400' },
  });
}
