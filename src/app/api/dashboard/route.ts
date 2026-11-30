import { NextResponse } from 'next/server';
import { getRealAdminStats } from '@/lib/db';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

export async function GET() {
  try {
    if (!(await getAuthenticatedAdmin())) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const stats = await getRealAdminStats();
    return NextResponse.json(stats);
  } catch (err) {
    console.error('API /api/dashboard error:', err);
    return NextResponse.json({ message: 'Error retrieving dashboard metrics.' }, { status: 500 });
  }
}
