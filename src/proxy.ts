import { NextResponse, type NextRequest } from 'next/server';
import {
  ADMIN_TAB_COOKIE_PREFIX,
  USER_TAB_COOKIE_PREFIX,
  extractTabIdFromHeaders,
  getAdminTabCookieName,
  getUserTabCookieName,
  verifySessionToken,
} from '@/lib/sessionAuth';
import { checkAnonymousAtsRateLimit, checkAuthRateLimit } from '@/lib/rateLimit';

const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, private',
  Pragma: 'no-cache',
  Expires: '0',
};

function applyNoStoreHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

async function verifyUserTabSession(request: NextRequest, tabId: string | null) {
  if (!tabId) return null;
  const cookieName = getUserTabCookieName(tabId);
  const token = request.cookies.get(cookieName)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload || payload.tabId !== tabId) return null;
  if (payload.role !== 'USER' && payload.role !== 'ADMIN') return null;
  return payload;
}

async function verifyAdminTabSession(request: NextRequest, tabId: string | null) {
  if (!tabId) return null;
  const cookieName = getAdminTabCookieName(tabId);
  const token = request.cookies.get(cookieName)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload || payload.tabId !== tabId) return null;
  if (payload.role !== 'ADMIN') return null;
  return payload;
}

async function hasAnyValidTabCookie(
  request: NextRequest,
  prefix: string,
  allowedRoles: readonly string[]
): Promise<boolean> {
  const allCookies = request.cookies.getAll();
  for (const c of allCookies) {
    if (!c.name.startsWith(prefix) || !c.value) continue;
    const expectedTabId = c.name.slice(prefix.length);
    const payload = await verifySessionToken(c.value);
    if (payload && payload.tabId === expectedTabId && allowedRoles.includes(payload.role)) {
      return true;
    }
  }
  return false;
}

