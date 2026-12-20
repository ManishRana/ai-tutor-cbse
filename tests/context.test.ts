import { describe, it, expect } from 'vitest';
import { buildSystemBlocks, MEMORY_CHAR_CAP } from '../src/lib/context';

const index = [
  { chapter: 'ch01', title: 'We the Travellers - I' },
  { chapter: 'ch02', title: 'Fractions' },
];
const selected = [
  { chapter: 'ch02', title: 'Fractions', contentMd: 'fraction stuff' },
];
const student = (name: string) => ({ name, klass: '5', preferredLanguage: 'English with Hindi support' });
const memory = { summary: 'good progress', weakTopics: ['fractions'], strongTopics: ['place value'], vocabLearned: ['brave'] };

describe('buildSystemBlocks (chapter-scoped)', () => {
  it('stable prefix is byte-identical across students for the same chapter', () => {
    const a = buildSystemBlocks({ subject: 'maths', index, selected, student: student('Asha'), memory });
    const b = buildSystemBlocks({ subject: 'maths', index: [...index].reverse(), selected, student: student('Ravi'), memory: null });
    expect(a[0].text).toBe(b[0].text);
    expect(a[1].text).toBe(b[1].text);                 // index sorted internally
    expect(a[1].cache_control).toEqual({ type: 'ephemeral', ttl: '1h' });
    expect(a[0]).not.toHaveProperty('cache_control');
  });
  it('corpus block carries the book index AND the selected chapter text', () => {
    const a = buildSystemBlocks({ subject: 'maths', index, selected, student: student('Asha'), memory });
    expect(a[1].text).toContain('We the Travellers');  // index line
    expect(a[1].text).toContain('fraction stuff');     // selected chapter body
  });
  it('no selected chapter: index only, with a general-teaching note', () => {
    const a = buildSystemBlocks({ subject: 'maths', index, selected: [], student: student('Asha'), memory });
    expect(a[1].text).toContain('We the Travellers');
    expect(a[1].text).not.toContain('fraction stuff');
    expect(a[1].text.toLowerCase()).toContain('general');
  });
  it('per-child data only appears after the breakpoint', () => {
    const a = buildSystemBlocks({ subject: 'maths', index, selected, student: student('Asha'), memory, chapterFocus: 'ch02' });
    expect(a[0].text + a[1].text).not.toContain('Asha');
    expect(a[2].text).toContain('Asha');
    expect(a[2].text).toContain('ch02');
  });
  it('language choice lands in the volatile block only', () => {
    const en = buildSystemBlocks({ subject: 'maths', index, selected, student: student('Asha'), memory, language: 'english' });
    const hi = buildSystemBlocks({ subject: 'maths', index, selected, student: student('Asha'), memory, language: 'hindi' });
    expect(en[1].text).toBe(hi[1].text);
    expect(en[2].text).toContain('English only');
    expect(hi[2].text).toContain('हिंदी');
  });
  it('memory block is capped', () => {
    const big = { ...memory, summary: 'x'.repeat(5000) };
    const a = buildSystemBlocks({ subject: 'maths', index, selected, student: student('Asha'), memory: big });
    expect(a[2].text.length).toBeLessThanOrEqual(MEMORY_CHAR_CAP);
  });
  it('first session gets a welcoming note', () => {
    const a = buildSystemBlocks({ subject: 'vocabulary', index: [], selected: [], student: student('Asha'), memory: null });
    expect(a[2].text).toContain('First session');
  });
});
