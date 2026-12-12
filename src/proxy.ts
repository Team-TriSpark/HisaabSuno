import { NextResponse, type NextRequest } from 'next/server';
import { SANDBOX_COOKIE, isSandboxToken } from '@/lib/sandbox-token';

/**
 * Per-browser demo: give every browser a random sandbox token on its first visit. The server maps the token to
 * that browser's own copy of the demo group (src/lib/sandbox.ts), so two judges on the live link never see or
 * reset each other's entries. The token is set on the request too, so the very first page already uses it.
 */
export function proxy(request: NextRequest) {
  if (isSandboxToken(request.cookies.get(SANDBOX_COOKIE)?.value)) return NextResponse.next();
  const token = crypto.randomUUID().replace(/-/g, '');
  const headers = new Headers(request.headers);
  const prior = headers.get('cookie');
  headers.set('cookie', `${prior ? prior + '; ' : ''}${SANDBOX_COOKIE}=${token}`);
  const res = NextResponse.next({ request: { headers } });
  const https = request.headers.get('x-forwarded-proto') === 'https' || request.nextUrl.protocol === 'https:';
  res.cookies.set(SANDBOX_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: https, path: '/', maxAge: 60 * 60 * 24 * 30 });
  return res;
}

export const config = {
  // pages and API routes; not static files, not the health check (pings must not create groups)
  matcher: ['/((?!_next/|api/health|api/p/|p/|icon.svg|favicon.ico|sw.js|manifest.webmanifest|icons/).*)'],
};
