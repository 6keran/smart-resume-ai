import { readJsonBody, PayloadTooLargeError, tooLargeResponse } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { ProctoringAccessError, saveWebRtcSignal, getWebRtcSignal } from '@/server/db';
import { getUserFromRequest } from '@/server/auth/userSession';
import { getAdminFromRequestAsync } from '@/server/auth/adminSession';

export async function POST(req: Request) {
  try {
    let body;
    try {
      body = await readJsonBody(req, 200 * 1024) as Record<string, any> | null;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) return tooLargeResponse(error.maxBytes);
      return NextResponse.json({ message: 'Invalid JSON payload.' }, { status: 400 });
    }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const { assessmentId, sender, type, data } = body;

    if (!assessmentId || !sender || !type || !data) {
      return NextResponse.json({ message: 'Missing required signaling parameters' }, { status: 400 });
    }

    if (type !== 'offer' && type !== 'answer' && type !== 'candidate') {
      return NextResponse.json({ message: 'Invalid signaling type' }, { status: 400 });
    }

    if (sender !== 'candidate' && sender !== 'admin') {
      return NextResponse.json({ message: 'Invalid sender type' }, { status: 400 });
    }

    let candidateId: string | undefined;
    if (sender === 'admin') {
      const admin = await getAdminFromRequestAsync(req);
      if (!admin || admin.role !== 'ADMIN') {
        return NextResponse.json({ message: 'Unauthorized administrator credentials required' }, { status: 401 });
      }
    } else {
      const user = await getUserFromRequest(req);
      if (!user) {
        return NextResponse.json({ message: 'Unauthorized candidate credentials required' }, { status: 401 });
      }
      candidateId = user.id;
    }
    if ((sender === 'admin' && type === 'offer') || (sender === 'candidate' && type === 'answer')) {
      return NextResponse.json({ message: 'Invalid signal for this sender.' }, { status: 400 });
    }
    await saveWebRtcSignal(assessmentId, sender, type, data, candidateId);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (err instanceof ProctoringAccessError) return NextResponse.json({ message: err.message }, { status: err.status });
    if (err instanceof PayloadTooLargeError) return tooLargeResponse(err.maxBytes);
    console.error('Error in POST /api/proctoring/signal:', errorMsg);
    return NextResponse.json({ message: 'Failed to save WebRTC signal' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const assessmentId = searchParams.get('assessmentId');
    const forRoleParam = searchParams.get('for') || 'admin';
    if (forRoleParam !== 'admin' && forRoleParam !== 'candidate') {
      return NextResponse.json({ message: 'Invalid role parameter' }, { status: 400 });
    }
    const forRole = forRoleParam as 'candidate' | 'admin';

    if (!assessmentId) {
      return NextResponse.json({ message: 'assessmentId is required' }, { status: 400 });
    }

    let candidateId: string | undefined;
    if (forRole === 'admin') {
      const admin = await getAdminFromRequestAsync(req);
      if (!admin || admin.role !== 'ADMIN') {
        return NextResponse.json({ message: 'Unauthorized administrator credentials required' }, { status: 401 });
      }
    } else {
      const user = await getUserFromRequest(req);
      if (!user) {
        return NextResponse.json({ message: 'Unauthorized candidate credentials required' }, { status: 401 });
      }
      candidateId = user.id;
    }

    const signal = await getWebRtcSignal(assessmentId, forRole, candidateId);
    if (!signal) return NextResponse.json({ message: 'Session not found.' }, { status: 404 });
    return NextResponse.json({ success: true, signal });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (err instanceof ProctoringAccessError) return NextResponse.json({ message: err.message }, { status: err.status });
    console.error('Error in GET /api/proctoring/signal:', errorMsg);
    return NextResponse.json({ message: 'Failed to retrieve signal' }, { status: 500 });
  }
}
