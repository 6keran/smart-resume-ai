import Link from 'next/link';
import { dashboardToolHref } from '@/lib/dashboardRoutes';
import type { CareerLearningPlan, RecommendedCourse } from '@/server/services/learning/careerEngine';
import { base, link, panel } from './LearningLayout';
import { ProviderLogo } from './ProviderLogo';
import { CourseProviderLink } from './LearningForms';

function CourseRecommendationCard({ course, market }: { course: RecommendedCourse; market: string }) {
  const { explanation } = course;
  return (
    <article className={`${panel} min-w-0 break-words flex flex-col justify-between`}>
      <div className="space-y-2.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-2 min-w-0">
            <ProviderLogo provider={course.provider} size="sm" />
            <span className="font-medium min-w-0">
              {[course.provider, course.primaryDisciplineLabel, course.primarySubjectLabel, course.details.level, explanation.estimatedDuration].filter(Boolean).join(' · ')}
            </span>
          </div>
          {course.trackingStatus !== 'recommended' && (
            <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-0.5 font-semibold text-[var(--text-primary)]">
              {course.trackingStatus === 'completed' ? 'Completed (self-reported)' : 'In progress'}
            </span>
          )}
        </div>

        <h3 className="text-base font-semibold leading-snug">
          <Link className={link} href={`${base}/${course.id}?market=${encodeURIComponent(market)}`}>
            {course.title}
          </Link>
        </h3>

        <p className="text-sm text-[var(--text-primary)]">{explanation.whyRecommended}</p>

        {!!explanation.missingSkillsAddressed.length && (
          <p className="text-xs text-[var(--accent)] font-medium">
            Skill gaps covered: {explanation.missingSkillsAddressed.join(', ')}
          </p>
        )}

        {!!explanation.jobRequirementsSupported.length && (
          <p className="text-xs text-[var(--text-secondary)]">
            Job alignment: {explanation.jobRequirementsSupported.join(', ')}
          </p>
        )}

        <p className="text-sm text-[var(--text-secondary)] line-clamp-3">{explanation.whatYouWillLearn}</p>

        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3 text-xs space-y-1">
          <p>
            <span className="font-semibold">{explanation.learningAccess}</span> · {explanation.certificateAvailability}
          </p>
          {explanation.certificateConditions && (
            <p className="text-[var(--text-secondary)]">{explanation.certificateConditions}</p>
          )}
          <p className="text-[var(--text-secondary)]">{explanation.prerequisiteNote}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-[var(--border-color)] text-sm">
        <CourseProviderLink id={course.id} href={explanation.providerUrl} className={link}>
          Opens {explanation.providerName}
        </CourseProviderLink>
        <Link className={link} href={`${base}/${course.id}?market=${encodeURIComponent(market)}`}>
          Details & progress
        </Link>
      </div>
    </article>
  );
}

