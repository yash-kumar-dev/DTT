import { NextResponse, type NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase/admin';

const protectedRoots = ['/schedule', '/tasks', '/study', '/quizzes', '/courses', '/mentors', '/explore', '/settings', '/setup'];

function loginRedirect(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set('next', request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const isProtected = protectedRoots.some(root => request.nextUrl.pathname === root || request.nextUrl.pathname.startsWith(`${root}/`));
  if (!isProtected) return NextResponse.next();

  const sessionCookie = request.cookies.get('__session')?.value;
  if (!sessionCookie) return loginRedirect(request);
  try {
    await getAdminAuth().verifySessionCookie(sessionCookie);
    return NextResponse.next();
  } catch {
    return loginRedirect(request);
  }
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'] };
