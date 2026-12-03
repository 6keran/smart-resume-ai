import Link from 'next/link';
import { searchLearning } from '@/server/services/learning/recommendations';
import { generateCareerLearningPlan } from '@/server/services/learning/careerEngine';
import { getCertificationProvidersSummary } from '@/server/services/learning/providerDirectory';
import { getDb } from '@/server/db';
import { LearningError } from '@/server/services/learning/personal';
import { Button } from '@/components/ui/Button';
import { ALL_DISCIPLINES, ALL_SUBJECTS, CREDENTIAL_KIND_LABELS } from '@/lib/learning/taxonomy';
import { base, input, learningUser, LearningNav, link, OfferFacts, panel } from './LearningLayout';
import { CareerRecommendationsView } from './CareerRecommendationsView';
import { CertificationProvidersSection } from './CertificationProvidersSection';
import { ProviderLogo } from './ProviderLogo';
import { CourseProviderLink } from './LearningForms';
import StudyResources from './StudyResources';

type SelectFilter = [name: string, label: string, options: [string, string][]];

const extraSelects: SelectFilter[] = [
  ['discipline', 'Discipline', ALL_DISCIPLINES.map((d) => [d.id, d.label])],
  ['subject', 'Branch / Subject', ALL_SUBJECTS.map((s) => [s.id, s.label])],
  ['certType', 'Certification type', Object.entries(CREDENTIAL_KIND_LABELS).map(([k, v]) => [k, v])],
  ['level', 'Difficulty', [['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']]],
  ['duration', 'Duration', [['short', 'Short (up to 5 hrs / 2 wks)'], ['medium', 'Medium (6–20 hrs / 3–8 wks)'], ['long', 'Long (over 20 hrs / 8+ wks)']]],
  ['delivery', 'Delivery', [['online', 'Online / Self-paced']]],
  ['sort', 'Sort', [['relevance', 'Relevance'], ['provider', 'Provider A–Z'], ['verified', 'Verified metadata (newest)'], ['newest', 'Newest discovery'],
    ['title', 'Title A–Z'], ['duration', 'Duration'], ['cost', 'Cost']]],
  ['basis', 'Compare prices for', [['course', 'Course'], ['certificate', 'Certificate'], ['exam', 'Exam'], ['subscription', 'Subscription']]],
];
const extraInputs = [
  ['category', 'Category'], ['language', 'Language'], ['format', 'Format'], ['hours', 'Maximum hours'],
  ['market', 'Market (country code or GLOBAL)'], ['currency', 'Cost currency (default USD)'],
] as const;

