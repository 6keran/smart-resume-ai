import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { logoutUser } from '@/lib/db';
import {
  extractCookieValueFromHeader,
  extractTabIdFromHeaders,
  getUserTabCookieName,
} from '@/lib/sessionAuth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const tabId = extractTabIdFromHeaders(req.headers);
    let token: string | undefined;

    if (tabId) {
      const cookieName = getUserTabCookieName(tabId);
      try {
        const cookieStore = await cookies();
        token = cookieStore.get(cookieName)?.value;
      } catch {
        // fallback to raw header
      }
      if (!token) {
        const cookieHeader = req.headers.get('cookie') || '';
        token = extractCookieValueFromHeader(cookieHeader, cookieName) || undefined;
      }
      if (token || tabId) {
        await logoutUser(token || '', tabId);
      }
    }

    const response = NextResponse.json({
      success: true,
      message: 'Logged out successfully.',
    });
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    if (tabId) {
      response.cookies.set(getUserTabCookieName(tabId), '', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 0,
      });
    }

    response.cookies.set('sra_user_session', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    response.cookies.set('sra_user_name', '', {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    return response;
  } catch (err: any) {
    console.log('[Auth Logout Error]:', err?.message || String(err));
    return NextResponse.json(
      { success: false, message: 'Logout failed. Please try again.' },
      { status: 500 }
    );
  }
}
