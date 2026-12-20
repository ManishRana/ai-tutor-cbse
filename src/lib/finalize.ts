import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from './db';
import { messages, sessions, studentMemory } from './schema';
import { summarizeSession } from './memory';

const STALE_MS = 30 * 60 * 1000;

// Ends one session: stamps endedAt, updates the student's learning memory and
// stores the parent flag. The conditional update claims the session, so two
// callers racing on the same session can't both summarize it.
export async function finalizeSession(sessionId: number, studentId: number, endedAt: Date): Promise<void> {
  const claimed = await db.update(sessions).set({ endedAt })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.endedAt)))
    .returning({ subject: sessions.subject });
  if (claimed.length === 0) return;
  const { subject } = claimed[0];

  const turns = await db.query.messages.findMany({
    where: eq(messages.sessionId, sessionId), orderBy: asc(messages.createdAt),
  });
  if (turns.length === 0) return;

  const transcript = turns.map(t => `${t.role}: ${t.content}`).join('\n');
  const prev = (await db.query.studentMemory.findFirst({
    where: and(eq(studentMemory.studentId, studentId), eq(studentMemory.subject, subject)),
  })) ?? null;
  const rec = await summarizeSession(transcript, prev, undefined, subject);
  const mem = { summary: rec.summary, weakTopics: rec.weakTopics, strongTopics: rec.strongTopics, vocabLearned: rec.vocabLearned, updatedAt: new Date() };
  await db.insert(studentMemory).values({ studentId, subject, ...mem })
    .onConflictDoUpdate({ target: [studentMemory.studentId, studentMemory.subject], set: mem });
  if (rec.parentFlag) await db.update(sessions).set({ flag: rec.parentFlag }).where(eq(sessions.id, sessionId));
}

// The browser's "session ended" beacon is sometimes lost (tab killed, phone
// locked), which left sessions without memory updates or flags. This closes
// any session idle for 30+ minutes, oldest first, so memory merges in order.
// endedAt is the last message time, so "minutes studied" isn't inflated.
// max caps how many summaries (~5s each) one call runs.
export async function finalizeStale(studentId: number, max = 3): Promise<void> {
  const open = await db.query.sessions.findMany({
    where: and(eq(sessions.studentId, studentId), isNull(sessions.endedAt)),
    orderBy: asc(sessions.startedAt),
  });
  let done = 0;
  for (const s of open) {
    if (done >= max) break;
    const last = await db.query.messages.findFirst({
      where: eq(messages.sessionId, s.id), orderBy: desc(messages.createdAt), columns: { createdAt: true },
    });
    const lastActive = last?.createdAt ?? s.startedAt;
    if (Date.now() - lastActive.getTime() < STALE_MS) continue;
    try {
      await finalizeSession(s.id, studentId, lastActive);
      done++;
    } catch (e) { console.error('finalize stale session failed', s.id, e); }
  }
}
