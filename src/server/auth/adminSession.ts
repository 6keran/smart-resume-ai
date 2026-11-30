import 'server-only';
import { cookies, headers } from 'next/headers';
import {
  verifyAdminToken,
  verifyAdminTokenAsync,
  revokeAdminSession,
  createSessionToken,
  getAdminByEmail,
  verifyPassword,
  recordAdminLogin,
} from '@/server/db';
import {
  extractCookieValueFromHeader,
  extractTabIdFromHeaders,
  getAdminTabCookieName,
} from '@/lib/sessionAuth';

/**
 * Extracts and verifies the admin session from request cookies using the tab-scoped cookie.
 */
export function getAdminFromRequest(req: Request): { sub: string; email: string; role: string } | null {
  try {
    const tabId = extractTabIdFromHeaders(req.headers);
    if (!tabId) return null;

    const cookieHeader = req.headers.get('cookie') || '';
    const token = extractCookieValueFromHeader(cookieHeader, getAdminTabCookieName(tabId));
    if (!token) return null;

    return verifyAdminToken(token, tabId);
  } catch (err) {
    console.error('Error extracting admin session from request:', err);
    return null;
  }
}

/**
 * Asynchronously extracts and verifies the admin session from request cookies,
 * verifying active status, tab binding, and session revocation in DB.
 */
export async function getAdminFromRequestAsync(req: Request): Promise<{ sub: string; email: string; role: string } | null> {
  try {
    const tabId = extractTabIdFromHeaders(req.headers);
    if (!tabId) return null;

    const cookieHeader = req.headers.get('cookie') || '';
    const token = extractCookieValueFromHeader(cookieHeader, getAdminTabCookieName(tabId));
    if (!token) return null;

    return await verifyAdminTokenAsync(token, tabId);
  } catch (err) {
    console.error('Error extracting admin session from request:', err);
    return null;
  }
}

/**
 * Server Component / Server Action helper to fetch currently authenticated admin
 * for the active verified tab (via forwarded x-tab-id header).
 */
export async function getAuthenticatedAdmin(): Promise<{ sub: string; email: string; role: string } | null> {
  try {
    const reqHeaders = await headers();
    const tabId = extractTabIdFromHeaders(reqHeaders);
    if (!tabId) return null;

    const cookieStore = await cookies();
    const token = cookieStore.get(getAdminTabCookieName(tabId))?.value;
    if (!token) return null;

    return await verifyAdminTokenAsync(token, tabId);
  } catch (err) {
    console.error('Error fetching admin session from cookies:', err);
    return null;
  }
}

export {
  verifyAdminToken,
  verifyAdminTokenAsync,
  revokeAdminSession,
  createSessionToken,
  getAdminByEmail,
  verifyPassword,
  recordAdminLogin,
};
