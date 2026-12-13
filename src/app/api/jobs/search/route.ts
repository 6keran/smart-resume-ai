import { PayloadTooLargeError, readJsonBody } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import { executeJobSearch } from '@/lib/jobs/search';
import { JobSearchParams } from '@/lib/jobs/types';
import { recordJobSearchEvent } from '@/lib/db';
import { getOrCreateVisitorId } from '@/lib/visitor';
import { getUserFromRequest } from '@/lib/userSession';

import { validateSearchParams } from '@/server/services/jobs/validateSearchParams';
import { jobSearchLimit } from '@/lib/rateLimit';

function stringArray(value: unknown, maxItems: number, maxLength: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeCandidateContext(value: unknown): JobSearchParams['candidateContext'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const context = value as Record<string, unknown>;
  const yearsOfExperience = typeof context.yearsOfExperience === 'number' &&
    Number.isFinite(context.yearsOfExperience) && context.yearsOfExperience >= 0 && context.yearsOfExperience <= 80
    ? context.yearsOfExperience
    : undefined;

  const education = Array.isArray(context.education)
    ? context.education.slice(0, 12).flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const record = item as Record<string, unknown>;
        return [{
          degree: typeof record.degree === 'string' ? record.degree.trim().slice(0, 120) : '',
          institution: typeof record.institution === 'string' ? record.institution.trim().slice(0, 120) : '',
        }];
      })
    : undefined;

  const projects = Array.isArray(context.projects)
    ? context.projects.slice(0, 12).flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const record = item as Record<string, unknown>;
        return [{
          title: typeof record.title === 'string' ? record.title.trim().slice(0, 120) : '',
          description: typeof record.description === 'string' ? record.description.trim().slice(0, 500) : '',
          technologies: stringArray(record.technologies, 20, 80) || [],
        }];
      })
    : undefined;

  return {
    skills: stringArray(context.skills, 50, 80),
    headline: typeof context.headline === 'string' ? context.headline.trim().slice(0, 200) : undefined,
    yearsOfExperience,
    education,
    projects,
    experience: Array.isArray(context.experience)
      ? context.experience.slice(0, 20).flatMap((item) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
          const record = item as Record<string, unknown>;
          return [{
            role: typeof record.role === 'string' ? record.role.trim().slice(0, 120) : '',
            company: typeof record.company === 'string' ? record.company.trim().slice(0, 120) : '',
            bulletPoints: stringArray(record.bulletPoints, 12, 300) || [],
          }];
        })
      : undefined,
    detectedKeywords: stringArray(context.detectedKeywords, 80, 80),
  };
}

