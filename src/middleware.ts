import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth/auth-service';

// Routes that don't require authentication (exact match)
const PUBLIC_ROUTES = ['/auth', '/api/auth/login', '/api/auth/register'];

// Route prefixes that are always public — matched with startsWith
const PUBLIC_PREFIXES = ['/_next', '/favicon', '/api/billing/webhook', '/api/health'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public prefixes
  if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Allow exact public routes
  if (PUBLIC_ROUTES.includes(pathname)) {
    return NextResponse.next();
  }

  // Get token from cookie or Authorization header
  const token =
    req.cookies.get('pp_token')?.value ||
    req.headers.get('authorization')?.replace('Bearer ', '');

  if (!token) {
    // API routes return 401
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    // Pages redirect to auth
    return NextResponse.redirect(new URL('/auth', req.url));
  }

  const payload = await verifyToken(token);
  if (!payload) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, error: 'Session expired' }, { status: 401 });
    }
    const response = NextResponse.redirect(new URL('/auth', req.url));
    response.cookies.delete('pp_token');
    return response;
  }

  // Attach user info to headers for API routes
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-user-id', payload.userId);
  requestHeaders.set('x-org-id', payload.organizationId);
  requestHeaders.set('x-user-role', payload.role);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
