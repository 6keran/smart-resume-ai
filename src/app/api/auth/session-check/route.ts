import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/userSession';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { authenticated: false },
      {
        status: 401,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, private' },
      }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: user.id,
        role: user.role,
      },
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, private' },
    }
  );
}
