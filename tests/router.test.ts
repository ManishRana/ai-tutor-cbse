import { describe, it, expect } from 'vitest';
import { routeChapter, CHAPTER_HINTS } from '../src/lib/router';

const index = [
  { chapter: 'ch01', title: 'We the Travellers - I' },
  { chapter: 'ch02', title: 'Fractions' },
  { chapter: 'ch08', title: 'Weight and Capacity' },
];
const fake = (reply: string) => async () =>
  ({ content: [{ type: 'text', text: reply }] } as never);

describe('routeChapter', () => {
  it('returns the chapter key the model picks', async () => {
    expect(await routeChapter('which is bigger 4/6 or 4/5?', index, fake('ch02'))).toBe('ch02');
  });
  it('tolerates chatter around the key', async () => {
    expect(await routeChapter('q', index, fake('The answer is: ch08.'))).toBe('ch08');
  });
  it('returns null for GENERAL or unknown keys', async () => {
    expect(await routeChapter('hello!', index, fake('GENERAL'))).toBeNull();
    expect(await routeChapter('q', index, fake('ch99'))).toBeNull();
  });
  it('returns null when the call fails', async () => {
    expect(await routeChapter('q', index, async () => { throw new Error('down'); })).toBeNull();
  });
  it('has hints for every NCERT chapter key', () => {
    for (let i = 1; i <= 15; i++) {
      expect(CHAPTER_HINTS[`ch${String(i).padStart(2, '0')}`]).toBeTruthy();
    }
  });
});
