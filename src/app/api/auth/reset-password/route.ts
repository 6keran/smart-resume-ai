import { NextResponse } from 'next/server';
import { readRequestObject } from '@/lib/requestLimits';
import { PasswordPolicyError } from '@/lib/passwordPolicy';
import { resetPasswordWithToken } from '@/server/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await readRequestObject(req, { allowEmpty: false });
    if (body instanceof Response) return body;

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!token) {
      return NextResponse.json(
        { message: 'A valid password reset token is required.' },
        { status: 400 },
      );
    }

    if (!password || password.length < 10) {
      return NextResponse.json(
        { message: 'Password must be at least 10 characters long.' },
        { status: 400 },
      );
    }

    if (confirmPassword && password !== confirmPassword) {
      return NextResponse.json(
        { message: 'Passwords do not match. Please verify your password.' },
        { status: 400 },
      );
    }

    await resetPasswordWithToken(token, password);

    return NextResponse.json(
      {
        success: true,
        message: 'Your password has been updated. Sign in with your new password.',
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof PasswordPolicyError) {
      return NextResponse.json({ message: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('Invalid or expired password reset link')) {
      return NextResponse.json(
        { message: 'This password reset link is invalid or has expired. Request a new one.' },
        { status: 400 },
      );
    }
    console.error('[Auth Reset Password] Unexpected error:', err);
    return NextResponse.json(
      { message: 'Unable to reset password right now. Please try again later.' },
      { status: 500 },
    );
  }
}
