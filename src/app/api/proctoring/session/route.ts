import { readJsonBody, PayloadTooLargeError, tooLargeResponse } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import {
  upsertLiveProctoringSession,
  ProctoringAccessError,
  getLiveProctoringSessionDetail,
} from '@/server/db';
import { getUserFromRequest } from '@/server/auth/userSession';
import { getAdminFromRequestAsync } from '@/server/auth/adminSession';
import { getOrCreateVisitorId } from '@/lib/visitor';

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
      skill,
      status = 'waiting_camera',
      cameraStatus = 'prompt',
      streamHealth = 'unknown',
      frameRate = 0,
      resolution = 'unknown',
      consentGiven,
      candidateName,
      candidateEmail,
    } = body;

    if (!assessmentId || typeof assessmentId !== 'string') {
      return NextResponse.json({ message: 'assessmentId is required' }, { status: 400 });
    }

    const admin = await getAdminFromRequestAsync(req);
    const user = await getUserFromRequest(req);

    const isAdmin = Boolean(admin && admin.role === 'ADMIN');
    if (!user && !isAdmin) {
      return NextResponse.json({ message: 'Unauthorized. Authentication required.' }, { status: 401 });
    }

    // The database checks the assessment and session owner under the same transaction.
    const visitorId = await getOrCreateVisitorId(req);
    const effectiveName = candidateName || user?.name || 'Candidate';
    const effectiveEmail = candidateEmail || user?.email || (visitorId ? `visitor_${visitorId.slice(0, 8)}` : null);

    const result = await upsertLiveProctoringSession({
      assessmentId,
      userId: user?.id || null,
      candidateName: effectiveName,
      candidateEmail: effectiveEmail,
      skill: skill || 'Technical',
      status,
      cameraStatus,
      streamHealth,
      frameRate,
      resolution,
      consentGiven: !isAdmin && typeof consentGiven === 'boolean' ? consentGiven : undefined,
      isAdmin,
      claimOwner: isAdmin && body.claimOwner === true,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (err instanceof ProctoringAccessError) return NextResponse.json({ message: err.message }, { status: err.status });
    console.error('Error in POST /api/proctoring/session:', errorMsg);
    return NextResponse.json({ message: 'Failed to update proctoring session.' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const assessmentId = searchParams.get('assessmentId');

    if (!assessmentId) {
      return NextResponse.json({ message: 'assessmentId is required' }, { status: 400 });
    }

    const admin = await getAdminFromRequestAsync(req);
    const user = await getUserFromRequest(req);

    const isAdmin = Boolean(admin && admin.role === 'ADMIN');
    if (!user && !isAdmin) {
      return NextResponse.json({ message: 'Unauthorized. Authentication required.' }, { status: 401 });
    }

    const detail = await getLiveProctoringSessionDetail(assessmentId);
    if (!detail) {
      return NextResponse.json({ message: 'Session not found' }, { status: 404 });
    }

    // Non-admin candidates can only access their own session. Ownerless rows
    // are admin-only to prevent cross-user disclosure.
    if (!isAdmin && (!detail.user_id || !user || detail.user_id !== user.id)) {
      return NextResponse.json({ message: 'Forbidden. You do not own this proctoring session.' }, { status: 403 });
    }

    return NextResponse.json(detail);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('Error in GET /api/proctoring/session:', errorMsg);
    return NextResponse.json({ message: 'Failed to fetch session detail.' }, { status: 500 });
  }
}