export default async function CoursesPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const user = await learningUser();
  const rawParams = await searchParams;
  const params = new URLSearchParams();
  for (const [key,value] of Object.entries(rawParams)) if(typeof value==='string' && value) params.set(key,value);
  if (params.get('view')==='resources') return <><LearningNav/><StudyResources/></>;

  const personal = params.get('view')==='recommended';
  const credentials = params.get('kind')==='credential';
  const specificTarget = ['skill','job','resume','q','provider','price','discipline','subject','certType','delivery','category','level','language','format','hours','duration','after'].some(k => params.has(k));
  const showFullCareerPlan = personal && !specificTarget;

  let result;
  let careerPlan = null;
  let providerDirectory: Awaited<ReturnType<typeof getCertificationProvidersSummary>> = [];
  try {
    const needsCareerPlan = showFullCareerPlan || (!personal && !credentials && !specificTarget);
    const [searchRes, providerRes, planRes] = await Promise.all([
      searchLearning(user, params, personal),
      !personal ? getCertificationProvidersSummary(getDb()) : Promise.resolve([]),
      needsCareerPlan
        ? generateCareerLearningPlan(user, {
            market: (params.get('market') || 'GLOBAL').toUpperCase(),
            includeCompleted: params.get('includeCompleted') === '1',
          })
        : Promise.resolve(null),
    ]);
    result = searchRes;
    providerDirectory = providerRes;
    careerPlan = planRes;
  } catch (error) {
    if (!(error instanceof LearningError)) throw error;
    return <><LearningNav/><p role="alert">{error.message}</p><Link href={base}>Reset search</Link></>;
  }

  const resumes = personal ? await getDb().prepare('SELECT id,filename FROM resumes WHERE user_id=? ORDER BY filename').all(user) : [];
  const mainFilters: SelectFilter[] = [
    [
      'price',
      'Price and credential',
      [
        ['free', 'Free to learn'],
        ['free_certificate', 'Free course + free certificate'],
        ['free_with_paid_certificate', 'Free course + paid certificate'],
        ['audit_with_paid_certificate', 'Free audit + paid certificate'],
        ['paid_including_certificate', 'Paid course + certificate included'],
        ['paid_with_separate_certificate', 'Paid course + separate certificate'],
        ['paid_exam', 'Paid certification exam'],
        ['free_material', 'Free learning material (no certificate)'],
        ['paid_certificate', 'All paid certificates or exams'],
        ['paid', 'Paid'],
        ['unknown', 'Unknown / unverified pricing'],
      ],
    ],
    ['provider', 'Provider', result.providers.map((p) => [p, p])],
  ];
  const hasExtraFilters = [...extraSelects, ...extraInputs].some(([name]) => params.has(name));
  function renderSelect([name, label, options]: SelectFilter) {
    return <label key={name} className="min-w-0">{label}
      <select className={input} name={name} defaultValue={params.get(name) ?? ''}>
        <option value="">{name === 'sort' ? 'Default order' : 'All'}</option>
        {options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
      </select>
    </label>;
  }
  const next = new URLSearchParams(params);
  if (result.next) next.set('after', result.next);

  return (
    <div className="space-y-6">
      <LearningNav/>
      <header>
        <h1 className="text-3xl font-semibold">{personal ? 'Recommended learning' : credentials ? 'External certifications' : 'Course discovery'}</h1>
        <p className="mt-2 text-[var(--text-secondary)]">
          {result.coverage.items} current offerings from {result.coverage.providers} providers across {result.coverage.disciplines} disciplines
        </p>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
          <Link href={personal ? base : base + '?view=recommended'} className={link}>
            {personal ? 'Browse all courses' : 'See recommendations for my career'}
          </Link>
          <Link href="/dashboard/profile" className={link}>
            Customize background &amp; discipline
          </Link>
          {!personal && !!providerDirectory.length && (
            <a href="#certification-providers" className={link}>
              Certification Providers ({providerDirectory.length})
            </a>
          )}
        </div>
      </header>

      {!personal && result.disciplines.length > 0 && (
        <nav aria-label="Browse by discipline" className="flex flex-wrap gap-2">
          <Link
            href={credentials ? `${base}?kind=credential` : base}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              !params.get('discipline')
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border-color)] bg-white text-[var(--text-primary)] hover:border-[var(--accent)]/50'
            }`}
          >
            All disciplines ({result.coverage.items})
          </Link>
          {result.disciplines.map((d) => {
            const active = params.get('discipline') === d.id;
            const hrefParams = new URLSearchParams(params);
            hrefParams.delete('after');
            hrefParams.set('discipline', d.id);
            return (
              <Link
                key={d.id}
                href={`${base}?${hrefParams.toString()}`}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border-color)] bg-white text-[var(--text-primary)] hover:border-[var(--accent)]/50'
                }`}
              >
                {d.label} ({d.count})
              </Link>
            );
          })}
        </nav>
      )}

      {/* Compact Personalized Snapshot Banner on Default Course Discovery Landing */}
      {careerPlan && !personal && (
        <section aria-label="Career learning overview" className={`${panel} space-y-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              {careerPlan.profile.targetRole ? `Personalized path for ${careerPlan.profile.targetRole}` : 'Personalized career learning recommendations'}
            </h2>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link className={link} href={base + '?view=recommended'}>Open career recommendations</Link>
              {!!careerPlan.roadmap.steps.length && (
                <Link className={link} href={base + '?view=recommended#roadmap'}>View {careerPlan.roadmap.steps.length}-step roadmap</Link>
              )}
              <Link className={link} href={base + '/my-learning'}>My progress ({careerPlan.tracker.inProgress.length} active)</Link>
            </div>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {careerPlan.profile.counts.assessed + careerPlan.profile.counts.explicit + careerPlan.profile.counts.inferred} skills evidenced ·{' '}
            {careerPlan.profile.counts.notFound} target skill gaps identified ·{' '}
            {careerPlan.categories.find((c) => c.id === 'free_gaps')?.items.length ?? 0} free skill-gap picks ·{' '}
            {careerPlan.categories.find((c) => c.id === 'free_certificates')?.items.length ?? 0} free certificate opportunities
          </p>
        </section>
      )}

      {credentials && (
        <nav className="flex flex-wrap gap-4" aria-label="Credential fees">
          {[['All', ''], ['Free certificate', 'free_certificate'], ['Paid certificate or exam', 'paid_certificate']].map(([text, value]) => (
            <Link key={text} className={link} href={base + '?kind=credential&price=' + value}>{text}</Link>
          ))}
        </nav>
      )}

      <form className={panel} action={base} aria-label="Course search">
        {credentials && <input type="hidden" name="kind" value="credential"/>}
        {personal && <input type="hidden" name="view" value="recommended"/>}
        <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[2fr_1fr_1fr]">
          <label className="col-span-2 min-w-0 font-medium lg:col-span-1">Search courses
            <input name="q" type="search" className={input} defaultValue={params.get('q') ?? ''} placeholder="Course, skill, technology or provider"/>
          </label>
          {mainFilters.map(renderSelect)}
        </div>
        {personal && (
          <fieldset className="min-w-0 space-y-2">
            <legend className="font-medium">Recommendation target</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>Target skill<input className={input} name="skill" defaultValue={params.get('skill') ?? ''}/></label>
              {renderSelect(['job', 'Saved job', result.jobs.map((j) => [j.id, j.title])])}
              {renderSelect(['resume', 'Analyzed résumé', resumes.map((r: { id: string; filename: string }) => [r.id, r.filename])])}
            </div>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" name="explain" value="1" defaultChecked={params.get('explain') === '1'}/>Explain matches with AI when available
            </label>
          </fieldset>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <details open={hasExtraFilters} className="min-w-0 open:w-full">
            <summary className="min-h-11 w-fit cursor-pointer rounded-md py-3 font-medium text-[var(--accent)]">More filters</summary>
            <div className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
              {extraSelects.map(renderSelect)}
              {extraInputs.map(([name, label]) => (
                <label key={name} className="min-w-0">{label}
                  <input className={input} type={name === 'hours' ? 'number' : 'text'} min={name === 'hours' ? 1 : undefined}
                    name={name} defaultValue={params.get(name) ?? ''}/>
                </label>
              ))}
            </div>
          </details>
          <Button type="submit" rounded="xl">Apply filters</Button>
        </div>
      </form>

      {showFullCareerPlan && careerPlan ? (
        <CareerRecommendationsView plan={careerPlan} />
      ) : (
        <>
          <p role="status">{result.total} {result.total === 1 ? 'result' : 'results'}</p>
          {!result.items.length && (
            <div className={panel}>
              <h2 className="font-semibold">No matching offerings</h2>
              <p>
                {personal
                  ? 'Choose a target skill, saved job, or analyzed résumé, or update your career goal.'
                  : 'Try another filter. Only offerings with current source evidence appear here.'}
              </p>
              {personal && <Link href="/dashboard/tools/guidance" className={link}>Career goal</Link>}
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {result.items.map((item) => (
              <article className={`${panel} min-w-0 break-words`} key={item.id}>
                <div className="flex items-center gap-2.5">
                  <ProviderLogo provider={item.provider} size="sm"/>
                  <p className="min-w-0 text-sm text-[var(--text-secondary)]">
                    {[item.provider, item.primaryDisciplineLabel, item.primarySubjectLabel, item.details.level, item.details.duration].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <h2 className="text-lg font-semibold">
                  <Link className={link} href={base + '/' + item.id + '?market=' + encodeURIComponent(params.get('market') || 'GLOBAL')}>
                    {item.title}
                  </Link>
                </h2>
                <p className="text-xs font-medium text-[var(--text-secondary)]">{item.credentialKind.label}</p>
                {item.details.summary && <p className="text-sm text-[var(--text-secondary)] line-clamp-3">{item.details.summary}</p>}
                <OfferFacts offers={item.offers}/>
                {item.details.certificateConditions && <p className="text-xs text-[var(--text-secondary)]">{item.details.certificateConditions}</p>}
                {item.details.prerequisites && <p className="text-xs text-[var(--text-secondary)]">Prerequisites: {item.details.prerequisites}</p>}
                {item.reason && <p className="text-sm font-medium text-[var(--accent)]">{item.reason}</p>}
                {!!item.skills.length && <p className="text-sm">Skills: {item.skills.slice(0, 8).join(', ')}</p>}
                <p className="text-xs text-[var(--text-secondary)]">Checked {item.lastVerifiedAt.slice(0, 10)} · {item.details.attribution || item.attribution}</p>
                <CourseProviderLink id={item.id} href={item.url} className={link}>Opens {item.provider}</CourseProviderLink>
              </article>
            ))}
          </div>
          {result.next && <Link className={link} href={base + '?' + next}>Next results</Link>}
          {!personal && <CertificationProvidersSection providers={providerDirectory} credentialOnly={credentials}/>}
        </>
      )}
    </div>
  );
}
