import { SYSTEM_MD, MATH_MD, VOCAB_MD, ENGLISH_MD, HINDI_MD, EVS_MD } from '../prompts/generated';
import { CHAPTER_HINTS } from './router';
import { KLASS } from './course';
import type { Subject } from './subjects';

export const MEMORY_CHAR_CAP = 2000;
export const MAX_HISTORY = 30; // conversation turns sent per request
const SEP = '\n\n---\n\n';

export type Chapter = { chapter: string; title: string; contentMd: string };
export type ChapterRef = { chapter: string; title: string };
export type StudentInfo = { name: string; klass: string; preferredLanguage: string };
export type MemoryInfo = { summary: string; weakTopics: string[]; strongTopics: string[]; vocabLearned: string[] } | null;
export type SystemBlock = { type: 'text'; text: string; cache_control?: { type: 'ephemeral'; ttl?: '1h' } };
export type Language = 'english' | 'hindi' | 'both';

const SUBJECT_MD: Record<Subject, string> = {
  maths: MATH_MD, vocabulary: VOCAB_MD, english: ENGLISH_MD, hindi: HINDI_MD, evs: EVS_MD,
};

// Chapter-scoped context: every request carries a compact index of the whole
// book plus the FULL text of only the relevant chapter(s). The stable prefix
// is identical for every student on the same (subject, chapter), so the
// prompt cache stays warm without paying for the whole book each turn.
export function buildSystemBlocks(args: {
  subject: Subject;
  index: ChapterRef[];
  selected: Chapter[];
  student: StudentInfo; memory: MemoryInfo;
  chapterFocus?: string; language?: Language;
  savedDrawings?: { id: number; concept: string }[];
}): [SystemBlock, SystemBlock, SystemBlock] {
  const { subject, index, selected, student, memory, chapterFocus, language, savedDrawings } = args;

  const stable = `${SYSTEM_MD}\n\n${SUBJECT_MD[subject]}`;

  const idxSorted = [...index].sort((a, b) => a.chapter.localeCompare(b.chapter));
  const idxText = idxSorted.length
    ? 'TEXTBOOK CHAPTERS (the student’s own book):\n' +
      idxSorted.map(c => `- ${c.chapter}: ${c.title}${subject === 'maths' && CHAPTER_HINTS[c.chapter] ? ` (${CHAPTER_HINTS[c.chapter]})` : ''}`).join('\n')
    : 'TEXTBOOK CHAPTERS: none loaded for this subject yet.';

  const selSorted = [...selected].sort((a, b) => (a.chapter + a.title).localeCompare(b.chapter + b.title));
  const selText = selSorted.length
    ? `STUDY MATERIAL for the current topic (base your answers on this first):${SEP}` +
      selSorted.map(c => `# ${c.chapter}: ${c.title}\n\n${c.contentMd}`).join(SEP)
    : `No single chapter matched this question — teach from general Class ${KLASS} knowledge, and mention the matching chapter from the index if one becomes clear.`;

  const corpusText = `${idxText}${SEP}${selText}`;

  const lines = [
    'About this student (from previous sessions in this subject):',
    `- Name: ${student.name}, Class ${student.klass}, prefers ${student.preferredLanguage}`,
  ];
  if (memory) {
    if (memory.weakTopics.length) lines.push(`- Working on: ${memory.weakTopics.join(', ')}`);
    if (memory.strongTopics.length) lines.push(`- Strong: ${memory.strongTopics.join(', ')}`);
    if (memory.vocabLearned.length) lines.push(`- Words learned recently: ${memory.vocabLearned.slice(-20).join(', ')}`);
    if (memory.summary) lines.push(`- Notes: ${memory.summary}`);
  } else {
    lines.push('- First session in this subject (she may already know you from other subjects). Be welcoming and find out what she already knows.');
  }
  lines.push("Adapt today's teaching to this. Revisit weak topics gently.");
  if (chapterFocus) lines.push(`Today the student chose to focus on chapter: ${chapterFocus}.`);
  if (savedDrawings?.length) {
    lines.push('SAVED DRAWINGS for this topic — reuse one with its marker [[draw:ID]] on its own line instead of drawing a new svg, when it fits:');
    savedDrawings.slice(0, 12).forEach(d => lines.push(`- [[draw:${d.id}]] ${d.concept}`));
  }
  if (language === 'english') {
    lines.push('LANGUAGE FOR THIS SESSION: English only — skip the Hindi translation section.');
  } else if (language === 'hindi') {
    lines.push('LANGUAGE FOR THIS SESSION: मुख्य रूप से सरल हिंदी में पढ़ाओ। Keep numbers and math expressions in English digits and symbols.');
  }

  return [
    { type: 'text', text: stable },
    // 1h TTL: a child pauses >5min between turns (sums on paper), so the
    // default 5m cache expires mid-session and every turn re-writes it.
    { type: 'text', text: corpusText, cache_control: { type: 'ephemeral', ttl: '1h' } },
    { type: 'text', text: lines.join('\n').slice(0, MEMORY_CHAR_CAP) },
  ];
}
