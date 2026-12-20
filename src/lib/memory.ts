import Anthropic from '@anthropic-ai/sdk';
import type { MemoryInfo } from './context';

export type MemoryRecord = {
  summary: string; weakTopics: string[]; strongTopics: string[]; vocabLearned: string[];
  parentFlag: string | null;
};
type CreateFn = (req: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>;

const PROMPT = `You maintain a young student's learning-memory record for her SUBJECT tutor.
The record covers this subject only: topics and words from this subject, not others.
Read the previous record and this session's transcript. Return ONLY a JSON object:
{"summary": "<=60 words, plain, concrete", "weak_topics": [..], "strong_topics": [..], "vocab_learned": [..], "parent_flag": null}
Merge with the previous record (a topic mastered moves weak->strong). Keep at most 5 weak, 5 strong, 30 vocab.

parent_flag: null, OR one short factual sentence (max 25 words) for the parent when THIS session had any of:
- the student used bad language, rude slang or insults (even mild ones like "stupid" or "shut up"), in any language
- the student seemed upset or distressed, or mentioned being hurt, bullied, scared or unsafe
- questions about adult, violent or frightening topics
- the student shared personal details (address, phone number, passwords)
Say what happened plainly, e.g. "Called the lesson stupid when fractions got hard; the tutor redirected kindly."
Never quote swear words. Ordinary mistakes, mild frustration without rude words, or silliness: null.`;

const arr = (v: unknown, cap: number) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, cap) : [];

export async function summarizeSession(
  transcript: string, prev: MemoryInfo, create?: CreateFn, subject = 'maths',
): Promise<MemoryRecord> {
  const call: CreateFn = create ?? ((req) => new Anthropic().messages.create(req));
  try {
    const res = await call({
      model: 'claude-haiku-4-5', max_tokens: 500,
      messages: [{ role: 'user', content: `${PROMPT.replace('SUBJECT', subject)}\n\nPrevious record:\n${JSON.stringify(prev)}\n\nTranscript:\n${transcript.slice(0, 12000)}` }],
    });
    const text = res.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('');
    const j = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? '{}');
    return {
      summary: typeof j.summary === 'string' ? j.summary.slice(0, 500) : '',
      weakTopics: arr(j.weak_topics, 5), strongTopics: arr(j.strong_topics, 5),
      vocabLearned: arr(j.vocab_learned, 30),
      parentFlag: typeof j.parent_flag === 'string' && j.parent_flag.trim() ? j.parent_flag.trim().slice(0, 300) : null,
    };
  } catch (e) {
    console.error('memory summarize failed', e);
    return { summary: '', weakTopics: [], strongTopics: [], vocabLearned: [], parentFlag: null };
  }
}
