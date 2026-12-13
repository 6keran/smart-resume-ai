import { userAiLimit } from '@/lib/rateLimit';
import { NextResponse } from 'next/server';
import { tailorResumeToJob } from '@/lib/gemini';
import { validateResumeDocument } from '@/lib/resumeValidator';
import { getUserFromRequest } from '@/lib/userSession';
import {
  PayloadTooLargeError,
  readJsonBody,
  textLimitResponse,
  tooLargeResponse,
} from '@/lib/requestLimits';

const MAX_BODY_BYTES = 300 * 1024;

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return tooLargeResponse(MAX_BODY_BYTES);
    return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
  }

  try {
    const { resumeText, jobTitle, company, jobDescription, allowUncertainOverride } = body;
    const tooLarge = textLimitResponse('Resume text', resumeText) ?? textLimitResponse('Job description', jobDescription);
    if (tooLarge) return tooLarge;

    if (typeof resumeText !== 'string' || !resumeText.trim() || typeof jobDescription !== 'string' || !jobDescription.trim()) {
      return NextResponse.json(
        { message: 'Both resume content and target job description are required for tailoring.' },
        { status: 400 }
      );
    }

    // Enforce document validation to prevent non-resume documents from bypassing validation
    const validation = validateResumeDocument(resumeText, { allowUncertainOverride: Boolean(allowUncertainOverride) });
    if (!validation.isValid) {
      return NextResponse.json(
        {
          message: validation.message,
          validation,
        },
        { status: 422 }
      );
    }

    const limited = await userAiLimit(user.id);
    if (limited) return limited;

    const result = await tailorResumeToJob(
      resumeText,
      typeof jobTitle === 'string' && jobTitle.trim() ? jobTitle.trim().slice(0, 200) : 'Target Role',
      typeof company === 'string' && company.trim() ? company.trim().slice(0, 200) : 'Target Company',
      jobDescription
    );

    return NextResponse.json(result);
  } catch (err) {
    console.error('API /api/resume/tailor error:', err);
    return NextResponse.json(
      { message: 'Unable to tailor resume for the target job at this time.' },
      { status: 500 }
    );
  }
}
