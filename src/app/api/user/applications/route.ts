import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/userSession';
import {
  getUserJobApplications,
  ResumeNotFoundError,
  createJobApplication,
  updateJobApplication,
  deleteJobApplication,
  deleteJobApplicationByJobId,
} from '@/lib/db';

import { externalJobUrl } from '@/lib/jobUrl';

export async function GET(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const applications = await getUserJobApplications(user.id);
    return NextResponse.json({ applications });
  } catch (err) {
    console.error('Error fetching job applications:', err);
    return NextResponse.json({ message: 'Failed to fetch applications' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid JSON request payload.' }, { status: 400 });
    }
    const {
      jobTitle,
      company,
      location,
      source,
      jobUrl,
      appliedAt,
      status,
      notes,
      jobId,
      resumeId,
      appliedConfirmedAt,
      descriptionSnippet,
      salary,
    } = body;

    if (!jobTitle || !company) {
      return NextResponse.json(
        { message: 'Job title and Company name are required.' },
        { status: 400 }
      );
    }

    const normalizedJobUrl = externalJobUrl(jobUrl);
    if (jobUrl != null && jobUrl !== '' && !normalizedJobUrl) {
      return NextResponse.json(
        { message: 'Job URL must be a valid http(s) address.' },
        { status: 400 }
      );
    }

    const application = await createJobApplication(user.id, {
      jobId,
      jobTitle,
      company,
      location,
      source,
      jobUrl: normalizedJobUrl || undefined,
      appliedAt,
      status,
      notes,
      resumeId,
      appliedConfirmedAt,
      descriptionSnippet,
      salary,
    });

    try {
      const { recordStudentReadinessSnapshot, clearStudentContextCache } = await import('@/server/services/unifiedStudentContext');
      clearStudentContextCache(user.id);
      await recordStudentReadinessSnapshot(
        user.id,
        'application_submitted',
        `Tracked job application: ${jobTitle} at ${company}`
      );
    } catch (snapErr) {
      console.warn('[createJobApplication] Non-blocking snapshot error:', snapErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Job application created.',
      application,
    });
  } catch (err: any) {
    if (err instanceof ResumeNotFoundError) return NextResponse.json({ message: err.message }, { status: 404 });
    console.error('Error creating job application:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to create application' },
      { status: 400 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid JSON request payload.' }, { status: 400 });
    }
    const {
      id,
      jobTitle,
      company,
      location,
      source,
      jobUrl,
      appliedAt,
      status,
      notes,
      resumeId,
      appliedConfirmedAt,
      descriptionSnippet,
      salary,
    } = body;

    if (!id) {
      return NextResponse.json(
        { message: 'Application ID is required.' },
        { status: 400 }
      );
    }

    const normalizedJobUrl = externalJobUrl(jobUrl);
    if (jobUrl != null && jobUrl !== '' && !normalizedJobUrl) {
      return NextResponse.json(
        { message: 'Job URL must be a valid http(s) address.' },
        { status: 400 }
      );
    }

    const updated = await updateJobApplication(user.id, id, {
      jobTitle,
      company,
      location,
      source,
      jobUrl: jobUrl === undefined ? undefined : (normalizedJobUrl ?? ''),
      appliedAt,
      status,
      notes,
      resumeId,
      appliedConfirmedAt,
      descriptionSnippet,
      salary,
    });

    try {
      const { clearStudentContextCache } = await import('@/server/services/unifiedStudentContext');
      clearStudentContextCache(user.id);
    } catch {}

    return NextResponse.json({
      success: true,
      message: 'Job application updated.',
      application: updated,
    });
  } catch (err: any) {
    if (err instanceof ResumeNotFoundError) return NextResponse.json({ message: err.message }, { status: 404 });
    console.error('Error updating job application:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to update application' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(req.url);
    let id = url.searchParams.get('id');
    const jobId = url.searchParams.get('jobId');

    if (!id && !jobId) {
      const body = await readRequestObject(req, { allowEmpty: true });
      if (body instanceof Response) return body;
      id = body.id;
    }

    if (id) {
      const deleted = await deleteJobApplication(user.id, id);
      if (!deleted) {
        return NextResponse.json(
          { message: 'Application not found or unauthorized.' },
          { status: 404 }
        );
      }

      try {
        const { clearStudentContextCache } = await import('@/server/services/unifiedStudentContext');
        clearStudentContextCache(user.id);
      } catch {}

      return NextResponse.json({
        success: true,
        message: 'Job application deleted.',
      });
    }

    if (jobId) {
      const deleted = await deleteJobApplicationByJobId(user.id, jobId);
      if (!deleted) {
        return NextResponse.json(
          { message: 'Saved job not found or unauthorized.' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Saved job removed.',
      });
    }

    return NextResponse.json(
      { message: 'Application ID or Job ID is required.' },
      { status: 400 }
    );
  } catch (err: any) {
    console.error('Error deleting job application:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to delete application' },
      { status: 400 }
    );
  }
}
