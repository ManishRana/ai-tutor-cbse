import { describe, it, expect } from 'vitest';
import { normalizeCode, hashPin, verifyPin, signSession, verifySession } from '../src/lib/auth';

process.env.AUTH_SECRET = 'test-secret-that-is-long-enough-123';

describe('auth', () => {
  it('normalizes login codes', () => {
    expect(normalizeCode('  asha-42 ')).toBe('ASHA-42');
  });
  it('hashes and verifies PINs; rejects wrong PIN', () => {
    const h = hashPin('4321');
    expect(verifyPin('4321', h)).toBe(true);
    expect(verifyPin('0000', h)).toBe(false);
    expect(h).not.toContain('4321');
  });
  it('signs and verifies session tokens round-trip', async () => {
    const t = await signSession({ familyId: 7, parent: false });
    const p = await verifySession(t);
    expect(p).toEqual(expect.objectContaining({ familyId: 7, parent: false }));
  });
  it('refuses to run with a missing or short secret', async () => {
    const good = process.env.AUTH_SECRET;
    for (const bad of [undefined, 'change-me']) {
      if (bad === undefined) delete process.env.AUTH_SECRET; else process.env.AUTH_SECRET = bad;
      await expect(signSession({ familyId: 7, parent: true })).rejects.toThrow(/AUTH_SECRET/);
      await expect(verifySession('x.y.z')).rejects.toThrow(/AUTH_SECRET/);
    }
    process.env.AUTH_SECRET = good;
  });
  it('rejects tampered tokens', async () => {
    const t = await signSession({ familyId: 7, parent: false });
    expect(await verifySession(t.slice(0, -2) + 'xx')).toBeNull();
  });
});
