import { verifyAuthChallenge } from '@/server/auth/atsChallenge';
import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { extractTabIdFromHeaders, getUserTabCookieName, TAB_SESSION_TTL_SECONDS } from '@/lib/sessionAuth';
import { FirebaseVerificationError, verifyFirebaseIdentity } from '@/server/auth/firebaseIdentity';
import { FirebaseAccountError, loginWithFirebaseIdentity } from '@/server/db';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const tabId = extractTabIdFromHeaders(request.headers);
  const authorization = request.headers.get('authorization');
  const idToken = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!tabId || !idToken || idToken.length > 8192) {
    return NextResponse.json({ message: 'A Firebase ID token and an active browser tab are required.' }, { status: 400 });
  }

  try {
    const denied = await verifyAuthChallenge(request, 'auth_login');
    if (denied) return denied;
    const body = await readRequestObject(request, { allowEmpty: true });
    if (body instanceof Response) return body;
    const identity = await verifyFirebaseIdentity(idToken);
    const legacyPassword = typeof body?.legacyPassword === 'string' ? body.legacyPassword : undefined;
    const { user, sessionToken, created } = await loginWithFirebaseIdentity(identity, { tabId, legacyPassword });
    const response = NextResponse.json({ user, created });
    response.cookies.set(getUserTabCookieName(tabId), sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: TAB_SESSION_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    if (error instanceof FirebaseVerificationError || error instanceof FirebaseAccountError) {
      return NextResponse.json({ message: error.message, code: error.code }, { status: error.status });
    }
    // Keep token contents, legacy passwords, and database details out of logs and responses.
    console.error('[Firebase Auth] Application session creation failed.');
    return NextResponse.json({ message: 'Sign-in is temporarily unavailable. Please try again.' }, { status: 503 });
  }
}
