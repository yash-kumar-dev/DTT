import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase/admin';

export const runtime = 'nodejs';
const COOKIE_NAME = '__session';
const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Session request origin was rejected.' }, { status: 403 });
  }
  let idToken: unknown;
  try { ({ idToken } = await request.json()); }
  catch { return NextResponse.json({ error: 'A Firebase sign-in token is required.' }, { status: 400 }); }
  if (typeof idToken !== 'string' || idToken.length > 10_000) {
    return NextResponse.json({ error: 'The Firebase sign-in token is invalid.' }, { status: 400 });
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken, true);
    if (decoded.email_verified !== true) return NextResponse.json({ error: 'Verify your email before opening StudyBuddy.' }, { status: 403 });
    const sessionCookie = await getAdminAuth().createSessionCookie(idToken, { expiresIn: SESSION_DURATION_MS });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(SESSION_DURATION_MS / 1000),
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Could not establish a secure Firebase session. Check the server Firebase configuration.' }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
