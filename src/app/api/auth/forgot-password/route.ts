import { NextResponse } from 'next/server';
import { readRequestObject } from '@/lib/requestLimits';
import { checkEmailAuthRateLimit, quotaResponse } from '@/lib/rateLimit';
import { verifyAuthChallenge } from '@/server/auth/atsChallenge';
import { createPasswordResetOtp } from '@/server/db';
import { sendOtpEmail } from '@/server/email/sendOtp';

export const runtime = 'nodejs';

const GENERIC_OTP_RESPONSE = {
  success: true,
  message: 'If an account exists for that email, a 6-digit OTP has been sent.',
};

export async function POST(req: Request) {
  try {
    const body = await readRequestObject(req, { allowEmpty: false });
    if (body instanceof Response) return body;

    const denied = await verifyAuthChallenge(req, 'auth_login');
    if (denied) return denied;

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { message: 'Please provide a valid email address.' },
        { status: 400 },
      );
    }

    const emailLimit = await checkEmailAuthRateLimit('forgot_password', email);
    if (!emailLimit.allowed) {
      return quotaResponse(emailLimit);
    }

    const issued = await createPasswordResetOtp(email);
    if (issued) {
      const delivery = await sendOtpEmail({
        userId: issued.userId,
        to: issued.email,
        name: issued.name,
        otp: issued.otp,
      });
      if (!delivery.delivered) {
        console.error(
          `[Auth Forgot Password] OTP generated for user ${issued.userId}, but email delivery failed (${delivery.reason || 'unknown'}).`,
        );
      }
    }

    return NextResponse.json(GENERIC_OTP_RESPONSE, {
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
