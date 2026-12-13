import { PayloadTooLargeError, readJsonBody } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { getJobSearchSuggestions, JobSearchSuggestionField } from '@/server/services/jobs/suggestions';
import { getUserFromRequest } from '@/lib/userSession';

const MAX_REQUEST_BYTES = 2_048;
const MAX_QUERY_LENGTH = 80;

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ message: 'Suggestion request is too large.' }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await readJsonBody(req, MAX_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return NextResponse.json({ message: 'Suggestion request is too large.' }, { status: 413 });
    return NextResponse.json({ message: 'Invalid suggestion request.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ message: 'Invalid suggestion request.' }, { status: 400 });
  }

  const { field, query } = body as Record<string, unknown>;
  if (field !== 'keywords' && field !== 'location' && field !== 'role' && field !== 'skill') {
    return NextResponse.json({ message: 'Unsupported suggestion field.' }, { status: 400 });
  }
  if (typeof query !== 'string' || query.length > MAX_QUERY_LENGTH) {
    return NextResponse.json({ message: 'Search text must be 80 characters or fewer.' }, { status: 400 });
  }

  const suggestions = getJobSearchSuggestions(field as JobSearchSuggestionField, query);
  return NextResponse.json(
    { suggestions },
    { headers: { 'Cache-Control': 'private, max-age=60' } }
  );
}
