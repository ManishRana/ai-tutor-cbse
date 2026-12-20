import { asc, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { db } from '@/lib/db';
import { messages, sessions, students } from '@/lib/schema';
import { getSession } from '@/lib/session';
import { SUBJECTS, isSubject } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

// Same rendering the child sees: svg fences become inert <img> drawings,
// [[draw:N]] markers become library illustrations.
const mdComponents = {
  code(props: React.HTMLAttributes<HTMLElement> & { className?: string }) {
    const { className, children } = props;
    const txt = String(children ?? '');
    if (/language-svg/.test(className ?? '') && txt.trim().startsWith('<svg')) {
      return <img alt="drawing" className="mx-auto my-2 max-w-full max-h-48"
        src={`data:image/svg+xml;utf8,${encodeURIComponent(txt)}`} />;
    }
    return <code className={className}>{children}</code>;
  },
};
const withDrawings = (md: string) =>
  md.replace(/\[\[draw:(\d+)\]\]/g, '\n\n![drawing](/api/illustration?id=$1)\n\n');

export default async function Transcript({ params }: { params: Promise<{ id: string }> }) {
  const sess = await getSession();
  if (!sess?.parent) redirect('/parent');
  const { id } = await params;
  const row = await db.query.sessions.findFirst({ where: eq(sessions.id, Number(id)) });
  const student = row && await db.query.students.findFirst({ where: eq(students.id, row.studentId) });
  if (!row || !student || student.familyId !== sess.familyId) redirect('/parent');
  const turns = await db.query.messages.findMany({ where: eq(messages.sessionId, row.id), orderBy: asc(messages.createdAt) });
  return (
    <main className="min-h-dvh bg-[#EEF4FF] text-[#1E2A4A] p-6 max-w-lg mx-auto space-y-3">
      <h1 className="font-bold font-display text-xl">{isSubject(row.subject) ? `${SUBJECTS[row.subject].emoji} ${SUBJECTS[row.subject].title}` : row.subject} — transcript</h1>
      {row.flag && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-3 text-sm text-amber-900">
          <b>⚑ Worth a look:</b> {row.flag}
        </div>
      )}
      {turns.map(t => (
        <div key={t.id} className={`rounded-2xl p-3 text-sm ${t.role === 'user' ? 'bg-[#DCE9FF] whitespace-pre-wrap' : 'bg-white shadow-md shadow-blue-900/5'}`}>
          <b>{t.role === 'user' ? student.name : 'Tutor'}:</b>{' '}
          {t.role === 'assistant'
            ? <div className="[&_p]:my-1 [&_ul]:my-1 [&_ul]:pl-5 [&_ul]:list-disc [&_li]:my-0.5 [&_table]:my-2 [&_table]:border-collapse [&_th]:border [&_th]:border-[#BFD4FF] [&_th]:bg-[#EEF4FF] [&_th]:px-2 [&_th]:py-0.5 [&_td]:border [&_td]:border-[#D6E3FF] [&_td]:px-2 [&_td]:py-0.5 [&_img]:max-h-48 [&_img]:mx-auto">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>{withDrawings(t.content)}</ReactMarkdown>
              </div>
            : t.content}
          {t.uploadId != null && (
            <a href={`/api/upload?id=${t.uploadId}`} target="_blank" className="block mt-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/upload?id=${t.uploadId}`} alt="homework photo"
                   className="max-h-48 rounded-lg border" loading="lazy" />
            </a>
          )}
        </div>
      ))}
    </main>
  );
}
