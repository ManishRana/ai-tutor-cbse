import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from './db';
import { messages, sessions, students } from './schema';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDayStart(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}

export function overBudget(tokensUsed: number): boolean {
  return tokensUsed > Number(process.env.DAILY_TOKEN_BUDGET ?? 150000);
}

export async function tokensUsedToday(familyId: number): Promise<number> {
  const [{ total }] = await db
    .select({ total: sql<number>`coalesce(sum(${messages.tokensIn} + ${messages.tokensOut}), 0)` })
    .from(messages)
    .innerJoin(sessions, eq(messages.sessionId, sessions.id))
    .innerJoin(students, eq(sessions.studentId, students.id))
    .where(and(eq(students.familyId, familyId), gt(messages.createdAt, istDayStart())));
  return Number(total);
}
