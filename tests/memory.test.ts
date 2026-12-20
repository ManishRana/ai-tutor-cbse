import { describe, it, expect } from 'vitest';
import { summarizeSession } from '../src/lib/memory';

const fakeCreate = (payload: unknown) => async () =>
  ({ content: [{ type: 'text', text: 'Here you go:\n' + JSON.stringify(payload) }] } as never);

describe('summarizeSession', () => {
  it('parses model JSON into a memory record', async () => {
    const out = await summarizeSession('transcript...', null, fakeCreate({
      summary: 'practiced fractions', weak_topics: ['fractions'],
      strong_topics: ['place value'], vocab_learned: ['brave'],
    }));
    expect(out).toEqual({
      summary: 'practiced fractions', weakTopics: ['fractions'],
      strongTopics: ['place value'], vocabLearned: ['brave'], parentFlag: null,
    });
  });
  it('survives malformed model output with safe defaults', async () => {
    const out = await summarizeSession('t', null, async () =>
      ({ content: [{ type: 'text', text: 'not json at all' }] } as never));
    expect(out).toEqual({ summary: '', weakTopics: [], strongTopics: [], vocabLearned: [], parentFlag: null });
  });
  it('caps list lengths', async () => {
    const out = await summarizeSession('t', null, fakeCreate({
      summary: 's', weak_topics: Array(20).fill('x'), strong_topics: [], vocab_learned: Array(99).fill('w'),
    }));
    expect(out.weakTopics.length).toBeLessThanOrEqual(5);
    expect(out.vocabLearned.length).toBeLessThanOrEqual(30);
  });
  it('passes through a parent flag, and treats blank or non-string as none', async () => {
    const flagged = await summarizeSession('t', null, fakeCreate({ summary: 's', parent_flag: ' Called the lesson a rude word; tutor redirected. ' }));
    expect(flagged.parentFlag).toBe('Called the lesson a rude word; tutor redirected.');
    expect((await summarizeSession('t', null, fakeCreate({ summary: 's', parent_flag: '  ' }))).parentFlag).toBeNull();
    expect((await summarizeSession('t', null, fakeCreate({ summary: 's', parent_flag: false }))).parentFlag).toBeNull();
  });
  it('scopes the summary to the session subject', async () => {
    let sent = '';
    await summarizeSession('t', null, async (req) => {
      sent = String((req.messages[0] as { content: string }).content);
      return { content: [{ type: 'text', text: '{}' }] } as never;
    }, 'english');
    expect(sent).toContain('her english tutor');
    expect(sent).not.toContain('SUBJECT');
  });
});
