import { NextResponse } from 'next/server';
import { getRealAdminStats, getDetailedAnalytics } from '@/lib/db';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

export async function GET() {
  try {
    if (!(await getAuthenticatedAdmin())) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const stats = await getRealAdminStats();
    const details = await getDetailedAnalytics();

    return NextResponse.json({
      stats,
      details,
    });
  } catch (err) {
    console.error('API /api/admin/stats error:', err);
    return NextResponse.json({ message: 'Failed to retrieve admin stats.' }, { status: 500 });
  }
}
