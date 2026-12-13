import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import {
  getProctoringSummary,
  recordProctoringEvent,
  getDb,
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

    const summary = await getProctoringSummary();
    return NextResponse.json(summary);
  } catch (err) {
    console.error('API /api/admin/proctoring GET error:', err);
    return NextResponse.json({ message: 'Failed to retrieve proctoring data' }, { status: 500 });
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
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const { action, assessmentId, reason } = body;

    if (!assessmentId) {
      return NextResponse.json({ message: 'Missing assessmentId' }, { status: 400 });
    }

    const db = getDb();

    if (action === 'terminate') {
      await db.prepare(`
        UPDATE assessments
        SET status = 'terminated', passed = 0
        WHERE id = ?
      `).run(assessmentId);

      await recordProctoringEvent(
        assessmentId,
        'ADMIN_TERMINATED',
        'violation',
        reason || 'Assessment terminated by proctoring administrator.'
      );

      try {
        const { endLiveProctoringSession } = await import('@/server/db');
        await endLiveProctoringSession(assessmentId, 'terminated');
      } catch {}

      return NextResponse.json({ success: true, message: 'Assessment terminated successfully' });
    }

    if (action === 'warn') {
      await recordProctoringEvent(
        assessmentId,
        'ADMIN_WARNING_ISSUED',
        'warning',
        reason || 'Formal warning issued by proctoring administrator.'
      );

      return NextResponse.json({ success: true, message: 'Warning recorded in session audit' });
    }

    return NextResponse.json({ message: 'Invalid proctoring action' }, { status: 400 });
  } catch (err) {
    console.error('API /api/admin/proctoring POST error:', err);
    return NextResponse.json({ message: 'Failed to perform proctoring action' }, { status: 500 });
  }
}
