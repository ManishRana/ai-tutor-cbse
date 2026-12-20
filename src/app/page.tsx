import Link from 'next/link';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { sessions, students } from '@/lib/schema';
import { getSession } from '@/lib/session';
import { streakFrom } from '@/lib/streak';
import { SUBJECTS, SUBJECT_KEYS } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const sess = await getSession();
  if (!sess) redirect('/login');
  const student = await db.query.students.findFirst({ where: eq(students.familyId, sess.familyId) });
  if (!student) redirect('/login');
  const recent = await db.query.sessions.findMany({ where: eq(sessions.studentId, student.id), columns: { startedAt: true } });
  const streak = streakFrom(recent.map(r => r.startedAt));
  return (
    <main className="min-h-dvh bg-[#EEF4FF] text-[#1E2A4A] font-display p-6 sm:p-10 flex flex-col gap-3 sm:gap-4">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-5xl font-bold">
            Hi {student.name}! <span className="hand-wave">👋</span>
          </h1>
          <p className="mt-1 text-base sm:text-xl text-[#5A6B94]">What shall we learn today?</p>
        </div>
        <span className="shrink-0 text-base sm:text-lg font-semibold bg-white rounded-full px-4 py-2 shadow-sm">
          🔥 {streak}
        </span>
      </header>

      <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 xl:grid-cols-3 flex-1 content-center max-w-5xl w-full mx-auto">
        {SUBJECT_KEYS.map((key, i) => {
          const s = SUBJECTS[key];
          return (
            <Link key={key} href={`/chat/${key}`}
              className={`card-pop group relative overflow-hidden rounded-[2rem] bg-gradient-to-br ${s.grad} text-white p-6 sm:p-8 min-h-44 sm:min-h-56 flex flex-col justify-end shadow-xl ${s.shadow} transition-transform duration-300 hover:-translate-y-2 ${i % 2 ? 'hover:rotate-1' : 'hover:-rotate-1'} active:scale-95`}
              style={{ animationDelay: `${i * 0.09}s` }}>
              <span aria-hidden className="absolute right-2 -top-6 text-[5.5rem] sm:text-[6.5rem] font-bold text-white/10 rotate-12 select-none">{s.doodles[0]}</span>
              <span aria-hidden className="absolute right-24 bottom-2 text-[3rem] sm:text-[4rem] font-bold text-white/10 -rotate-6 select-none">{s.doodles[1]}</span>
              <span className="emoji-bob text-4xl sm:text-5xl mb-2" style={{ animationDelay: `${1.2 + i * 0.4}s` }}>{s.emoji}</span>
              <span className="text-2xl sm:text-3xl font-bold">{s.title}</span>
              <span className="text-sm text-white/85">{s.tag}</span>
              <span className="mt-3 self-start bg-white/20 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors group-hover:bg-white/30">Let's go!</span>
            </Link>
          );
        })}
      </div>

      <Link href="/parent" className="text-center text-sm text-[#5A6B94] underline underline-offset-4">For parents</Link>
    </main>
  );
}
