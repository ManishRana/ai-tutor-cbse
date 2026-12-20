import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { eq, lt } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ttsCache } from '@/lib/schema';
import { getSession } from '@/lib/session';
import { textToSpeech, TTS_MODEL, TTS_SPEAKER, TTS_CODEC, TTS_MIME } from '@/lib/sarvam';
import { englishNumbersToWords } from '@/lib/speakable';

export const runtime = 'nodejs';
export const maxDuration = 30;

// The cache makes replays instant; a clip nobody has asked for in two weeks
// is just storage (~100 KB each), so old ones are swept out occasionally.
const CACHE_DAYS = 14;
const PRUNE_ONE_IN = 25;

export async function POST(req: Request) {
  if (!(await getSession())) return new Response('unauthorized', { status: 401 });
  const { text } = await req.json().catch(() => ({}));
  if (typeof text !== 'string' || !text.trim()) return new Response('no text', { status: 400 });
  // Pure-English text gets the English voice so numbers aren't read in Hindi;
  // any Devanagari means hi-IN (Bulbul code-switches the English parts fine).
  const lang: 'hi-IN' | 'en-IN' = /[ऀ-ॿ]/.test(text) ? 'hi-IN' : 'en-IN';
  // Mixed message under hi-IN: spell out numbers on the English lines as
  // English words so only genuinely-Hindi sentences get Hindi numbers.
  const speakText = lang === 'hi-IN' ? englishNumbersToWords(text) : text;
  // Cache key is versioned by voice config and codec so an old entry can't serve the wrong voice or format.
  const hash = createHash('sha256').update(`${TTS_MODEL}|${TTS_SPEAKER}|${TTS_CODEC}|${lang}|${speakText}`).digest('hex');
  const hit = await db.query.ttsCache.findFirst({ where: eq(ttsCache.hash, hash) });
  if (hit) return Response.json({ audio: hit.audioB64, mime: TTS_MIME, cached: true });
  try {
    const audio = await textToSpeech(speakText, lang);
    await db.insert(ttsCache).values({ hash, audioB64: audio }).onConflictDoNothing();
    if (Math.random() < 1 / PRUNE_ONE_IN) {
      after(() => db.delete(ttsCache).where(lt(ttsCache.createdAt, new Date(Date.now() - CACHE_DAYS * 86400000))));
    }
    return Response.json({ audio, mime: TTS_MIME, cached: false });
  } catch (e) { console.error(e); return Response.json({ error: 'tts_failed' }, { status: 502 }); }
}
