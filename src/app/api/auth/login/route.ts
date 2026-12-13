import { verifyAuthChallenge } from '@/server/auth/atsChallenge';
import { readRequestObject } from '@/lib/requestLimits';
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { loginUser } from '@/lib/db';
import { extractTabIdFromHeaders, getUserTabCookieName, isValidTabId } from '@/lib/sessionAuth';

export async function POST(req: Request) {
  try {
    const body = await readRequestObject(req, { allowEmpty: true });
    if (body instanceof Response) return body;
    const denied = await verifyAuthChallenge(req, 'auth_login');
    if (denied) return denied;
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { message: 'Please provide both email and password.' },
        { status: 400 }
      );
    }

    const headerTabId = extractTabIdFromHeaders(req.headers);
    const bodyTabId = isValidTabId(body?.tabId) ? body.tabId.trim() : null;
    const tabId = headerTabId || bodyTabId || `t_${crypto.randomBytes(12).toString('hex')}`;

    const { user, sessionToken } = await loginUser({
      email,
      password,
      tabId,
    });

    const response = NextResponse.json({
      success: true,
      message: 'Logged in successfully.',
      user,
      tabId,
    });

    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    response.cookies.set(getUserTabCookieName(tabId), sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return response;
  } catch (err: any) {
    const errorMsg = err?.message || String(err);
    console.error('[Auth Login Error]:', errorMsg);

    if (errorMsg === 'Please enter both email and password.') {
      return NextResponse.json({ message: errorMsg }, { status: 400 });
    }
    if (errorMsg.includes('deactivated')) {
      // Do not reveal account status to unauthenticated callers.
      console.warn('[Auth Login] Deactivated account attempted to sign in.');
      return NextResponse.json({ message: 'Invalid email or password.' }, { status: 401 });
    }
    if (errorMsg === 'Invalid email or password.') {
      return NextResponse.json({ message: 'Invalid email or password.' }, { status: 401 });
    }

    // Unhandled or database errors: fail safely without leaking internal details
    return NextResponse.json(
      { message: 'Authentication service temporarily unavailable. Please try again later.' },
      { status: 500 }
    );
  }
}
