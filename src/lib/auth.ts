import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

export type SessionPayload = { familyId: number; parent: boolean };

// A missing or short secret would make login cookies forgeable, so refuse it.
function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET ?? '';
  if (s.length < 32) throw new Error('AUTH_SECRET must be set to at least 32 random characters');
  return new TextEncoder().encode(s);
}

export const normalizeCode = (c: string) => c.trim().toUpperCase();

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(pin, salt, 32).toString('hex')}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  const a = scryptSync(pin, salt, 32);
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT(p).setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('30d').sign(secret());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  const key = secret();
  try {
    const { payload } = await jwtVerify(token, key);
    return { familyId: Number(payload.familyId), parent: Boolean(payload.parent) };
  } catch { return null; }
}
