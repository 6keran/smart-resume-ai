import { NextResponse } from 'next/server';
import { readRequestObject } from '@/lib/requestLimits';
import { checkEmailAuthRateLimit, quotaResponse } from '@/lib/rateLimit';
import { PasswordPolicyError } from '@/lib/passwordPolicy';
import { InvalidPasswordResetOtpError, resetPasswordWithOtp } from '@/server/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await readRequestObject(req, { allowEmpty: false });
    if (body instanceof Response) return body;

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
    const newPassword =
      typeof body.newPassword === 'string'
        ? body.newPassword
        : typeof body.password === 'string'
          ? body.password
          : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { message: 'Please provide a valid email address.' },
        { status: 400 },
      );
    }

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { message: 'Please enter the 6-digit OTP sent to your email.' },
        { status: 400 },
      );
    }

    if (!newPassword || newPassword.length < 10) {
      return NextResponse.json(
        { message: 'Password must be at least 10 characters long.' },
        { status: 400 },
      );
    }

    if (confirmPassword && newPassword !== confirmPassword) {
      return NextResponse.json(
        { message: 'Passwords do not match. Please verify your password.' },
        { status: 400 },
      );
    }

    const emailLimit = await checkEmailAuthRateLimit('reset_password', email);
    if (!emailLimit.allowed) {
      return quotaResponse(emailLimit);
    }

    await resetPasswordWithOtp(email, otp, newPassword);

    return NextResponse.json(
      {
        success: true,
        message: 'Your password has been reset. You can now sign in with your new password.',
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof PasswordPolicyError) {
      return NextResponse.json({ message: err.message }, { status: err.status });
    }
    if (err instanceof InvalidPasswordResetOtpError) {
      return NextResponse.json({ message: err.message }, { status: 400 });
    }
    console.error('[Auth Reset Password] Unexpected error:', err);
    return NextResponse.json(
      { message: 'Unable to reset password right now. Please try again later.' },
      { status: 500 },
    );
  }
}
