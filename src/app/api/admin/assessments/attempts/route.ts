import { adminPagination } from '@/lib/adminPagination';
import { NextResponse } from 'next/server';
import {
  getAdminAssessmentAttempts,
  getAssessmentAttemptDetail,
} from '@/lib/db';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

async function checkAdminAuth() {
  return Boolean(await getAuthenticatedAdmin());
}

export async function GET(req: Request) {
  try {
    const isAuthed = await checkAdminAuth();
    if (!isAuthed) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (id) {
      const detail = await getAssessmentAttemptDetail(id);
      if (!detail) {
        return NextResponse.json({ message: 'Assessment attempt not found' }, { status: 404 });
      }
      return NextResponse.json(detail);
    }

    const pagination = adminPagination(searchParams, 50);
    if (pagination instanceof Response) return pagination;
    const { page, limit } = pagination;

    const result = await getAdminAssessmentAttempts(limit, page);
    return NextResponse.json(result);
  } catch (err) {
    console.error('API /api/admin/assessments/attempts GET error:', err);
    return NextResponse.json({ message: 'Failed to retrieve assessment attempts' }, { status: 500 });
  }
}
