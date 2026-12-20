import { after } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { and, inArray } from 'drizzle-orm';
import { corpus, illustrations, messages, sessions, students, studentMemory, uploads } from '@/lib/schema';
import { historyToModelMessages, type HistoryTurn } from '@/lib/vision';
import { getSession } from '@/lib/session';
import { buildSystemBlocks, MAX_HISTORY } from '@/lib/context';
import { routeChapter } from '@/lib/router';
import { isSubject } from '@/lib/subjects';
import { finalizeStale } from '@/lib/finalize';
import { overBudget, tokensUsedToday } from '@/lib/budget';

export const runtime = 'nodejs';
export const maxDuration = 60;

const KID_ERROR = '\n\nOops — I need a little rest! Please try again in a minute. 😴';
const KID_REDIRECT = "Let's stick to our studies! Which chapter shall we look at? 📚";

export async function POST(req: Request) {
  if (process.env.TUTOR_PAUSED === 'true')
    return Response.json({ error: 'paused' }, { status: 503 });
  const sess = await getSession();
  if (!sess) return new Response('unauthorized', { status: 401 });

  const body = await req.json().catch(() => null);
  const { subject, chapterFocus, voiceUsed, history, language } = body ?? {};
  if (!isSubject(String(subject)) || !Array.isArray(history) || history.length === 0)
    return new Response('bad request', { status: 400 });

  if (overBudget(await tokensUsedToday(sess.familyId)))
    return Response.json({ error: 'budget' }, { status: 429 });

  const student = await db.query.students.findFirst({ where: eq(students.familyId, sess.familyId) });
  if (!student) return new Response('no student', { status: 400 });
  const memory = (await db.query.studentMemory.findFirst({
    where: and(eq(studentMemory.studentId, student.id), eq(studentMemory.subject, subject)),
  })) ?? null;
  const allRows = await db.query.corpus.findMany({ where: eq(corpus.subject, subject) });

  // Chapter scoping: the child's chip wins; otherwise a fast model call
  // routes the question to the right chapter (null = general teaching).
  const chIndex = [...new Map(allRows.map(r => [r.chapter, { chapter: r.chapter, title: r.title }])).values()];
  let chapterKey = typeof chapterFocus === 'string' && allRows.some(r => r.chapter === chapterFocus) ? chapterFocus : null;
  if (!chapterKey && allRows.length) {
    chapterKey = await routeChapter(String(history[history.length - 1]?.content ?? ''), chIndex, undefined, subject);
  }
  const selected = chapterKey ? allRows.filter(r => r.chapter === chapterKey) : [];

  const savedDrawings = await db.query.illustrations.findMany({
    where: and(eq(illustrations.subject, subject), eq(illustrations.chapter, chapterKey ?? '')),
    columns: { id: true, concept: true },
  });

  const system = buildSystemBlocks({
    subject, index: chIndex, selected, memory, savedDrawings,
    student: { name: student.name, klass: student.klass, preferredLanguage: student.preferredLanguage },
    chapterFocus: chapterKey ?? undefined,
    language: ['english', 'hindi', 'both'].includes(language) ? language : undefined,
  });

  let sessionId: number = body.sessionId;
  if (!sessionId) {
    const [row] = await db.insert(sessions).values({ studentId: student.id, subject }).returning();
    sessionId = row.id;
    after(() => finalizeStale(student.id)); // close earlier sessions whose end beacon was lost
  }

  // homework photos referenced by this conversation — only this family's
  const turns = (history as HistoryTurn[]).slice(-MAX_HISTORY);
  const photoIds = [...new Set(turns.map(t => t.uploadId).filter((n): n is number => Number.isInteger(n)))];
  const imageMap = new Map<number, { mime: string; dataB64: string }>();
  if (photoIds.length) {
    const rows = await db.query.uploads.findMany({
      where: and(inArray(uploads.id, photoIds), eq(uploads.studentId, student.id)),
    });
    rows.forEach(r => imageMap.set(r.id, { mime: r.mime, dataB64: r.dataB64 }));
  }

  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5',
    max_tokens: 1500,
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: system as Anthropic.Beta.BetaTextBlockParam[],
    messages: historyToModelMessages(turns, imageMap),
  });

  const enc = new TextEncoder();
  const rs = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of stream) {
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta')
            controller.enqueue(enc.encode(ev.delta.text));
        }
        const final = await stream.finalMessage();
        let text = final.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('');
        if (final.stop_reason === 'refusal' && !text) {
          text = KID_REDIRECT;
          controller.enqueue(enc.encode(KID_REDIRECT));
        }
        after(async () => {
          const userTurn = turns[turns.length - 1];
          await db.insert(messages).values([
            { sessionId, role: 'user', content: String(userTurn.content), voiceUsed: !!voiceUsed,
              uploadId: imageMap.has(userTurn.uploadId ?? -1) ? userTurn.uploadId : null },
            { sessionId, role: 'assistant', content: text,
              tokensIn: final.usage.input_tokens + (final.usage.cache_read_input_tokens ?? 0),
              tokensOut: final.usage.output_tokens,
              tokensCacheRead: final.usage.cache_read_input_tokens ?? 0,
              tokensCacheWrite: final.usage.cache_creation_input_tokens ?? 0 },
          ]);
          // grow the illustration library: save new titled drawings, once per concept
          const svg = text.match(/```svg\s*([\s\S]*?)```/)?.[1]?.trim();
          const concept = svg?.match(/<title>([^<]{3,80})<\/title>/)?.[1]?.trim();
          if (svg?.startsWith('<svg') && concept) {
            const dup = savedDrawings.some(d => d.concept.toLowerCase() === concept.toLowerCase());
            if (!dup) await db.insert(illustrations).values({ subject, chapter: chapterKey ?? '', concept, svg });
          }
        });
      } catch (e) {
        console.error('chat error', e);
        controller.enqueue(enc.encode(KID_ERROR));
      }
      controller.close();
    },
  });

  return new Response(rs, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'x-session-id': String(sessionId) },
  });
}
