import { verifyAuthChallenge } from '@/server/auth/atsChallenge';
import { readRequestObject } from '@/lib/requestLimits';
import { firebaseWebConfigured } from '@/lib/firebaseConfig';
import { PasswordPolicyError } from '@/lib/passwordPolicy';
import { NextResponse } from 'next/server';
import { registerUser } from '@/lib/db';

const nextStep = () => NextResponse.json({
  success: true, message: 'Continue to sign in with your email.',
}, { headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  try {
    const body = await readRequestObject(req, { allowEmpty: true });
    if (body instanceof Response) return body;
    const denied = await verifyAuthChallenge(req, 'auth_register');
    if (denied) return denied;
    if (body.intent === 'firebase-registration') {
      return firebaseWebConfigured ? nextStep() : NextResponse.json({ message: 'Firebase registration is unavailable.' }, { status: 503 });
    }
    const { fullName, email, password, confirmPassword } = body;

    // 1. Validation
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return NextResponse.json(
        { message: 'Please provide a valid full name with at least 2 characters.' },
        { status: 400 }
      );
    }

    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        { message: 'Please provide a valid email address.' },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return NextResponse.json(
        { message: 'Please provide a valid email address.' },
        { status: 400 }
      );
    }

    if (!password || typeof password !== 'string' || password.length < 10) {
      return NextResponse.json(
        { message: 'Password must be at least 10 characters long.' },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { message: 'Passwords do not match. Please verify your password.' },
        { status: 400 }
      );
    }

    // Production signups prove mailbox ownership through the Firebase registration flow.
    if (firebaseWebConfigured) return nextStep();
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Email registration is temporarily unavailable.' }, { status: 503 });
    }
    await registerUser({ name: fullName.trim(), email: email.trim(), password, registrationOnly: true });
    return nextStep();
  } catch (err: unknown) {
    if (err instanceof PasswordPolicyError) return NextResponse.json({ message: err.message }, { status: err.status });
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (errorMsg.includes('already exists')) return nextStep();

    // Check for known user-facing validation errors from registerUser
    if (
      errorMsg.includes('valid full name') ||
      errorMsg.includes('Full name cannot exceed') ||
      errorMsg.includes('valid email address') ||
      errorMsg.includes('at least 10 characters')
    ) {
      return NextResponse.json({ message: errorMsg }, { status: 400 });
    }

    // Unexpected or database errors: fail safely without leaking SQL/internals
    return NextResponse.json(
      { message: 'Registration service temporarily unavailable. Please try again later.' },
      { status: 500 }
    );
  }
}
