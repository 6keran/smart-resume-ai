import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import {
  getAssessmentConfigs,
  updateAssessmentConfig,
} from '@/lib/db';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

async function checkAdminAuth() {
  return Boolean(await getAuthenticatedAdmin());
}

export async function GET() {
  try {
    const isAuthed = await checkAdminAuth();
    if (!isAuthed) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const configs = await getAssessmentConfigs();
    return NextResponse.json({ configs });
  } catch (err) {
    console.error('API /api/admin/assessments/config GET error:', err);
    return NextResponse.json({ message: 'Failed to retrieve assessment configs' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const isAuthed = await checkAdminAuth();
    if (!isAuthed) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid JSON request payload.' }, { status: 400 });
    }
    const { skillSlug, questionsCount, passPercentage, timeLimitMinutes } = body;

    if (!skillSlug) {
      return NextResponse.json({ message: 'skillSlug is required.' }, { status: 400 });
    }

    const success = await updateAssessmentConfig(skillSlug, {
      questionsCount: questionsCount !== undefined ? Number(questionsCount) : undefined,
      passPercentage: passPercentage !== undefined ? Number(passPercentage) : undefined,
      timeLimitMinutes: timeLimitMinutes !== undefined ? Number(timeLimitMinutes) : undefined,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('API /api/admin/assessments/config POST error:', err);
    return NextResponse.json({ message: 'Failed to update assessment config' }, { status: 500 });
  }
}
