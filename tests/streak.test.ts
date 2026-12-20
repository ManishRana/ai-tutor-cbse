import { describe, it, expect } from 'vitest';
import { streakFrom } from '../src/lib/streak';

const d = (s: string) => new Date(s);

describe('streakFrom', () => {
  it('counts consecutive IST days ending today or yesterday', () => {
    const now = d('2026-09-27T10:00:00Z');
    expect(streakFrom([d('2026-09-27T05:00:00Z'), d('2026-09-26T05:00:00Z'), d('2026-09-24T05:00:00Z')], now)).toBe(2);
    expect(streakFrom([d('2026-09-26T05:00:00Z'), d('2026-09-25T05:00:00Z')], now)).toBe(2); // yesterday keeps streak alive
    expect(streakFrom([d('2026-09-20T05:00:00Z')], now)).toBe(0);
    expect(streakFrom([], now)).toBe(0);
  });
});
