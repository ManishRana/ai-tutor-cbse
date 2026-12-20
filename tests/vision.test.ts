import { describe, it, expect } from 'vitest';
import { historyToModelMessages } from '../src/lib/vision';

const images = new Map([[7, { mime: 'image/jpeg', dataB64: 'AAAA' }]]);

describe('historyToModelMessages', () => {
  it('plain turns stay plain strings', () => {
    const out = historyToModelMessages([{ role: 'user', content: 'hi' }], images);
    expect(out).toEqual([{ role: 'user', content: 'hi' }]);
  });
  it('a turn with a photo becomes image + text blocks', () => {
    const out = historyToModelMessages([{ role: 'user', content: 'help with Q3', uploadId: 7 }], images);
    expect(out[0].content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
      { type: 'text', text: 'help with Q3' },
    ]);
  });
  it('photo turn with empty text gets a default prompt line', () => {
    const out = historyToModelMessages([{ role: 'user', content: '', uploadId: 7 }], images);
    const blocks = out[0].content as { type: string; text?: string }[];
    expect(blocks[1].text).toContain('homework');
  });
  it('missing image falls back to a text note, never crashes', () => {
    const out = historyToModelMessages([{ role: 'user', content: 'see photo', uploadId: 99 }], images);
    expect(out[0].content).toBe('see photo\n[photo no longer available]');
  });
  it('assistant turns never get image blocks', () => {
    const out = historyToModelMessages([{ role: 'assistant', content: 'ok', uploadId: 7 }], images);
    expect(out[0].content).toBe('ok');
  });
});
