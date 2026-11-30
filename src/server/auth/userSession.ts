import 'server-only';
import { cookies, headers } from 'next/headers';
import { getUserBySessionToken, type UserProfile } from '@/server/db';
import {
  extractCookieValueFromHeader,
  extractTabIdFromHeaders,
  getUserTabCookieName,
} from '@/lib/sessionAuth';

/**
 * Extracts the user profile from the request using the tab-scoped session cookie
 * matching the request's X-Tab-Id header.
 * Returns null if X-Tab-Id is missing/invalid or the tab has no valid active session.
 */
export async function getUserFromRequest(req: Request): Promise<UserProfile | null> {
  try {
    const tabId = extractTabIdFromHeaders(req.headers);
    if (!tabId) return null;

    const cookieHeader = req.headers.get('cookie') || '';
    const token = extractCookieValueFromHeader(cookieHeader, getUserTabCookieName(tabId));
    if (!token) return null;

    return await getUserBySessionToken(token, tabId);
  } catch (err) {
    console.error('Error extracting user from request:', err);
    return null;
  }
}

/**
 * Server Component / Server Action helper to fetch currently authenticated user
 * for the active verified tab (via forwarded x-tab-id header).
 */
export async function getAuthenticatedUser(): Promise<UserProfile | null> {
  try {
    const reqHeaders = await headers();
    const tabId = extractTabIdFromHeaders(reqHeaders);
    if (!tabId) return null;

    const cookieStore = await cookies();
    const token = cookieStore.get(getUserTabCookieName(tabId))?.value;
    if (!token) return null;

    return await getUserBySessionToken(token, tabId);
  } catch (err) {
    console.error('Error fetching authenticated user from cookies:', err);
    return null;
  }
}
