export class PasswordPolicyError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const chooseAnother = 'This password is commonly used or has appeared in a data breach. Choose a different password.';
const commonPasswords = new Set(['1234567890', '12345678901', '123456789012', 'password123', 'password123!', 'qwertyuiop', 'qwerty12345', 'letmein123', 'iloveyou123']);

export async function checkNewPassword(password: string) {
  if (typeof password !== 'string' || password.length < 10) throw new PasswordPolicyError('Password must be at least 10 characters long.');
  if (password.length > 1024) throw new PasswordPolicyError('Password must be 1,024 characters or fewer.');
  if (commonPasswords.has(password.toLowerCase())) throw new PasswordPolicyError(chooseAnother);
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_CHECK_BREACHED_PASSWORDS !== '1') return;

  // Pwned Passwords range queries disclose only the first five SHA-1 hex digits.
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password)));
  const hex = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  let range: string;
  try {
    const response = await fetch('https://api.pwnedpasswords.com/range/' + hex.slice(0, 5), {
      headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(5000), cache: 'no-store',
    });
    if (!response.ok) throw new Error();
    range = await response.text();
    if (!/^[0-9a-f]{35}:\d+/im.test(range)) throw new Error();
  } catch {
    throw new PasswordPolicyError('Password screening is temporarily unavailable. Please try again.', 503);
  }
  const suffix = hex.slice(5);
  if (range.split(/\r?\n/).some(line => line.slice(0, 35).toUpperCase() === suffix && Number(line.slice(36)) > 0)) {
    throw new PasswordPolicyError(chooseAnother);
  }
}
