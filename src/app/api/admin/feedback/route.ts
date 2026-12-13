import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { updateFeedbackStatus } from '@/lib/db';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

export async function PATCH(req: Request) {
  try {
    if (!(await getAuthenticatedAdmin())) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json({ message: 'Feedback ID and status are required' }, { status: 400 });
    }

    const updated = await updateFeedbackStatus(id, status);
    if (!updated) {
      return NextResponse.json({ message: 'Feedback item not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Status updated' });
  } catch (err) {
    console.error('API /api/admin/feedback PATCH error:', err);
    return NextResponse.json({ message: 'Failed to update feedback status.' }, { status: 500 });
  }
}
