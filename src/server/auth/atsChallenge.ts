import 'server-only';

type AuthAction = 'auth_login' | 'auth_register';

let warnedUnconfigured = false;

export function verifyAtsChallenge(req: Request) {
  return verifyChallenge(req, 'ats_scan');
}

export function verifyAuthChallenge(req: Request, action: AuthAction) {
  return verifyChallenge(req, action);
}

async function verifyChallenge(req: Request, action: 'ats_scan' | AuthAction): Promise<Response | null> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const configured = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());
  if (!secret && !configured) {
    if ((process.env.NODE_ENV === 'production' || process.env.VERCEL) && !warnedUnconfigured) {
      warnedUnconfigured = true;
      console.warn('[Smart Resume AI] Turnstile keys are not configured; allowing requests through with rate-limit protection active.');
    }
    return null;
  }
  const scan = action === 'ats_scan';
  const unavailable = () => Response.json({ message: scan ? 'Free scan verification is unavailable. Sign in or try again later.' : 'Account verification is unavailable. Please try again later.' }, { status: 503 });
  if (!secret || !configured) return unavailable();
  const token = req.headers.get(scan ? 'x-ats-verification' : 'x-auth-verification');
  const retry = () => Response.json({ message: scan ? 'Complete the verification before starting your free scan.' : 'Complete the verification and try again.', code: 'verification-required' }, { status: 403 });
  if (!token || token.length > 2048) return retry();
  try {
    const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ secret, response: token }),
    });
    if (!result.ok) return unavailable();
    const data = await result.json();
    return data.success === true && data.action === action && data.hostname === new URL(req.url).hostname ? null : retry();
  } catch {
    return unavailable();
  }
}
