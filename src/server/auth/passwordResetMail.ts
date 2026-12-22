import 'server-only';

interface ResetMailPayload {
  userId: string;
  to: string;
  name: string;
  resetUrl: string;
  expiresAt: string;
}

export async function sendPasswordResetEmail({
  userId,
  to,
  name,
  resetUrl,
  expiresAt,
}: ResetMailPayload): Promise<{ delivered: boolean }> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim();

  if (!resendApiKey || !from) {
    const hasSmtp = Boolean(process.env.SMTP_URL?.trim() || process.env.SMTP_HOST?.trim());
    console.info(
      hasSmtp
        ? `[Password Reset] Token issued for user ${userId}; SMTP env vars are present but direct Resend delivery requires RESEND_API_KEY and RESEND_FROM_EMAIL.`
        : `[Password Reset] Token issued for user ${userId}; email delivery skipped (RESEND_API_KEY / RESEND_FROM_EMAIL not configured).`,
    );
    return { delivered: false };
  }

  const displayName = (name || 'there').trim();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Reset your Smart Resume AI password',
      text: [
        `Hi ${displayName},`,
        '',
        'We received a request to reset your Smart Resume AI password.',
        `Reset your password using this link (valid for 30 minutes, until ${expiresAt}):`,
        resetUrl,
        '',
        'If you did not request this change, you can safely ignore this email.',
      ].join('\n'),
    }),
  });

  if (!response.ok) {
    console.error(`[Password Reset] Resend email delivery failed with status ${response.status} for user ${userId}.`);
    return { delivered: false };
  }

  return { delivered: true };
}
