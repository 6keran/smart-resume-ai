import { userAiLimit } from '@/lib/rateLimit';
import { NextResponse } from 'next/server';
import { improveResumeSection } from '@/lib/gemini';
import { getUserFromRequest } from '@/lib/userSession';
import {
  PayloadTooLargeError,
  readJsonBody,
  textLimitResponse,
  tooLargeResponse,
} from '@/lib/requestLimits';

const MAX_BODY_BYTES = 96 * 1024;

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ message: 'Invalid JSON request body.' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return tooLargeResponse(MAX_BODY_BYTES);
    return NextResponse.json({ message: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const { sectionName, originalContent, jobDescription, jobTitle } = body;
    const tooLarge = textLimitResponse('Section content', originalContent) ?? textLimitResponse('Job description', jobDescription);
    if (tooLarge) return tooLarge;

    if (!originalContent || typeof originalContent !== 'string' || !originalContent.trim()) {
      return NextResponse.json(
        { message: 'Original content is required and cannot be empty.' },
        { status: 400 }
      );
    }

    const limited = await userAiLimit(user.id);
    if (limited) return limited;

    const result = await improveResumeSection(
      typeof sectionName === 'string' && sectionName.trim() ? sectionName.trim().slice(0, 120) : 'Resume Section',
      originalContent.trim(),
      typeof jobDescription === 'string' && jobDescription.trim() ? jobDescription.trim() : undefined,
      typeof jobTitle === 'string' && jobTitle.trim() ? jobTitle.trim().slice(0, 200) : undefined
    );

    return NextResponse.json({
      improvedContent: result.improvedContent,
      reasoning: result.reasoning,
      metricImpact: result.metricImpact,
    });
  } catch (err) {
    console.error('API /api/resume/improve error:', err);
    return NextResponse.json(
      { message: 'Unable to improve resume content at this moment.' },
      { status: 500 }
    );
  }
}