export function CareerRecommendationsView({ plan }: { plan: CareerLearningPlan }) {
  const { profile, targetJobs, tracker, roadmap, categories, nextSteps } = plan;

  const groupedSkills = {
    assessed: profile.skillInventory.filter((s) => s.status === 'assessed'),
    explicit: profile.skillInventory.filter((s) => s.status === 'explicit'),
    inferred: profile.skillInventory.filter((s) => s.status === 'inferred'),
    notFound: profile.skillInventory.filter((s) => s.status === 'not_found'),
  };

  return (
    <div className="space-y-8 min-w-0">
      {/* Quick jump navigation & revision toggle */}
      <nav aria-label="Career recommendation sections" className={`${panel} flex flex-wrap items-center justify-between gap-3 py-3`}>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a className={link} href="#skill-gaps">Skill-gap analysis</a>
          {!!targetJobs.jobs.length && <a className={link} href="#target-jobs">Target jobs ({targetJobs.totalSavedJobs})</a>}
          {!!roadmap.steps.length && <a className={link} href="#roadmap">Learning roadmap ({roadmap.steps.length} steps)</a>}
          <a className={link} href="#tracker-progress">My progress ({tracker.inProgress.length} active)</a>
        </div>
        <div className="text-sm">
          <Link
            className={link}
            href={`${base}?view=recommended&market=${encodeURIComponent(plan.market)}${plan.includeCompleted ? '' : '&includeCompleted=1'}`}
          >
            {plan.includeCompleted ? 'Hide completed courses' : `Include ${tracker.completedCount} completed for revision`}
          </Link>
        </div>
      </nav>

      {/* 1. User Profile & Skill-Gap Summary */}
      <section id="skill-gaps" className={`${panel} min-w-0 space-y-4`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold">Skill-gap analysis</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {profile.targetRole ? `Target role: ${profile.targetRole}` : 'No target role selected yet'} · Experience level:{' '}
              {profile.experienceLevel} ({profile.experienceTier.replace('_', ' ')})
              {profile.discipline ? ` · Discipline: ${profile.discipline}` : ''}
              {profile.professionOrIndustry ? ` · Industry: ${profile.professionOrIndustry}` : ''}
              {profile.education && (profile.education.degree || profile.education.fieldOfStudy)
                ? ` · ${[profile.education.degree, profile.education.fieldOfStudy].filter(Boolean).join(' · ')}`
                : profile.educationLevel
                  ? ` · ${profile.educationLevel.replaceAll('_', ' ')}`
                  : ''}
            </p>
          </div>
          {profile.latestAtsScore !== null && (
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              Latest ATS score: {profile.latestAtsScore}/100
            </p>
          )}
        </div>

        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Assessed</p>
            <p className="text-xl font-semibold">{profile.counts.assessed}</p>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Explicit in profile/résumé</p>
            <p className="text-xl font-semibold">{profile.counts.explicit}</p>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Inferred (projects/work/edu)</p>
            <p className="text-xl font-semibold">{profile.counts.inferred}</p>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Not found in uploaded data</p>
            <p className="text-xl font-semibold">{profile.counts.notFound}</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {!!groupedSkills.assessed.length && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">Assessed via Smart Resume AI</h3>
              <ul className="space-y-1 text-sm">
                {groupedSkills.assessed.slice(0, 8).map((s) => (
                  <li key={s.canonicalKey}>
                    <span className="font-medium">{s.skill}</span> —{' '}
                    <span className="text-[var(--text-secondary)]">{s.provenance}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!groupedSkills.explicit.length && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">Explicitly listed in résumé or skills</h3>
              <ul className="space-y-1 text-sm">
                {groupedSkills.explicit.slice(0, 8).map((s) => (
                  <li key={s.canonicalKey}>
                    <span className="font-medium">{s.skill}</span> —{' '}
                    <span className="text-[var(--text-secondary)]">{s.provenance}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!groupedSkills.inferred.length && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">Inferred from projects, work or coursework</h3>
              <ul className="space-y-1 text-sm">
                {groupedSkills.inferred.slice(0, 8).map((s) => (
                  <li key={s.canonicalKey}>
                    <span className="font-medium">{s.skill}</span> —{' '}
                    <span className="text-[var(--text-secondary)]">{s.provenance}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!groupedSkills.notFound.length && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">Skills not yet evidenced for your target path</h3>
              <ul className="space-y-1 text-sm">
                {groupedSkills.notFound.slice(0, 10).map((s) => (
                  <li key={s.canonicalKey}>
                    <span className="font-medium">{s.skill}</span> —{' '}
                    <span className="text-[var(--text-secondary)]">{s.provenance}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <p className="text-xs text-[var(--text-secondary)]">{profile.honestNote}</p>
      </section>

      {/* 2. Target Job Skill Analysis (Only when saved jobs exist) */}
      {!!targetJobs.jobs.length && (
        <section id="target-jobs" className={`${panel} min-w-0 space-y-4`}>
          <div>
            <h2 className="text-xl font-semibold">Target job requirements breakdown</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Extracted from {targetJobs.totalSavedJobs} saved/tracked job description{targetJobs.totalSavedJobs > 1 ? 's' : ''}.
              Required skills are prioritized higher than preferred tools.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {targetJobs.jobs.map((job) => (
              <article key={job.jobId} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4 space-y-2 text-sm min-w-0">
                <h3 className="font-semibold">{job.jobTitle} · {job.company}</h3>
                <p className="text-xs text-[var(--text-secondary)]">Experience expectation: {job.experienceExpectation}</p>
                {!!job.requiredSkills.length && (
                  <p><span className="font-medium">Required skills:</span> {job.requiredSkills.join(', ')}</p>
                )}
                {!!job.preferredSkills.length && (
                  <p><span className="font-medium">Preferred skills:</span> {job.preferredSkills.join(', ')}</p>
                )}
                {!!job.tools.length && (
                  <p><span className="font-medium">Tools/Technologies:</span> {job.tools.join(', ')}</p>
                )}
                {!!job.certificationsMentioned.length && (
                  <p><span className="font-medium">Certifications mentioned:</span> {job.certificationsMentioned.join(', ')}</p>
                )}
                {!!job.educationalRequirements.length && (
                  <p><span className="font-medium">Education noted:</span> {job.educationalRequirements.join(', ')}</p>
                )}
                <p className="text-xs text-[var(--text-secondary)]">
                  Represented in profile: {job.coveredRequirements.length ? job.coveredRequirements.join(', ') : 'None evidenced yet'} ·
                  Needs learning: {job.missingRequirements.length ? job.missingRequirements.join(', ') : 'None identified'}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 3. Tracker Awareness & Recommended Next Steps */}
      <section id="tracker-progress" className={`${panel} min-w-0 space-y-4`}>
        <h2 className="text-xl font-semibold">Current learning progress & next steps</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">In progress ({tracker.inProgress.length}) & Saved ({tracker.saved.length})</h3>
            {!tracker.inProgress.length && !tracker.saved.length ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No courses in progress or saved yet. Open any recommendation to save or start tracking it.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {tracker.inProgress.map((c) => (
                  <li key={c.id} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
                    <span className="font-semibold">In progress:</span>{' '}
                    <Link className={link} href={`${base}/${c.id}`}>{c.title}</Link> ({c.provider})
                  </li>
                ))}
                {tracker.saved.slice(0, 4).map((c) => (
                  <li key={c.id} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
                    <span className="font-semibold">Saved:</span>{' '}
                    <Link className={link} href={`${base}/${c.id}`}>{c.title}</Link> ({c.provider})
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-[var(--text-secondary)]">
              Completed courses ({tracker.completedCount}) are omitted from active recommendations unless revision mode is toggled above.
              Earned external certifications remain self-reported until confirmed on your My Learning page.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Recommended next steps</h3>
            <ul className="space-y-2 text-sm">
              {nextSteps.map((step) => (
                <li key={step.title} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
                  <Link className={link} href={dashboardToolHref(step.href)}>{step.title}</Link>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{step.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 4. Sequential Prerequisite-Aware Career Learning Roadmap */}
      {!!roadmap.steps.length && (
        <section id="roadmap" className={`${panel} min-w-0 space-y-4`}>
          <div>
            <h2 className="text-xl font-semibold">{roadmap.title}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{roadmap.summary}</p>
          </div>
          <ol className="space-y-3">
            {roadmap.steps.map((step) => (
              <li
                key={step.stageKey + '-' + step.course.id}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] p-4 space-y-2 min-w-0 break-words"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--accent)]">
                    Step {step.stepNumber} · {step.stageTitle}
                  </span>
                  <div className="flex items-center gap-2 min-w-0">
                    <ProviderLogo provider={step.course.provider} size="sm" />
                    <span>
                      {[step.course.provider, step.course.details.level, step.course.explanation.estimatedDuration].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                </div>
                <h3 className="text-base font-semibold">
                  <Link className={link} href={`${base}/${step.course.id}?market=${encodeURIComponent(plan.market)}`}>
                    {step.course.title}
                  </Link>
                </h3>
                <p className="text-sm">{step.positionReason}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {step.course.explanation.learningAccess} · {step.course.explanation.certificateAvailability} ·{' '}
                  {step.course.explanation.prerequisiteNote}
                </p>
                <div className="flex flex-wrap gap-4 text-sm">
                  <a href={step.course.url} className={link} target="_blank" rel="noopener noreferrer">
                    Opens {step.course.provider}
                  </a>
                  <Link className={link} href={`${base}/${step.course.id}`}>Details & progress</Link>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 5. Personalized Categories (Up to 10 dynamic categories, shown only when populated) */}
      <div className="space-y-8">
        {categories.map((cat) => (
          <section key={cat.id} id={cat.id} className="space-y-4 min-w-0">
            <header>
              <h2 className="text-xl font-semibold">{cat.title}</h2>
              <p className="text-sm text-[var(--text-secondary)]">{cat.subtitle}</p>
            </header>

            {cat.skillGroups && !!cat.skillGroups.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {cat.skillGroups.map((group) => (
                  <article key={group.canonicalKey} className={`${panel} min-w-0 break-words`}>
                    <h3 className="font-semibold text-base capitalize">{group.skill}</h3>
                    <p className="text-xs text-[var(--text-secondary)]">{group.reason}</p>
                    <ul className="space-y-2 text-sm pt-1">
                      {group.courses.map((course) => (
                        <li key={course.id} className="border-t border-[var(--border-color)] pt-2">
                          <Link className={link} href={`${base}/${course.id}`}>{course.title}</Link>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {course.provider} · {course.explanation.learningAccess} · {course.explanation.certificateAvailability}
                            {course.explanation.estimatedDuration !== 'Duration not verified' ? ` · ${course.explanation.estimatedDuration}` : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {cat.items.map((course) => (
                  <CourseRecommendationCard key={cat.id + '-' + course.id} course={course} market={plan.market} />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