function forwardWithPathname(request: NextRequest, pathname: string): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-sra-pathname', pathname);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/__/auth' || pathname.startsWith('/__/auth/')) {
    // The Firebase helper rewrite can receive the OAuth response without the application's credentials.
    const headers = new Headers(request.headers);
    for (const name of ['cookie', 'authorization', 'x-tab-id', 'x-vercel-protection-bypass']) headers.delete(name);
    return NextResponse.next({ request: { headers } });
  }

  // 1. Static and Internal Next.js files
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.match(/\.(png|jpg|jpeg|gif|svg|ico|webp|css|js|woff|woff2|ttf|eot)$/)
  ) {
    return NextResponse.next();
  }

  // 1b. Defense-in-depth CSRF: Verify Origin on mutating requests
  const origin = request.headers.get('origin');
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) && origin) {
    try {
      const originUrl = new URL(origin);
      const host = request.headers.get('host') || request.nextUrl.host;
      const isAllowedDev =
        process.env.NODE_ENV !== 'production' &&
        (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1');
      if (originUrl.host !== host && !isAllowedDev) {
        return NextResponse.json(
          { error: 'Forbidden. Cross-origin request rejected.' },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: 'Forbidden. Invalid request origin.' },
        { status: 403 }
      );
    }
  }

  const tabId = extractTabIdFromHeaders(request.headers);
  const verifiedUser = await verifyUserTabSession(request, tabId);
  const verifiedAdmin = await verifyAdminTabSession(request, tabId);
  const hasValidUserForTab = Boolean(verifiedUser);
  const hasValidAdminForTab = Boolean(verifiedAdmin);

  // 2. Public Pages (Landing, Legal & Compliance, FAQ, Public ATS Analyzer, Dedicated ATS Score, and Retired Certificate Route)
  const isPublicPage =
    pathname === '/' ||
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/faq' ||
    pathname === '/analyzer' ||
    pathname === '/resume-analyzer' ||
    pathname === '/ats-score' ||
    pathname.startsWith('/skills/certificate/');
  if (isPublicPage) {
    const res = forwardWithPathname(request, pathname);
    if (pathname === '/') {
      applyNoStoreHeaders(res);
    }
    return res;
  }

  // 3. Public Auth Routes & APIs with brute-force / spam rate limiting
  const isUserAuthPage = pathname === '/login' || pathname === '/register';
  const isAdminAuthPage = pathname === '/admin/login';
  const PUBLIC_AUTH_APIS = new Set([
    '/api/auth/login',
    '/api/auth/firebase',
    '/api/auth/register',
    '/api/auth/logout',
    '/api/auth/me',
    '/api/auth/session-check',
    '/api/admin/auth/login',
    '/api/admin/auth/logout',
    '/api/admin/auth/me',
    '/api/certificates',
  ]);
  const normalizedPath =
    pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  const isPublicAuthApi = PUBLIC_AUTH_APIS.has(normalizedPath);

  if (isPublicAuthApi) {
    if (request.method === 'POST') {
      if (normalizedPath === '/api/auth/login' || normalizedPath === '/api/auth/firebase') {
        const rateLimit = checkAuthRateLimit(request, normalizedPath.endsWith('/firebase') ? 'firebase_login' : 'login');
        if (!rateLimit.allowed) {
          return NextResponse.json(
            {
              error: 'Too many login attempts. Please wait a few minutes before trying again.',
              message: 'Too many login attempts. Please wait a few minutes before trying again.',
              retryAfter: rateLimit.retryAfter,
            },
            {
              status: 429,
              headers: {
                'Retry-After': String(rateLimit.retryAfter),
                'X-RateLimit-Limit': String(rateLimit.limit),
                'X-RateLimit-Remaining': '0',
                'X-RateLimit-Reset': String(rateLimit.resetInSeconds),
              },
            }
          );
        }
      } else if (normalizedPath === '/api/admin/auth/login') {
        const rateLimit = checkAuthRateLimit(request, 'admin_login');
        if (!rateLimit.allowed) {
          return NextResponse.json(
            {
              error: 'Too many administrator login attempts. Please wait a few minutes before trying again.',
              message: 'Too many administrator login attempts. Please wait a few minutes before trying again.',
              retryAfter: rateLimit.retryAfter,
            },
            {
              status: 429,
              headers: {
                'Retry-After': String(rateLimit.retryAfter),
                'X-RateLimit-Limit': String(rateLimit.limit),
                'X-RateLimit-Remaining': '0',
                'X-RateLimit-Reset': String(rateLimit.resetInSeconds),
              },
            }
          );
        }
      } else if (normalizedPath === '/api/auth/register') {
        const rateLimit = checkAuthRateLimit(request, 'register');
        if (!rateLimit.allowed) {
          return NextResponse.json(
            {
              error: 'Too many registration attempts. Please wait a few minutes before trying again.',
              message: 'Too many registration attempts. Please wait a few minutes before trying again.',
              retryAfter: rateLimit.retryAfter,
            },
            {
              status: 429,
              headers: {
                'Retry-After': String(rateLimit.retryAfter),
                'X-RateLimit-Limit': String(rateLimit.limit),
                'X-RateLimit-Remaining': '0',
                'X-RateLimit-Reset': String(rateLimit.resetInSeconds),
              },
            }
          );
        }
      }
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  // 4. Anonymous ATS Scan API with Rate Limiting
  if (normalizedPath === '/api/resume/analyze') {
    if (hasValidUserForTab || hasValidAdminForTab) {
      return applyNoStoreHeaders(forwardWithPathname(request, pathname));
    }

    const rateLimit = checkAnonymousAtsRateLimit(request);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: 'Rate limit exceeded for free ATS scans. Please wait a few minutes or create an account to continue.',
          message: 'Rate limit exceeded for free ATS scans. Please wait a few minutes or create an account to continue.',
          retryAfter: rateLimit.retryAfter,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimit.retryAfter),
            'X-RateLimit-Limit': String(rateLimit.limit),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(rateLimit.resetInSeconds),
          },
        }
      );
    }

    const response = forwardWithPathname(request, pathname);
    response.headers.set('X-RateLimit-Limit', String(rateLimit.limit));
    response.headers.set('X-RateLimit-Remaining', String(rateLimit.remaining));
    response.headers.set('X-RateLimit-Reset', String(rateLimit.resetInSeconds));

    if (!request.cookies.has('sra_visitor_id')) {
      response.cookies.set('sra_visitor_id', rateLimit.visitorId, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    return response;
  }

  // 5. Admin Authentication Flow
  if (isAdminAuthPage) {
    if (hasValidAdminForTab && !request.nextUrl.searchParams.has('from')) {
      return applyNoStoreHeaders(NextResponse.redirect(new URL('/admin/dashboard', request.url)));
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  if (pathname === '/admin') {
    if (hasValidAdminForTab) {
      return applyNoStoreHeaders(NextResponse.redirect(new URL('/admin/dashboard', request.url)));
    }
    return applyNoStoreHeaders(NextResponse.redirect(new URL('/admin/login', request.url)));
  }

  if (pathname.startsWith('/admin')) {
    if (tabId) {
      if (!hasValidAdminForTab) {
        const loginUrl = new URL('/admin/login', request.url);
        loginUrl.searchParams.set('from', pathname + request.nextUrl.search);
        const res = NextResponse.redirect(loginUrl);
        res.cookies.delete(getAdminTabCookieName(tabId));
        return applyNoStoreHeaders(res);
      }
      return applyNoStoreHeaders(forwardWithPathname(request, pathname));
    }

    // Top-level document GET (no X-Tab-Id header): redirect immediately if no valid admin tab cookie exists in jar.
    // Otherwise let RootLayout render the zero-data TabSessionGate to verify tab ownership.
    const anyAdminCookie = await hasAnyValidTabCookie(request, ADMIN_TAB_COOKIE_PREFIX, ['ADMIN']);
    if (!anyAdminCookie) {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('from', pathname + request.nextUrl.search);
      return applyNoStoreHeaders(NextResponse.redirect(loginUrl));
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  if (pathname.startsWith('/api/admin')) {
    if (!hasValidAdminForTab) {
      return applyNoStoreHeaders(
        NextResponse.json({ error: 'Unauthorized. Admin access required.' }, { status: 401 })
      );
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  // 6. User Auth Pages
  if (isUserAuthPage) {
    if (hasValidUserForTab && !request.nextUrl.searchParams.has('from')) {
      return applyNoStoreHeaders(NextResponse.redirect(new URL('/dashboard', request.url)));
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  // 7. Protected API routes
  if (pathname.startsWith('/api/')) {
    if (!hasValidUserForTab && !hasValidAdminForTab) {
      return applyNoStoreHeaders(
        NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })
      );
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  // 8. All other protected application routes
  if (tabId) {
    if (!hasValidUserForTab) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('from', pathname + request.nextUrl.search);
      const res = NextResponse.redirect(loginUrl);
      res.cookies.delete(getUserTabCookieName(tabId));
      return applyNoStoreHeaders(res);
    }
    return applyNoStoreHeaders(forwardWithPathname(request, pathname));
  }

  // Top-level document GET without X-Tab-Id: redirect immediately if browser has no valid user tab cookie;
  // otherwise forward to RootLayout which renders only the zero-data TabSessionGate until this tab proves ownership.
  const anyUserCookie = await hasAnyValidTabCookie(request, USER_TAB_COOKIE_PREFIX, ['USER', 'ADMIN']);
  if (!anyUserCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname + request.nextUrl.search);
    return applyNoStoreHeaders(NextResponse.redirect(loginUrl));
  }

  return applyNoStoreHeaders(forwardWithPathname(request, pathname));
}

export const config = {
  matcher: [
    '/__/auth/:path*',
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|ttf|eot)$).*)',
  ],
};
