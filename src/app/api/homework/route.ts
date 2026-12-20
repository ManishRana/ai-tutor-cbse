import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { students, uploads } from '@/lib/schema';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_BYTES = 3_500_000; // compressed client-side; hard cap under Vercel's body limit

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) return new Response('unauthorized', { status: 401 });
  const student = await db.query.students.findFirst({ where: eq(students.familyId, sess.familyId) });
  if (!student) return new Response('no student', { status: 400 });
  const form = await req.formData();
  const file = form.get('photo');
  if (!(file instanceof Blob)) return new Response('no photo', { status: 400 });
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return new Response('not an image', { status: 415 });
  if (file.size > MAX_BYTES) return new Response('too large', { status: 413 });
  const dataB64 = Buffer.from(await file.arrayBuffer()).toString('base64');
  const [row] = await db.insert(uploads)
    .values({ studentId: student.id, mime: file.type, dataB64 }).returning();
  return Response.json({ id: row.id });
}
