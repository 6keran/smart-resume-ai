import 'server-only';

interface SendOtpEmailParams {
  userId: string;
  to: string;
  name: string;
  otp: string;
}

export async function sendOtpEmail({
  userId,
  to,
  name,
  otp,
}: SendOtpEmailParams): Promise<{ delivered: boolean }> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    'Smart Resume <onboarding@resend.dev>';

  if (!resendApiKey) {
    console.warn(
      `[Password Reset OTP] RESEND_API_KEY is not configured; skipped sending OTP email for user ${userId}.`,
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
      'User-Agent': 'smart-resume-ai/1.0',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Your Smart Resume AI password reset code',
      text: [
        `Hi ${displayName},`,
        '',
        'Use the 6-digit verification code below to reset your Smart Resume AI password:',
        '',
        `  ${otp}`,
        '',
        'This code expires in 10 minutes and can only be used once.',
        'If you did not request a password reset, you can safely ignore this email.',
      ].join('\n'),
      html: [
        `<p>Hi ${escapeHtml(displayName)},</p>`,
        '<p>Use the 6-digit verification code below to reset your Smart Resume AI password:</p>',
        `<p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace;margin:16px 0;">${escapeHtml(otp)}</p>`,
        '<p>This code expires in <strong>10 minutes</strong> and can only be used once.</p>',
        '<p>If you did not request a password reset, you can safely ignore this email.</p>',
      ].join(''),
    }),
  });

  if (!response.ok) {
    console.error(`[Password Reset OTP] Resend delivery failed (HTTP ${response.status}) for user ${userId}.`);
    return { delivered: false };
  }

  return { delivered: true };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
