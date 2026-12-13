import { NextResponse } from 'next/server';
import { checkAnonymousAtsRateLimit, quotaResponse, userAiLimit } from '@/lib/rateLimit';
import { verifyAtsChallenge } from '@/server/auth/atsChallenge';
import { getAdminFromRequestAsync } from '@/server/auth/adminSession';
import { analyzeResume } from '@/lib/gemini';
import { extractResumeText } from '@/lib/extractResumeText';
import { validateResumeDocument } from '@/lib/resumeValidator';
import { recordResumeUpload, recordResumeAnalysis } from '@/lib/db';
import { getOrCreateVisitorId, readVisitorCookie, VISITOR_COOKIE_NAME } from '@/lib/visitor';
import { getUserFromRequest } from '@/lib/userSession';
import { performAdvancedResumeAudit } from '@/server/services/resumeIntelligence';
import { normalizeAtsInput } from '@/server/services/deterministicAtsEngine';
import {
  PayloadTooLargeError,
  hasOversizedBody,
  readJsonBody,
  readFormBody,
  textLimitResponse,
  tooLargeResponse,
} from '@/lib/requestLimits';

const MAX_UPLOAD_BODY_BYTES = 12 * 1024 * 1024;
const MAX_JSON_BODY_BYTES = 256 * 1024;

