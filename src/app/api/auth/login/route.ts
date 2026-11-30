import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { loginUser } from '@/lib/db';
import { getOrCreateVisitorId } from '@/lib/visitor';
import { extractTabIdFromHeaders, getUserTabCookieName, isValidTabId } from '@/lib/sessionAuth';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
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

    const visitorId = await getOrCreateVisitorId(req);

    const { user, sessionToken } = await loginUser({
      email,
      password,
      visitorId,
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
      return NextResponse.json({ message: errorMsg }, { status: 403 });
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
