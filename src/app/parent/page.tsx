import { desc, eq, gt, and, sql } from 'drizzle-orm';
import Link from 'next/link';
import { after } from 'next/server';
import { db } from '@/lib/db';
import { sessions, students, studentMemory, uploads } from '@/lib/schema';
import { getSession } from '@/lib/session';
import { istDayStart } from '@/lib/budget';
import { streakFrom } from '@/lib/streak';
import { SUBJECTS, isSubject } from '@/lib/subjects';
import { finalizeStale } from '@/lib/finalize';
import PinForm from './PinForm';

export const dynamic = 'force-dynamic';

export default async function Parent() {
  const sess = await getSession();
  if (!sess) return <PinForm needCode />;
  if (!sess.parent) return <PinForm />;
  const student = await db.query.students.findFirst({ where: eq(students.familyId, sess.familyId) });
  if (!student) return <PinForm needCode />;
  // Close sessions whose end signal was lost so flags and memory are current:
  // wait for the oldest one (usually the only one), finish any backlog after.
  await finalizeStale(student.id, 1);
  after(() => finalizeStale(student.id));
  const weekAgo = new Date(istDayStart().getTime() - 6 * 86400000);
  const recent = await db.query.sessions.findMany({
    where: and(eq(sessions.studentId, student.id), gt(sessions.startedAt, weekAgo)),
    orderBy: desc(sessions.startedAt),
  });
  const [{ mins }] = await db.select({ mins: sql<number>`coalesce(sum(extract(epoch from (coalesce(ended_at, started_at + interval '10 min') - started_at)) / 60), 0)` })
    .from(sessions).where(and(eq(sessions.studentId, student.id), gt(sessions.startedAt, weekAgo)));
  const all = await db.query.sessions.findMany({ where: eq(sessions.studentId, student.id), columns: { startedAt: true } });
  const mems = await db.query.studentMemory.findMany({
    where: eq(studentMemory.studentId, student.id), orderBy: desc(studentMemory.updatedAt),
  });
  const photos = await db.query.uploads.findMany({
    where: eq(uploads.studentId, student.id),
    orderBy: desc(uploads.createdAt),
    columns: { id: true, createdAt: true },
    limit: 24,
  });
  const flagged = recent.filter(s => s.flag);
  return (
    <main className="min-h-dvh bg-[#EEF4FF] text-[#1E2A4A] p-6 max-w-lg mx-auto space-y-6">
      <h1 className="text-3xl font-bold font-display">{student.name} — this week</h1>
      {flagged.length > 0 && (
        <a href={`/parent/s/${flagged[0].id}`}
          className="block bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 text-amber-900 hover:bg-amber-100">
          <span className="font-semibold font-display">
            ⚑ {flagged.length === 1 ? '1 session' : `${flagged.length} sessions`} worth a look this week
          </span>
          <span className="block text-sm mt-1">{flagged[0].flag}</span>
        </a>
      )}
      <div className="grid grid-cols-3 gap-3 text-center font-display">
        {[[`${Math.round(Number(mins))}m`, 'studied'], [String(recent.length), 'sessions'], [`🔥 ${streakFrom(all.map(s => s.startedAt))}`, 'streak']]
          .map(([v, l]) => <div key={l} className="bg-white rounded-2xl p-4 shadow-md shadow-blue-900/5"><div className="text-2xl font-bold">{v}</div><div className="text-sm text-[#5A6B94]">{l}</div></div>)}
      </div>
      <section className="space-y-3">
        <h2 className="font-semibold font-display text-lg">Learning</h2>
        {mems.length === 0 && <p className="text-[#5A6B94]">Nothing yet — it fills in after the first lesson.</p>}
        {mems.map(m => (
          <div key={m.subject} className="bg-white rounded-2xl p-5 shadow-md shadow-blue-900/5 space-y-2">
            <h3 className="font-semibold font-display">
              {isSubject(m.subject) ? `${SUBJECTS[m.subject].emoji} ${SUBJECTS[m.subject].title}` : m.subject}
            </h3>
            <p>💪 Strong: {m.strongTopics.join(', ') || '—'}</p>
            <p>🎯 Working on: {m.weakTopics.join(', ') || '—'}</p>
            {m.vocabLearned.length > 0 && <p>🆕 New words: {m.vocabLearned.slice(-10).join(', ')}</p>}
            {m.summary && <p className="text-sm text-[#5A6B94]">{m.summary}</p>}
          </div>
        ))}
      </section>
      <section className="bg-white rounded-2xl p-5 shadow-md shadow-blue-900/5">
        <h2 className="font-semibold font-display text-lg mb-2">Recent sessions</h2>
        {recent.length === 0 && <p className="text-[#5A6B94]">None yet this week.</p>}
        {recent.map(s => (
          <Link key={s.id} href={`/parent/s/${s.id}`}
            className="block py-2.5 border-b border-[#E3EDFF] last:border-0 text-blue-700 hover:text-blue-500">
            {isSubject(s.subject) ? `${SUBJECTS[s.subject].emoji} ${SUBJECTS[s.subject].title}` : s.subject} — {s.startedAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}
            {s.flag && <span className="ml-2 text-xs font-semibold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">⚑ worth a look</span>}
          </Link>
        ))}
      </section>
      <section className="bg-white rounded-2xl p-5 shadow-md shadow-blue-900/5">
        <h2 className="font-semibold font-display text-lg mb-2">Homework photos</h2>
        {photos.length === 0 && <p className="text-[#5A6B94]">No photos yet. {student.name} can tap 📷 in chat to snap homework.</p>}
        <div className="grid grid-cols-3 gap-2">
          {photos.map(p => (
            <a key={p.id} href={`/api/upload?id=${p.id}`} target="_blank" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/upload?id=${p.id}`} alt="homework photo"
                   className="w-full h-24 object-cover rounded-xl border border-[#D6E3FF]" loading="lazy" />
              <div className="text-[10px] text-[#5A6B94] mt-0.5">
                {p.createdAt.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })}
              </div>
            </a>
          ))}
        </div>
      </section>
      {process.env.FEEDBACK_URL && (
        <a className="block text-center bg-green-600 text-white rounded-2xl p-3.5 font-semibold font-display shadow-md shadow-green-700/15"
           href={process.env.FEEDBACK_URL}>Share feedback</a>
      )}
    </main>
  );
}
