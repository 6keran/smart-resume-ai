import { userAiLimit } from '@/lib/rateLimit';
import { NextResponse } from 'next/server';
import { parseNaturalLanguageJobQuery } from '@/server/services/careerIntelligence';
import { getUserFromRequest } from '@/lib/userSession';
import {
  PayloadTooLargeError,
  readJsonBody,
  tooLargeResponse,
} from '@/lib/requestLimits';

const MAX_BODY_BYTES = 8 * 1024;
const MAX_QUERY_LENGTH = 300;

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    let body: Record<string, unknown>;
    try {
      const parsed = await readJsonBody(req, MAX_BODY_BYTES);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return NextResponse.json({ message: 'Invalid JSON request payload.' }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) return tooLargeResponse(MAX_BODY_BYTES);
      return NextResponse.json({ message: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const { query } = body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return NextResponse.json({ message: 'Search query is required.' }, { status: 400 });
    }

    if (query.length > MAX_QUERY_LENGTH) {
      return NextResponse.json(
        { message: `Search query must be ${MAX_QUERY_LENGTH} characters or fewer.` },
        { status: 413 }
      );
    }

    const limited = await userAiLimit(user.id);
    if (limited) return limited;

    const parsed = await parseNaturalLanguageJobQuery(query);
    return NextResponse.json({ success: true, parsed });
  } catch (err: any) {
    console.error('[API /api/jobs/nlp-search] Error:', err);
    return NextResponse.json(
      {
        message: 'Failed to parse search query',
        ...(process.env.NODE_ENV !== 'production' && { error: err?.message }),
      },
      { status: 500 }
    );
  }
}
