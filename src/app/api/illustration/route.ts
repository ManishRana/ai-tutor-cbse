import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { illustrations } from '@/lib/schema';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';

// Serves a saved drawing as an SVG image (<img> context — scripts inert).
export async function GET(req: Request) {
  if (!(await getSession())) return new Response('unauthorized', { status: 401 });
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return new Response('bad id', { status: 400 });
  const row = await db.query.illustrations.findFirst({ where: eq(illustrations.id, id) });
  if (!row) return new Response('not found', { status: 404 });
  return new Response(row.svg, {
    headers: { 'content-type': 'image/svg+xml', 'cache-control': 'private, max-age=86400' },
  });
}
