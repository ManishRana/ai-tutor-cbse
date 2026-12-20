import { db } from '../src/lib/db';
import { desc, eq, asc } from 'drizzle-orm';
import { sessions, messages, students } from '../src/lib/schema';

(async () => {
  const last = await db.query.sessions.findMany({ orderBy: desc(sessions.startedAt), limit: 3 });
  for (const s of last) {
    const st = await db.query.students.findFirst({ where: eq(students.id, s.studentId) });
    const ms = await db.query.messages.findMany({ where: eq(messages.sessionId, s.id), orderBy: asc(messages.createdAt) });
    const toks = ms.reduce((a, m) => a + (m.tokensIn ?? 0) + (m.tokensOut ?? 0), 0);
    console.log(`#${s.id} ${st?.name} ${s.subject} started=${s.startedAt.toISOString()} ended=${s.endedAt?.toISOString() ?? '-'} turns=${ms.length} tokens=${toks}`);
    for (const m of ms.filter(m => m.role === 'user')) {
      console.log(`   [user${m.uploadId ? ' +photo' : ''}${m.voiceUsed ? ' voice' : ''}] ${m.content.slice(0, 90).replace(/\n/g, ' ')}`);
    }
  }
  process.exit(0);
})();
