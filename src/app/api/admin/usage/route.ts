import { gt, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { families, messages, sessions, students } from '@/lib/schema';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get('key') !== process.env.ADMIN_KEY) return new Response('nope', { status: 403 });
  const since = new Date(Date.now() - 14 * 86400000);
  const rows = await db.select({
    day: sql<string>`to_char(${messages.createdAt} + interval '5.5 hours', 'YYYY-MM-DD')`,
    family: families.name,
    tokensIn: sql<number>`sum(${messages.tokensIn})`,
    tokensOut: sql<number>`sum(${messages.tokensOut})`,
    turns: sql<number>`count(*)`,
  }).from(messages)
    .innerJoin(sessions, sql`${messages.sessionId} = ${sessions.id}`)
    .innerJoin(students, sql`${sessions.studentId} = ${students.id}`)
    .innerJoin(families, sql`${students.familyId} = ${families.id}`)
    .where(gt(messages.createdAt, since))
    .groupBy(sql`1, 2`).orderBy(sql`1 desc`);
  return Response.json(rows);
}
