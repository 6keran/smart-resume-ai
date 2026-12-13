import { readJsonBody, PayloadTooLargeError, tooLargeResponse } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { updateLiveProctoringHeartbeat, getLiveProctoringSessionDetail } from '@/server/db';
import { getUserFromRequest } from '@/server/auth/userSession';
import { getAdminFromRequestAsync } from '@/server/auth/adminSession';

export async function POST(req: Request) {
  try {
    let body;
    try {
      body = await readJsonBody(req, 8 * 1024) as Record<string, any> | null;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) return tooLargeResponse(error.maxBytes);
      return NextResponse.json({ message: 'Invalid JSON payload.' }, { status: 400 });
    }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const {
      assessmentId,
      status,
      cameraStatus,
      streamHealth,
      frameRate,
      resolution,
    } = body;

    if (!assessmentId) {
      return NextResponse.json({ message: 'assessmentId is required' }, { status: 400 });
    }

    const admin = await getAdminFromRequestAsync(req);
    const user = await getUserFromRequest(req);

    const isAdmin = Boolean(admin && admin.role === 'ADMIN');
    if (!user && !isAdmin) {
      return NextResponse.json({ message: 'Unauthorized. Authentication required.' }, { status: 401 });
    }

    const session = await getLiveProctoringSessionDetail(assessmentId);
    if (!session) {
      return NextResponse.json({ message: 'Session not found' }, { status: 404 });
    }

    // Ownership check: non-admin must own this session
    if (!isAdmin && (!user || session.user_id !== user.id)) {
      return NextResponse.json({ message: 'Forbidden. You do not own this proctoring session.' }, { status: 403 });
    }

    if (session.completed_at) return NextResponse.json({ message: 'Assessment has ended.' }, { status: 403 });
    const result = await updateLiveProctoringHeartbeat(assessmentId, {
      status,
      cameraStatus,
      streamHealth,
      frameRate,
      resolution,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('Error in POST /api/proctoring/heartbeat:', errorMsg);
    return NextResponse.json({ message: 'Failed to record heartbeat.' }, { status: 500 });
  }
}
