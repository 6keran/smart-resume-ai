import 'server-only';
import crypto from 'node:crypto';
import { extractCookieValueFromHeader } from '@/lib/sessionAuth';
import { getDb, trackVisitor } from '@/server/db';

export const VISITOR_COOKIE_NAME = 'sra_visitor_id';

export function readVisitorCookie(req: Request): string | null {
  return extractCookieValueFromHeader(req.headers.get('cookie') || '', VISITOR_COOKIE_NAME);
}

export async function getOrCreateVisitorId(req: Request): Promise<string> {
  const existingId = readVisitorCookie(req);
  const newId = `anon_${crypto.randomBytes(16).toString('hex')}`;
  try {
    if (existingId && /^anon_(?:[a-f0-9]{16}|[a-f0-9]{32})$/.test(existingId)) {
      // Older installations can have a visitor row linked to a previous account on this browser.
      const now = new Date().toISOString();
      const updated = await getDb().prepare(`
        UPDATE visitors SET last_seen_at = ?, updated_at = ?, total_sessions = total_sessions + 1
        WHERE anonymous_id = ? AND NULLIF(user_id, '') IS NULL
      `).run(now, now, existingId);
      if (updated.changes) return existingId;
    }
    await trackVisitor(newId, req.headers.get('user-agent') || '');
  } catch {
    console.warn('[Visitor Tracking] Could not record this visit.');
  }
  return newId;
}
