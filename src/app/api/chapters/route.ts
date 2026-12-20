import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { corpus } from '@/lib/schema';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!(await getSession())) return new Response('unauthorized', { status: 401 });
  const subject = new URL(req.url).searchParams.get('subject') ?? 'maths';
  const rows = await db.query.corpus.findMany({
    where: eq(corpus.subject, subject),
    columns: { chapter: true, title: true },
  });
  const unique = [...new Map(rows.map(r => [r.chapter, r])).values()];
  return Response.json(unique.sort((a, b) => a.chapter.localeCompare(b.chapter)));
}
