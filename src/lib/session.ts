import { cookies } from 'next/headers';
import { signSession, verifySession, type SessionPayload } from './auth';

const COOKIE = 'tutor_session';

export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? verifySession(token) : null;
}

export async function setSession(p: SessionPayload) {
  (await cookies()).set(COOKIE, await signSession(p), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', maxAge: 60 * 60 * 24 * 30, path: '/',
  });
}
