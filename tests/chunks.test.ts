import { describe, it, expect } from 'vitest';
import { splitSpeakable } from '../src/lib/chunks';
import { SentenceCutter } from '../src/lib/chunks';

describe('splitSpeakable', () => {
  it('groups speakable lines into chunks under the limit', () => {
    const text = 'One short line.\nAnother short line.\nA third one here.';
    expect(splitSpeakable(text, 40)).toEqual(['One short line.\nAnother short line.', 'A third one here.']);
  });
  it('single long line becomes its own chunk, split at commas if oversized', () => {
    const long = 'a'.repeat(100) + ', ' + 'b'.repeat(100);
    const out = splitSpeakable(long, 120);
    expect(out.length).toBe(2);
    expect(out[0].endsWith(',')).toBe(true);
  });
  it('returns empty array for blank input', () => {
    expect(splitSpeakable('   ', 100)).toEqual([]);
  });
});

describe('SentenceCutter (incremental, for streaming speech)', () => {
  it('emits sentences as deltas complete them', () => {
    const c = new SentenceCutter();
    expect(c.feed('Great question! Both have fo')).toEqual(['Great question!']);
    expect(c.feed('ur pieces. So 4/5 wins')).toEqual(['Both have four pieces.']);
    expect(c.flush()).toEqual(['So 4/5 wins']);
  });
  it('handles Hindi danda as a sentence end', () => {
    const c = new SentenceCutter();
    expect(c.feed('पाँच टुकड़े बड़े होते हैं। और सुनो')).toEqual(['पाँच टुकड़े बड़े होते हैं।']);
  });
  it('does not cut decimals or fraction dots', () => {
    const c = new SentenceCutter();
    expect(c.feed('It is 2.5 cm long. Next')).toEqual(['It is 2.5 cm long.']);
  });
  it('holds table/list lines until flush', () => {
    const c = new SentenceCutter();
    expect(c.feed('| H | T | O |\n|---|---|---|\n| 1 | 2 | 3 |')).toEqual([]);
    expect(c.flush()).toEqual(['| H | T | O |\n|---|---|---|\n| 1 | 2 | 3 |']);
  });
  it('does not end a sentence after an abbreviation like Rs. or e.g.', () => {
    const c = new SentenceCutter();
    const reply = 'A pen costs Rs. 60, and a book costs Rs. 40. Fruits, e.g. mango, are sweet. ';
    const out: string[] = [];
    for (let i = 0; i < reply.length; i += 7) out.push(...c.feed(reply.slice(i, i + 7)));
    out.push(...c.flush());
    expect(out).toEqual(['A pen costs Rs. 60, and a book costs Rs. 40.', 'Fruits, e.g. mango, are sweet.']);
  });
});