export async function POST(req: Request) {
  try {
    const multipart = req.headers.get('content-type')?.includes('multipart/form-data');
    const maxBodyBytes = multipart ? MAX_UPLOAD_BODY_BYTES : MAX_JSON_BODY_BYTES;
    if (hasOversizedBody(req, maxBodyBytes)) return tooLargeResponse(maxBodyBytes);

    const user = await getUserFromRequest(req);
    const admin = user ? null : await getAdminFromRequestAsync(req);
    const actorId = user?.id || admin?.sub;
    const anonymousQuota = actorId ? null : await checkAnonymousAtsRateLimit(req);
    if (anonymousQuota && !anonymousQuota.allowed) return quotaResponse(anonymousQuota);
    const denied = actorId ? await userAiLimit(actorId) : await verifyAtsChallenge(req);
    if (denied) return denied;

    let resumeText = '';
    let extractedMeta: { fileName?: string; wordCount?: number; fileType?: string } = {};

    let jobDescription = '';
    let jobTitle = '';
    let company = '';
    let allowUncertainOverride = false;

    if (multipart) {
      let formData: FormData;
      try {
        formData = await readFormBody(req, MAX_UPLOAD_BODY_BYTES);
      } catch (error) {
        if (error instanceof PayloadTooLargeError) return tooLargeResponse(error.maxBytes);
        return NextResponse.json({ message: 'Invalid form data.' }, { status: 400 });
      }
      const file = formData.get('file');
      const rawJd = formData.get('jobDescription');
      if (typeof rawJd === 'string') {
        const tooLarge = textLimitResponse('Job description', rawJd);
        if (tooLarge) return tooLarge;
        jobDescription = rawJd.trim();
      }
      const rawJobTitle = formData.get('jobTitle');
      if (typeof rawJobTitle === 'string') {
        jobTitle = rawJobTitle.trim().slice(0, 200);
      }
      const rawCompany = formData.get('company');
      if (typeof rawCompany === 'string') {
        company = rawCompany.trim().slice(0, 200);
      }
      const rawOverride = formData.get('allowUncertainOverride');
      if (rawOverride === 'true') {
        allowUncertainOverride = true;
      }

      if (!(file instanceof File)) {
        return NextResponse.json(
          { message: 'No file was provided. Please upload a valid PDF or DOCX file.' },
          { status: 400 }
        );
      }

      // Reject oversize files before buffering them into memory.
      if (file.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { message: 'File size exceeds the 10MB limit. Please upload a smaller resume document.' },
          { status: 413 }
        );
      }

      // Read file buffer
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // Perform text extraction
      try {
        const extraction = await extractResumeText(buffer, file.name, file.type);
        resumeText = extraction.text;
        extractedMeta = {
          fileName: extraction.fileName,
          wordCount: extraction.wordCount,
          fileType: extraction.fileType,
        };
      } catch (extractError: unknown) {
        const errorMsg =
          extractError instanceof Error
            ? extractError.message
            : 'Unable to read this resume. Please upload a valid PDF or DOCX file.';
        return NextResponse.json({ message: errorMsg }, { status: 400 });
      }
    } else {
      // JSON payload
      try {
        const body = (await readJsonBody(req, MAX_JSON_BODY_BYTES)) as Record<string, unknown>;
        resumeText = typeof body.resumeText === 'string' ? body.resumeText : '';
        if (typeof body.jobDescription === 'string') {
          const tooLarge = textLimitResponse('Job description', body.jobDescription);
          if (tooLarge) return tooLarge;
          jobDescription = body.jobDescription.trim();
        }
        if (typeof body.jobTitle === 'string') {
          jobTitle = body.jobTitle.trim().slice(0, 200);
        }
        if (typeof body.company === 'string') {
          company = body.company.trim().slice(0, 200);
        }
        if (body.allowUncertainOverride === true || body.allowUncertainOverride === 'true') {
          allowUncertainOverride = true;
        }
        if (body.fileName) {
          extractedMeta.fileName = String(body.fileName).slice(0, 255);
        }
      } catch (error) {
        if (error instanceof PayloadTooLargeError) return tooLargeResponse(MAX_JSON_BODY_BYTES);
        return NextResponse.json(
          { message: 'Invalid JSON request payload.' },
          { status: 400 }
        );
      }
    }

    const tooLarge = textLimitResponse('Resume text', resumeText);
    if (tooLarge) return tooLarge;

    // Universal input normalization to guarantee deterministic scoring
    resumeText = normalizeAtsInput(resumeText);
    if (jobDescription) {
      jobDescription = normalizeAtsInput(jobDescription);
    }

    // 1. Structural and Document-Type Validation
    // Validates whether the document is authentic resume/CV before any ATS analysis
    const validation = validateResumeDocument(resumeText, {
      fileName: extractedMeta.fileName,
      allowUncertainOverride,
    });

    if (!validation.isValid) {
      return NextResponse.json(
        {
          message: validation.message,
          validation,
        },
        { status: 422 }
      );
    }

    // Run AI / ATS analysis with optional job description context
    const result = await analyzeResume(resumeText, jobDescription, jobTitle, company);

    // Merge actual extracted metadata if available
    if (extractedMeta.wordCount) {
      result.wordCount = extractedMeta.wordCount;
    }

    // Run deterministic Advanced Resume Intelligence audit (section-level scores, evidence checks, readability)
    try {
      const advancedAudit = performAdvancedResumeAudit(resumeText, jobDescription, jobTitle, company);
      if (advancedAudit.sectionScores) {
        result.sectionScores = advancedAudit.sectionScores;
      }
      if (advancedAudit.evidenceConsistency) {
        result.evidenceConsistency = advancedAudit.evidenceConsistency;
      }
      if (advancedAudit.duplicateContent) {
        result.duplicateContent = advancedAudit.duplicateContent;
      }
      if (advancedAudit.readability) {
        result.readabilityMetrics = advancedAudit.readability;
      }
      if (advancedAudit.missingInformation) {
        result.missingInformationAlerts = advancedAudit.missingInformation;
      }
      if (advancedAudit.jobAlignment) {
        result.jobAlignmentAnalysis = advancedAudit.jobAlignment;
      }
    } catch (auditErr) {
      console.warn('[Resume Intelligence] Non-blocking audit error:', auditErr);
    }

    // Persist real upload and analysis to database
    let createdResumeId: string | null = null;
    let assignedVisitorId: string | null = null;
    try {
      const visitorId = await getOrCreateVisitorId(req);
      assignedVisitorId = visitorId;
      const resumeId = await recordResumeUpload({
        visitorId,
        userId: user?.id,
        filename: extractedMeta.fileName || 'Pasted-Resume.txt',
        fileType: extractedMeta.fileType || 'raw-text',
        parsedSuccessfully: true,
      });
      createdResumeId = resumeId;

      await recordResumeAnalysis({
        visitorId,
        userId: user?.id,
        resumeId,
        fileType: extractedMeta.fileType || 'raw-text',
        atsScore: result.overallAtsScore,
        keywordScore: result.keywordMatchScore,
        formattingScore: result.formattingScore,
        sectionScore: result.sectionScore,
        analysisStatus: 'COMPLETED',
        detectedKeywords: result.detectedKeywords || [],
        missingKeywords: result.missingKeywords || [],
        recommendations: result.recommendations || [],
      });

      if (user?.id) {
        try {
          const { recordStudentReadinessSnapshot } = await import('@/server/services/unifiedStudentContext');
          await recordStudentReadinessSnapshot(
            user.id,
            'resume_analyzed',
            `ATS score: ${result.overallAtsScore}/100`
          );
        } catch (snapErr) {
          console.warn('[Resume Analysis] Non-blocking snapshot error:', snapErr);
        }
      }
    } catch (dbErr) {
      console.error('[DB Event Error] Failed to persist resume analysis:', dbErr);
    }

    const response = NextResponse.json({
      ...result,
      atsScore: result.overallAtsScore,
      resumeId: createdResumeId,
    });
    if (anonymousQuota) {
      response.headers.set('X-RateLimit-Limit', String(anonymousQuota.limit));
      response.headers.set('X-RateLimit-Remaining', String(anonymousQuota.remaining));
      response.headers.set('X-RateLimit-Reset', String(anonymousQuota.resetInSeconds));
    }
    if (assignedVisitorId && assignedVisitorId !== readVisitorCookie(req)) {
      response.cookies.set(VISITOR_COOKIE_NAME, assignedVisitorId, {
        path: '/',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }
    return response;
  } catch (err: unknown) {
    // Log developer information locally without exposing raw stack traces to users
    console.error('Server error in /api/resume/analyze:', err);

    return NextResponse.json(
      { message: 'AI analysis is temporarily unavailable. Please try again in a moment.' },
      { status: 503 }
    );
  }
}
