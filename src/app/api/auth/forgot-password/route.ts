import { NextResponse } from 'next/server';
import { readRequestObject } from '@/lib/requestLimits';
import { verifyAuthChallenge } from '@/server/auth/atsChallenge';
import { sendPasswordResetEmail } from '@/server/auth/passwordResetMail';
import { createPasswordResetToken } from '@/server/db';

export const runtime = 'nodejs';

const GENERIC_RESPONSE = {
  success: true,
  message: 'If an account matches that email address, password reset instructions have been sent.',
};

function resolveAppOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {}
  }
  return new URL(req.url).origin;
}

export async function POST(req: Request) {
  try {
    const body = await readRequestObject(req, { allowEmpty: false });
    if (body instanceof Response) return body;

    const denied = await verifyAuthChallenge(req, 'auth_login');
    if (denied) return denied;

    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { message: 'Please provide a valid email address.' },
        { status: 400 },
      );
    }

    const reset = await createPasswordResetToken(email);
    if (reset) {
      const origin = resolveAppOrigin(req);
      const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(reset.token)}`;
      await sendPasswordResetEmail({
        userId: reset.userId,
        to: reset.email,
        name: reset.name,
        resetUrl,
        expiresAt: reset.expiresAt,
      });
    }

    return NextResponse.json(GENERIC_RESPONSE, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('[Auth Forgot Password] Unexpected error:', err);
    return NextResponse.json(
      { message: 'Password recovery is temporarily unavailable. Please try again later.' },
      { status: 500 },
    );
  }
}
