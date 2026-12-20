import { describe, it, expect } from 'vitest';
import { istDayStart, overBudget } from '../src/lib/budget';

describe('budget', () => {
  it('IST day start converts correctly', () => {
    // 2026-09-27 01:00 IST = 2026-09-26 19:30 UTC → day start 2026-09-26 18:30 UTC
    const d = istDayStart(new Date('2026-09-26T19:30:00Z'));
    expect(d.toISOString()).toBe('2026-09-26T18:30:00.000Z');
  });
  it('overBudget compares against env', () => {
    process.env.DAILY_TOKEN_BUDGET = '1000';
    expect(overBudget(999)).toBe(false);
    expect(overBudget(1001)).toBe(true);
  });
});
