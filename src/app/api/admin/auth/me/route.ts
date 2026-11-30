import { NextResponse } from 'next/server';
import { getAdminFromRequestAsync } from '@/server/auth/adminSession';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const payload = await getAdminFromRequestAsync(req);
    if (!payload || payload.role !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Unauthorized' },
        {
          status: 401,
          headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, private' },
        }
      );
    }

    return NextResponse.json(
      {
        admin: {
          id: payload.sub,
          email: payload.email,
          role: payload.role,
        },
      },
      {
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, private' },
      }
    );
  } catch (err) {
    console.error('Admin me error:', err);
    return NextResponse.json(
      { message: 'Unauthorized' },
      {
        status: 401,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, private' },
      }
    );
  }
}
