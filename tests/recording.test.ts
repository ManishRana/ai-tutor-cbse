import { describe, it, expect } from 'vitest';
import { pickRecordingMime, baseMime } from '../src/lib/recording';
import { audioFileName } from '../src/lib/sarvam';

const supports = (...ok: string[]) => (m: string) => ok.includes(m);

describe('pickRecordingMime', () => {
  it('prefers WebM/Opus where the browser has it (Chrome, Android)', () => {
    expect(pickRecordingMime(supports('audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'))).toBe('audio/webm;codecs=opus');
  });
  it('falls back to MP4 on Safari / iPhone', () => {
    expect(pickRecordingMime(supports('audio/mp4'))).toBe('audio/mp4');
  });
  it('lets the browser choose when none of ours is supported, or the check throws', () => {
    expect(pickRecordingMime(supports())).toBeUndefined();
    expect(pickRecordingMime(() => { throw new Error('no'); })).toBeUndefined();
  });
});

describe('baseMime', () => {
  it('drops codec parameters, which Sarvam rejects', () => {
    expect(baseMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseMime('audio/mp4; codecs=mp4a.40.2')).toBe('audio/mp4');
    expect(baseMime('audio/mp4')).toBe('audio/mp4');
  });
});

describe('audioFileName', () => {
  it('matches the extension to the recorded format', () => {
    expect(audioFileName('audio/webm;codecs=opus')).toBe('audio.webm');
    expect(audioFileName('audio/mp4')).toBe('audio.m4a');
    expect(audioFileName('audio/mp4;codecs=mp4a.40.2')).toBe('audio.m4a');
    expect(audioFileName('audio/aac')).toBe('audio.aac');
    expect(audioFileName('audio/mpeg')).toBe('audio.mp3');
    expect(audioFileName('')).toBe('audio.webm');
  });
});
