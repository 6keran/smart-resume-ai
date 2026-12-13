import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/userSession';
import { ResumeNotFoundError, createJobApplication } from '@/lib/db';

import { externalJobUrl } from '@/lib/jobUrl';

export async function POST(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const {
      jobId,
      jobTitle,
      company,
      location,
      source,
      jobUrl,
      resumeId,
      descriptionSnippet,
      salary,
    } = body;

    const validatedUrl = externalJobUrl(jobUrl);
    if (!validatedUrl) {
      return NextResponse.json(
        { message: 'This job listing does not provide a valid external application URL.' },
        { status: 400 }
      );
    }

    if (!jobTitle || !company) {
      return NextResponse.json(
        { message: 'Job title and Company name are required.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const application = await createJobApplication(user.id, {
      jobId,
      jobTitle,
      company,
      location,
      source: source || 'External',
      jobUrl: validatedUrl,
      appliedAt: now.split('T')[0],
      status: 'Application pending',
      resumeId: resumeId || null,
      descriptionSnippet: descriptionSnippet || null,
      salary: salary || null,
    });

    return NextResponse.json({
      success: true,
      applicationId: application.id,
      externalUrl: validatedUrl,
      isAuthenticated: true,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (err instanceof ResumeNotFoundError) return NextResponse.json({ message: err.message }, { status: 404 });
    console.error('Error in application apply route:', msg);
    return NextResponse.json({ message: 'Failed to process application click' }, { status: 500 });
  }
}
