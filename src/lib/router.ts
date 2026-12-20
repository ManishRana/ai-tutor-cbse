import Anthropic from '@anthropic-ai/sdk';
import { KLASS } from './course';

// One-line topic hints per NCERT Maths Mela chapter — used both in the
// router prompt and in the book index shown to the tutor.
export const CHAPTER_HINTS: Record<string, string> = {
  ch01: 'large numbers, reading and comparing big numbers, travel distances',
  ch02: 'fractions, equal parts, comparing and simplifying fractions',
  ch03: 'angles, turns, rotations, right angles',
  ch04: 'adding and subtracting large numbers, estimation, money on a trip',
  ch05: 'measuring length and distance, km, metres, cm',
  ch06: 'multiplication, word problems with milk, litres, daily totals',
  ch07: 'shapes, patterns, tiling, 2D figures',
  ch08: 'weight (kg, g) and capacity (litres, mL), measuring jars and scales',
  ch09: 'division, equal groups, sharing, multiplication facts',
  ch10: 'symmetry, mirror images, symmetrical designs',
  ch11: 'square grids, quilt patterns, halves of squares',
  ch12: 'time, seconds, minutes, reading clocks and timing',
  ch13: 'number line jumps, skip counting, multiples',
  ch14: 'maps, directions, north south east west, locations',
  ch15: 'data, pictographs, tally marks, reading charts',
};

type CreateFn = (req: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>;

// Picks which textbook chapter a question belongs to (or null = general).
// A fast Haiku call; any failure means "general" so chat never blocks on it.
export async function routeChapter(
  question: string,
  index: { chapter: string; title: string }[],
  create?: CreateFn,
  subject = 'maths',
): Promise<string | null> {
  if (index.length === 0) return null;
  const call: CreateFn = create ?? ((req) => new Anthropic().messages.create(req));
  // topic hints exist only for the maths book; other books' titles speak for themselves
  const hint = (ch: string) => (subject === 'maths' && CHAPTER_HINTS[ch] ? ' — ' + CHAPTER_HINTS[ch] : '');
  const listing = index.map(c => `${c.chapter}: ${c.title}${hint(c.chapter)}`).join('\n');
  try {
    const res = await call({
      model: 'claude-haiku-4-5', max_tokens: 10,
      messages: [{
        role: 'user',
        content: `A Class ${KLASS} student asked their ${subject} tutor:\n"${question.slice(0, 500)}"\n\nTextbook chapters:\n${listing}\n\nReply with ONLY the single best chapter key (like ch02), or GENERAL if no specific chapter fits.`,
      }],
    });
    const text = res.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('');
    const key = text.match(/ch\d{2}/i)?.[0]?.toLowerCase() ?? null;
    return key && index.some(c => c.chapter === key) ? key : null;
  } catch (e) {
    console.error('chapter routing failed', e);
    return null;
  }
}