export async function GET(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const limited = await jobSearchLimit(req, user.id);
    if (limited) return limited;

    const { searchParams } = new URL(req.url);

    const params: JobSearchParams = {
      keywords: searchParams.get('q') || searchParams.get('keywords') || '',
      location: searchParams.get('location') || '',
      radiusKm: searchParams.get('radius') ? Number(searchParams.get('radius')) : undefined,
      workplaceType: (searchParams.get('workplace') as JobSearchParams['workplaceType']) || 'all',
      employmentType: (searchParams.get('type') as JobSearchParams['employmentType']) || 'all',
      experienceLevel: (searchParams.get('experience') as JobSearchParams['experienceLevel']) || 'all',
      salaryMin: searchParams.get('salaryMin') ? Number(searchParams.get('salaryMin')) : undefined,
      postedWithinDays: searchParams.get('days') ? Number(searchParams.get('days')) : undefined,
      sortBy: (searchParams.get('sortBy') as JobSearchParams['sortBy']) || 'relevance',
      page: searchParams.get('page') ? Number(searchParams.get('page')) : 1,
      limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : 15,
      bypassCache: searchParams.get('refresh') === 'true',
    };

    // If resume skills passed in query string (comma separated)
    const skillsParam = searchParams.get('skills');
    if (skillsParam) {
      params.resumeSkills = skillsParam.split(',').map((s) => s.trim()).filter(Boolean);
    }

    const validationError = validateSearchParams(params);
    if (validationError) {
      return NextResponse.json({ message: validationError }, { status: 400 });
    }

    const results = await executeJobSearch(params);

    // Record job search event in database
    try {
      const visitorId = await getOrCreateVisitorId(req);
      await recordJobSearchEvent({
        visitorId,
        userId: user?.id,
        query: params.keywords || (params.resumeSkills ? params.resumeSkills.join(', ') : 'All Opportunities'),
        location: params.location || 'India',
        provider: results.activeSources?.[0] || 'LinkedIn',
        resultsCount: results.totalJobs || (results.jobs ? results.jobs.length : 0),
      });
    } catch (dbErr) {
      console.error('[DB Event Error] Failed to persist job search:', dbErr);
    }

    return NextResponse.json(results);
  } catch (err: unknown) {
    console.error('[API /api/jobs/search GET Error]:', err);
    return NextResponse.json(
      { message: 'Live job search is temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const limited = await jobSearchLimit(req, user.id);
    if (limited) return limited;

    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > 32_768) {
      return NextResponse.json({ message: 'Search request is too large.' }, { status: 413 });
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await readJsonBody(req, 32_768);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid request body');
      body = parsed as Record<string, unknown>;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) return NextResponse.json({ message: 'Search request is too large.' }, { status: 413 });
      return NextResponse.json({ message: 'Invalid search request.' }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);

    const params: JobSearchParams = {
      keywords: (body.keywords ?? searchParams.get('q') ?? '') as string,
      location: (body.location ?? searchParams.get('location') ?? '') as string,
      radiusKm: body.radiusKm ? Number(body.radiusKm) : undefined,
      workplaceType: (body.workplaceType || 'all') as JobSearchParams['workplaceType'],
      employmentType: (body.employmentType || 'all') as JobSearchParams['employmentType'],
      experienceLevel: (body.experienceLevel || 'all') as string,
      salaryMin: body.salaryMin ? Number(body.salaryMin) : undefined,
      postedWithinDays: body.postedWithinDays ? Number(body.postedWithinDays) : undefined,
      sortBy: (body.sortBy || 'relevance') as JobSearchParams['sortBy'],
      page: body.page ? Number(body.page) : 1,
      limit: body.limit ? Number(body.limit) : 15,
      bypassCache: body.bypassCache === true || searchParams.get('refresh') === 'true',
      // Personalized candidate resume context
      resumeSkills: stringArray(body.resumeSkills, 50, 80),
      resumeHeadline: typeof body.resumeHeadline === 'string' ? body.resumeHeadline.slice(0, 200) : undefined,
      resumeYearsExp: typeof body.resumeYearsExp === 'number' ? body.resumeYearsExp : undefined,
      candidateContext: sanitizeCandidateContext(body.candidateContext),
    };

    const validationError = validateSearchParams(params);
    if (validationError) {
      return NextResponse.json({ message: validationError }, { status: 400 });
    }

    const results = await executeJobSearch(params);

    // Record job search event in database
    try {
      const visitorId = await getOrCreateVisitorId(req);
      await recordJobSearchEvent({
        visitorId,
        userId: user?.id,
        query: params.keywords || (params.resumeSkills ? params.resumeSkills.join(', ') : 'All Opportunities'),
        location: params.location || 'India',
        provider: results.activeSources?.[0] || 'LinkedIn',
        resultsCount: results.totalJobs || (results.jobs ? results.jobs.length : 0),
      });
    } catch (dbErr) {
      console.error('[DB Event Error] Failed to persist job search (POST):', dbErr);
    }

    return NextResponse.json(results);
  } catch (err: unknown) {
    console.error('[API /api/jobs/search POST Error]:', err);
    return NextResponse.json(
      { message: 'Live job search is temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
