import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/sessionAuth';
import { revokeAdminSession, logAuditEvent } from '@/lib/db';
import {
  extractCookieValueFromHeader,
  extractTabIdFromHeaders,
  getAdminTabCookieName,
} from '@/lib/sessionAuth';

export async function POST(req: Request) {
  const tabId = extractTabIdFromHeaders(req.headers);

  try {
    if (tabId) {
      const cookieName = getAdminTabCookieName(tabId);
      let token: string | undefined;
      try {
        const cookieStore = await cookies();
        token = cookieStore.get(cookieName)?.value;
      } catch {
        // fallback
      }
      if (!token) {
        const cookieHeader = req.headers.get('cookie') || '';
        token = extractCookieValueFromHeader(cookieHeader, cookieName) || undefined;
      }
      if (token) {
        const verified = await verifySessionToken(token);
        if (verified && verified.sub) {
          await revokeAdminSession(verified.sub, token, tabId);
          await logAuditEvent({
            eventType: 'ADMIN_LOGGED_OUT',
            actorType: 'ADMIN',
            actorId: verified.sub,
            description: `Admin (${verified.email || verified.sub}) logged out`,
          });
        }
      } else {
        await revokeAdminSession('', undefined, tabId);
      }
    }
  } catch (e: any) {
    console.error('Admin logout audit log error:', e?.message || e);
  }

  const response = NextResponse.json({ success: true, message: 'Logged out successfully.' });
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  if (tabId) {
    response.cookies.set(getAdminTabCookieName(tabId), '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }
  response.cookies.set('sra_admin_session', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
